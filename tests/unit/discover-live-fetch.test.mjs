import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";

import { validateEnvelope } from "../../skills/formforge/scripts/lib/core/schema.mjs";
import { getRuntimePaths } from "../../skills/formforge/scripts/lib/core/paths.mjs";
import {
  fetchApprovedSources,
  runDiscoverCommand,
} from "../../skills/formforge/scripts/lib/discover/live-fetch.mjs";

function makeResponse(body, { status = 200, headers = {} } = {}) {
  const hdrs = new Map(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]));
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: {
      get: (name) => hdrs.get(String(name).toLowerCase()) ?? null,
    },
    text: async () => body,
  };
}

test("opt-in ONLY: runDiscoverCommand without --live never performs network I/O and offloads payloads > 6144 bytes", async (t) => {
  const projDir = mkdtempSync(path.join(tmpdir(), "ff-discover-cli-"));
  t.after(() => rmSync(projDir, { recursive: true, force: true }));

  let fetchCalled = false;
  const mockFetch = async () => {
    fetchCalled = true;
    throw new Error("fetch must not be called without --live");
  };

  // Small query (inline, not offloaded)
  const smallRes = await runDiscoverCommand(
    ["search", "--query", "editorial hero", "--project", projDir, "--limit", "1"],
    { fetchImpl: mockFetch },
  );

  assert.equal(fetchCalled, false);
  assert.equal(smallRes.exitCode, 0);
  assert.equal(validateEnvelope(smallRes.envelope).valid, true);
  assert.equal(smallRes.envelope.offloaded, false);
  assert.equal(smallRes.envelope.data.liveRequested, false);
  assert.equal(smallRes.envelope.data.telemetry.tierUsed, "tier-1-local");
  assert.equal(smallRes.envelope.data.telemetry.fallbackUsed, false);
  assert.equal(smallRes.envelope.data.results.length, 1);

  // Larger query (> 6144 bytes -> automatically offloaded to <project>/.formforge/artifacts/)
  const largeRes = await runDiscoverCommand(
    ["search", "--query", "editorial hero", "--project", projDir, "--limit", "10"],
    { fetchImpl: mockFetch },
  );

  assert.equal(fetchCalled, false);
  assert.equal(largeRes.exitCode, 0);
  assert.equal(validateEnvelope(largeRes.envelope).valid, true);
  assert.equal(largeRes.envelope.offloaded, true);
  assert.ok(largeRes.envelope.artifactPath && fs.existsSync(largeRes.envelope.artifactPath));
  assert.equal(largeRes.envelope.data.tierUsed, "tier-1-local");
  assert.equal(largeRes.envelope.data.fallbackUsed, false);
});

test("JSON registry, RSS feed, and XML sitemap parsing with controlled mock fetchImpl", async (t) => {
  const projDir = mkdtempSync(path.join(tmpdir(), "ff-live-parse-"));
  t.after(() => rmSync(projDir, { recursive: true, force: true }));

  const mockFetch = async (url) => {
    if (url.includes("ui.shadcn.com")) {
      return makeResponse(
        JSON.stringify([
          { name: "command-dialog", description: "Accessible command dialog primitive", type: "components:ui" },
          { name: "unrelated-widget", description: "Something else", type: "components:ui" },
        ]),
        { headers: { "content-type": "application/json" } },
      );
    }
    if (url.includes("tympanus.net")) {
      return makeResponse(
        `<?xml version="1.0"?><rss version="2.0"><channel><item><title>Editorial Dialog Transitions</title><link>https://tympanus.net/codrops/dialog</link><description><![CDATA[<p>Smooth dialog transitions for editorial apps</p>]]></description></item></channel></rss>`,
        { headers: { "content-type": "application/rss+xml" } },
      );
    }
    if (url.includes("radix-ui.com")) {
      return makeResponse(
        `<?xml version="1.0"?><urlset><url><loc>https://www.radix-ui.com/primitives/docs/components/dialog</loc></url><url><loc>https://www.radix-ui.com/primitives/docs/components/slider</loc></url></urlset>`,
        { headers: { "content-type": "application/xml" } },
      );
    }
    return makeResponse("Not found", { status: 404 });
  };

  const mockSitemapSource = {
    id: "fixture-sitemap",
    name: "Fixture Sitemap",
    category: "components-and-interactions",
    capabilityStatus: "LIVE_SUPPORTED",
    approvedEndpoints: [{ url: "https://www.radix-ui.com/sitemap.xml", method: "GET", format: "sitemap" }],
    license: { spdx: "MIT", redistributable: true },
    cachePolicy: { allowed: true, ttlDays: 7 },
  };
  const res = await fetchApprovedSources({
    query: "dialog",
    sources: ["shadcn-ui-registry", "codrops-rss", mockSitemapSource, "awwwards"],
    projectDir: projDir,
    fetchImpl: mockFetch,
  });

  assert.equal(res.telemetry.succeededSources.length, 3);
  assert.equal(res.telemetry.failedSources.length, 0);
  assert.equal(res.candidates.length, 3);

  // Sitemap entry must explicitly flag URL-only limitation
  const sitemapItem = res.candidates.find((c) => c.sourceId === "fixture-sitemap");
  assert.ok(sitemapItem);
  assert.equal(sitemapItem.isSitemapUrlOnly, true);
  assert.match(sitemapItem.parserLimitation, /not full semantic search results/i);

  // Tier-3 HOST_PROVIDER_REQUIRED handoff descriptor for Awwwards
  assert.equal(res.hostProviderHandoffs.length, 1);
  assert.equal(res.hostProviderHandoffs[0].sourceId, "awwwards");
  assert.equal(res.hostProviderHandoffs[0].capabilityStatus, "HOST_PROVIDER_REQUIRED");
  assert.equal(res.hostProviderHandoffs[0].handoffTier, "tier-3-host-handoff");
});

test("graceful failure telemetry for malformed, unsupported, timeout, rate-limit, auth, restricted, unapproved redirect, and oversize responses", async () => {
  const customSources = [
    {
      id: "src-malformed",
      name: "Malformed JSON",
      category: "components-interactions",
      capabilityStatus: "LIVE_SUPPORTED",
      format: "json",
      approvedEndpoints: [{ url: "https://example.test/malformed.json", format: "json" }],
      allowedDomains: ["example.test"],
      license: { spdx: "MIT", redistributable: true, runtimeDiscoveryOnly: false, policyNote: "MIT" },
      cachePolicy: "never-cache",
    },
    {
      id: "src-unsupported",
      name: "Unsupported HTML",
      category: "components-interactions",
      capabilityStatus: "LIVE_SUPPORTED",
      format: "json",
      approvedEndpoints: [{ url: "https://example.test/page.html", format: "json" }],
      allowedDomains: ["example.test"],
      license: { spdx: "MIT", redistributable: true, runtimeDiscoveryOnly: false, policyNote: "MIT" },
      cachePolicy: "never-cache",
    },
    {
      id: "src-timeout",
      name: "Slow Timeout",
      category: "components-interactions",
      capabilityStatus: "LIVE_SUPPORTED",
      format: "json",
      approvedEndpoints: [{ url: "https://example.test/slow.json", format: "json" }],
      allowedDomains: ["example.test"],
      license: { spdx: "MIT", redistributable: true, runtimeDiscoveryOnly: false, policyNote: "MIT" },
      cachePolicy: "never-cache",
    },
    {
      id: "src-ratelimit",
      name: "Rate Limited",
      category: "components-interactions",
      capabilityStatus: "LIVE_SUPPORTED",
      format: "json",
      approvedEndpoints: [{ url: "https://example.test/limit.json", format: "json" }],
      allowedDomains: ["example.test"],
      license: { spdx: "MIT", redistributable: true, runtimeDiscoveryOnly: false, policyNote: "MIT" },
      cachePolicy: "never-cache",
    },
    {
      id: "src-redirect-evil",
      name: "Bad Redirect",
      category: "components-interactions",
      capabilityStatus: "LIVE_SUPPORTED",
      format: "json",
      approvedEndpoints: [{ url: "https://example.test/redirect.json", format: "json" }],
      allowedDomains: ["example.test"],
      license: { spdx: "MIT", redistributable: true, runtimeDiscoveryOnly: false, policyNote: "MIT" },
      cachePolicy: "never-cache",
    },
    {
      id: "src-oversize",
      name: "Oversize Response",
      category: "components-interactions",
      capabilityStatus: "LIVE_SUPPORTED",
      format: "json",
      approvedEndpoints: [{ url: "https://example.test/huge.json", format: "json" }],
      allowedDomains: ["example.test"],
      license: { spdx: "MIT", redistributable: true, runtimeDiscoveryOnly: false, policyNote: "MIT" },
      cachePolicy: "never-cache",
    },
    {
      id: "src-good",
      name: "Good Partial Success",
      category: "components-interactions",
      capabilityStatus: "LIVE_SUPPORTED",
      format: "json",
      approvedEndpoints: [{ url: "https://example.test/good.json", format: "json" }],
      allowedDomains: ["example.test"],
      license: { spdx: "MIT", redistributable: true, runtimeDiscoveryOnly: false, policyNote: "MIT" },
      cachePolicy: "never-cache",
    },
  ];

  const mockFetch = async (url, init) => {
    if (url.endsWith("malformed.json")) {
      return makeResponse("{broken json", { headers: { "content-type": "application/json" } });
    }
    if (url.endsWith("page.html")) {
      return makeResponse("<html><body>nope</body></html>", { headers: { "content-type": "text/html" } });
    }
    if (url.endsWith("slow.json")) {
      return new Promise((_, reject) => {
        init.signal.addEventListener("abort", () => {
          const err = new Error("Aborted");
          err.name = "AbortError";
          reject(err);
        });
      });
    }
    if (url.endsWith("limit.json")) {
      return makeResponse("Too many requests", { status: 429 });
    }
    if (url.endsWith("redirect.json")) {
      return makeResponse("", { status: 302, headers: { location: "https://unapproved-evil.test/payload.json" } });
    }
    if (url.endsWith("huge.json")) {
      return makeResponse("x".repeat(2048), { headers: { "content-type": "application/json" } });
    }
    if (url.endsWith("good.json")) {
      return makeResponse(JSON.stringify([{ id: "hero-1", title: "Hero Grid", description: "Editorial hero" }]), {
        headers: { "content-type": "application/json" },
      });
    }
    return makeResponse("{}", { status: 404 });
  };

  const res = await fetchApprovedSources({
    query: "hero",
    sources: [...customSources, "mobbin", "dribbble-restricted"],
    timeoutMs: 60,
    maxBytes: 512,
    fetchImpl: mockFetch,
  });

  // Partial success: src-good succeeds while others fail cleanly
  assert.deepEqual(res.telemetry.succeededSources, ["src-good"]);
  assert.equal(res.telemetry.fallbackUsed, true);
  assert.equal(res.candidates.length, 1);

  assert.equal(res.telemetry.perSourceStatus["src-malformed"].reason, "MALFORMED_RESPONSE");
  assert.equal(res.telemetry.perSourceStatus["src-unsupported"].reason, "UNSUPPORTED_FORMAT");
  assert.equal(res.telemetry.perSourceStatus["src-timeout"].reason, "TIMEOUT");
  assert.equal(res.telemetry.perSourceStatus["src-ratelimit"].reason, "RATE_LIMITED");
  assert.equal(res.telemetry.perSourceStatus["src-redirect-evil"].reason, "UNAPPROVED_REDIRECT");
  assert.equal(res.telemetry.perSourceStatus["src-oversize"].reason, "RESPONSE_TOO_LARGE");
  assert.equal(res.telemetry.perSourceStatus["mobbin"].reason, "AUTHENTICATION_REQUIRED");
  assert.equal(res.telemetry.perSourceStatus["dribbble-restricted"].reason, "RESTRICTED");
});

test("discovery cache lifecycle: MISS -> REFRESHED -> HIT_FRESH -> HIT_STALE offline fallback -> INVALID recovery", async (t) => {
  const projDir = mkdtempSync(path.join(tmpdir(), "ff-live-cache-"));
  t.after(() => rmSync(projDir, { recursive: true, force: true }));

  const now = Date.parse("2026-12-17T00:00:00Z");
  let fetchCount = 0;
  const mockFetch = async () => {
    fetchCount += 1;
    return makeResponse(
      JSON.stringify([{ id: "button", title: "Button", description: "Accessible button primitive" }]),
      { headers: { "content-type": "application/json" } },
    );
  };

  // 1. Initial MISS -> fetches and writes cache (REFRESHED)
  const first = await fetchApprovedSources({
    query: "button",
    sources: ["shadcn-ui-registry"],
    projectDir: projDir,
    cacheTtlDays: 7,
    nowMs: now,
    fetchImpl: mockFetch,
  });
  assert.equal(fetchCount, 1);
  assert.equal(first.telemetry.cacheStatus, "REFRESHED");
  assert.equal(first.candidates.length, 1);

  // 2. Within TTL -> HIT_FRESH with zero network calls
  const second = await fetchApprovedSources({
    query: "button",
    sources: ["shadcn-ui-registry"],
    projectDir: projDir,
    cacheTtlDays: 7,
    nowMs: now + 2 * 24 * 60 * 60 * 1000,
    fetchImpl: mockFetch,
  });
  assert.equal(fetchCount, 1, "Fresh cache hit must not call fetchImpl");
  assert.equal(second.telemetry.cacheStatus, "HIT_FRESH");
  assert.equal(second.telemetry.tierUsed, "tier-2-cache");

  // 3. Past TTL + offline network failure -> HIT_STALE fallback
  const staleOffline = await fetchApprovedSources({
    query: "button",
    sources: ["shadcn-ui-registry"],
    projectDir: projDir,
    cacheTtlDays: 7,
    nowMs: now + 10 * 24 * 60 * 60 * 1000,
    fetchImpl: async () => {
      throw new Error("ECONNREFUSED");
    },
  });
  assert.equal(staleOffline.telemetry.cacheStatus, "HIT_STALE");
  assert.equal(staleOffline.telemetry.fallbackUsed, true);
  assert.equal(staleOffline.candidates.length, 1);

  // 4. Corrupt cache file -> detected as INVALID and refreshed cleanly
  const cacheDir = getRuntimePaths(projDir).discoveryCache;
  const cacheFiles = fs.readdirSync(cacheDir);
  assert.equal(cacheFiles.length, 1);
  fs.writeFileSync(path.join(cacheDir, cacheFiles[0]), "{corrupt", "utf8");

  const recovered = await fetchApprovedSources({
    query: "button",
    sources: ["shadcn-ui-registry"],
    projectDir: projDir,
    cacheTtlDays: 7,
    nowMs: now + 11 * 24 * 60 * 60 * 1000,
    fetchImpl: mockFetch,
  });
  assert.equal(fetchCount, 2);
  assert.equal(recovered.telemetry.cacheStatus, "REFRESHED");
  assert.equal(recovered.candidates.length, 1);
});

test("controlled local HTTP server integration test with real fetch", async (t) => {
  const server = http.createServer((req, res) => {
    if (req.url === "/registry.json") {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify([{ id: "tabs", title: "Accessible Tabs", description: "Keyboard tabs" }]));
      return;
    }
    res.writeHead(404);
    res.end("not found");
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());

  const { port } = server.address();
  const localSource = {
    id: "local-test-registry",
    name: "Local Test Registry",
    category: "components-interactions",
    capabilityStatus: "LIVE_SUPPORTED",
    format: "json",
    approvedEndpoints: [{ url: `http://127.0.0.1:${port}/registry.json`, format: "json" }],
    allowedDomains: ["127.0.0.1"],
    license: { spdx: "MIT", redistributable: true, runtimeDiscoveryOnly: false, policyNote: "MIT" },
    cachePolicy: "never-cache",
  };

  const res = await fetchApprovedSources({
    query: "tabs",
    sources: [localSource],
    allowLocalhostForTest: true,
  });
  assert.equal(res.telemetry.succeededSources.includes("local-test-registry"), true);
  assert.equal(res.candidates.length, 1);
  assert.equal(res.candidates[0].title, "Accessible Tabs");
});

test("runDiscoverCommand handles --help, list, get, search, and error exit codes cleanly", async (t) => {
  const projDir = mkdtempSync(path.join(tmpdir(), "ff-discover-sub-"));
  t.after(() => rmSync(projDir, { recursive: true, force: true }));

  const helpRes = await runDiscoverCommand(["--help"]);
  assert.equal(helpRes.exitCode, 0);
  assert.equal(validateEnvelope(helpRes.envelope).valid, true);
  assert.ok(helpRes.envelope.data.subcommands.search);

  const listRes = await runDiscoverCommand(["list", "--category", "patterns", "--project", projDir, "--limit", "20"]);
  assert.equal(listRes.exitCode, 0);
  assert.equal(validateEnvelope(listRes.envelope).valid, true);
  assert.ok(listRes.envelope.data.returned >= 13);

  const getRes = await runDiscoverCommand(["get", "--id", "pat-dense-operational-workspace", "--project", projDir]);
  assert.equal(getRes.exitCode, 0);
  assert.equal(getRes.envelope.data.item.id, "pat-dense-operational-workspace");

  const notFoundRes = await runDiscoverCommand(["get", "--id", "does-not-exist-999", "--project", projDir]);
  assert.equal(notFoundRes.exitCode, 1);
  assert.equal(notFoundRes.envelope.ok, false);

  const badSubRes = await runDiscoverCommand(["unknown-sub"]);
  assert.equal(badSubRes.exitCode, 2);
  assert.equal(badSubRes.envelope.ok, false);
});

test("rejects truncated/unclosed RSS and sitemap XML with MALFORMED_RESPONSE and never caches as REFRESHED", async (t) => {
  const projDir = mkdtempSync(path.join(tmpdir(), "ff-live-trunc-"));
  t.after(() => rmSync(projDir, { recursive: true, force: true }));

  const truncRss = {
    id: "fx-trunc-rss",
    name: "Truncated RSS",
    category: "website-inspiration",
    capabilityStatus: "LIVE_SUPPORTED",
    approvedEndpoints: [{ url: "https://example.com/feed.xml", method: "GET", format: "rss" }],
    license: { spdx: "REFERENCE-ONLY", redistributable: false },
    cachePolicy: { allowed: true, ttlDays: 7 },
  };
  const truncSitemap = {
    id: "fx-trunc-sitemap",
    name: "Truncated Sitemap",
    category: "components-and-interactions",
    capabilityStatus: "LIVE_SUPPORTED",
    approvedEndpoints: [{ url: "https://example.com/sitemap.xml", method: "GET", format: "sitemap" }],
    license: { spdx: "MIT", redistributable: false },
    cachePolicy: { allowed: true, ttlDays: 7 },
  };

  const mockFetch = async (url) => {
    if (url.endsWith("feed.xml")) {
      return makeResponse("<rss><channel><item><title>Unclosed", { headers: { "content-type": "application/rss+xml" } });
    }
    return makeResponse("<urlset><url><loc>https://example.com/a", { headers: { "content-type": "application/xml" } });
  };

  const res = await fetchApprovedSources({
    query: "editorial",
    sources: [truncRss, truncSitemap],
    projectDir: projDir,
    fetchImpl: mockFetch,
  });

  assert.equal(res.telemetry.succeededSources.length, 0);
  assert.equal(res.telemetry.failedSources.length, 2);
  assert.equal(res.telemetry.fallbackUsed, true);
  assert.ok(res.telemetry.failureReasons.includes("MALFORMED_RESPONSE"));
});

test("LEGACY-V1-002 regression: live search skips non-redistributable sources for CODE_REUSE and respects category", async () => {
  const projDir = mkdtempSync(path.join(tmpdir(), "ff-live-v1-002-"));
  const fetchedUrls = [];
  const nonRedistSource = {
    id: "fx-editorial-rss",
    name: "Editorial Inspiration RSS",
    category: "website-inspiration",
    capabilityStatus: "LIVE_SUPPORTED",
    allowedDomains: ["example.com"],
    approvedEndpoints: [{ url: "https://example.com/editorial.xml", method: "GET", format: "rss" }],
    license: { spdx: "REFERENCE-ONLY", redistributable: false },
    cachePolicy: "cacheable",
  };
  const redistSource = {
    id: "fx-mit-components",
    name: "MIT Components JSON",
    category: "components-and-interactions",
    capabilityStatus: "LIVE_SUPPORTED",
    allowedDomains: ["example.com"],
    approvedEndpoints: [{ url: "https://example.com/components.json", method: "GET", format: "json" }],
    license: { spdx: "MIT", redistributable: true },
    cachePolicy: "cacheable",
  };

  const mockFetch = async (url) => {
    fetchedUrls.push(url);
    if (url.endsWith("components.json")) {
      return makeResponse(JSON.stringify([{ name: "kinetic-button", description: "Kinetic shader button", type: "registry:ui" }]), {
        headers: { "content-type": "application/json" },
      });
    }
    return makeResponse("<rss><channel><item><title>Kinetic Shader</title><link>https://example.com/post</link></item></channel></rss>", {
      headers: { "content-type": "application/rss+xml" },
    });
  };

  const res = await fetchApprovedSources({
    query: "kinetic shader",
    purpose: "CODE_REUSE",
    sources: [nonRedistSource, redistSource],
    projectDir: projDir,
    fetchImpl: mockFetch,
  });

  assert.deepEqual(fetchedUrls, ["https://example.com/components.json"]);
  assert.equal(res.telemetry.perSourceStatus["fx-editorial-rss"].status, "SKIPPED");
  assert.equal(res.telemetry.perSourceStatus["fx-editorial-rss"].reason, "LICENSE_NOT_REDISTRIBUTABLE");
  assert.equal(res.telemetry.perSourceStatus["fx-mit-components"].status, "OK");
  assert.ok(res.candidates.every((c) => c.redistributable === true));

  // Category filter skips non-matching sources
  const catRes = await fetchApprovedSources({
    query: "kinetic shader",
    category: "typography-and-foundries",
    sources: [nonRedistSource, redistSource],
    projectDir: projDir,
    fetchImpl: mockFetch,
  });
  assert.equal(catRes.candidates.length, 0);
  assert.equal(catRes.telemetry.perSourceStatus["fx-mit-components"].reason, "CATEGORY_MISMATCH");
});
