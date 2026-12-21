import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";

import {
  CONSOLE_TIERS,
  NETWORK_TIERS,
  classifyConsoleEntries,
  classifyConsoleEntry,
  classifyNetworkEntry,
  createBrowserBackend,
  summarizeNetworkEntries,
} from "../../skills/formforge/scripts/lib/verify/backend.mjs";
import { detectBrowser } from "../../skills/formforge/scripts/lib/doctor/env-check.mjs";

function hasUsableBrowser() {
  const detected = detectBrowser();
  return Boolean(
    detected.executablePath &&
      (detected.status === "FOUND_BUT_UNVERIFIED" || detected.status === "AVAILABLE"),
  );
}

test("classifyNetworkEntry separates 4 canonical tiers using origin comparison and resource/error signals", () => {
  const pageUrl = "http://127.0.0.1:4173/dashboard";

  const doc = classifyNetworkEntry(
    { requestId: "1", url: "http://127.0.0.1:4173/dashboard", resourceType: "Document", status: 200 },
    pageUrl,
  );
  assert.equal(doc.tier, NETWORK_TIERS.FIRST_PARTY_REQUIRED);
  assert.equal(doc.isFirstParty, true);
  assert.equal(doc.failed, false);
  assert.equal(doc.blockingFailure, false);

  const apiFail = classifyNetworkEntry(
    { requestId: "2", url: "http://127.0.0.1:4173/api/orders", resourceType: "Fetch", status: 500 },
    pageUrl,
  );
  assert.equal(apiFail.tier, NETWORK_TIERS.FIRST_PARTY_REQUIRED);
  assert.equal(apiFail.failed, true);
  assert.equal(apiFail.blockingFailure, true);

  const favicon = classifyNetworkEntry(
    { requestId: "3", url: "http://127.0.0.1:4173/favicon.ico", resourceType: "Other", status: 404 },
    pageUrl,
  );
  assert.equal(favicon.tier, NETWORK_TIERS.FIRST_PARTY_OPTIONAL);
  assert.equal(favicon.failed, true);
  assert.equal(favicon.blockingFailure, false);

  const sourceMap = classifyNetworkEntry(
    { requestId: "4", url: "http://127.0.0.1:4173/app.js.map", resourceType: "Other", status: 404 },
    pageUrl,
  );
  assert.equal(sourceMap.tier, NETWORK_TIERS.FIRST_PARTY_OPTIONAL);
  assert.equal(sourceMap.blockingFailure, false);

  const thirdParty = classifyNetworkEntry(
    { requestId: "5", url: "https://cdn.example.com/analytics.js", resourceType: "Script", status: 503 },
    pageUrl,
  );
  assert.equal(thirdParty.tier, NETWORK_TIERS.THIRD_PARTY);
  assert.equal(thirdParty.isFirstParty, false);
  assert.equal(thirdParty.failed, true);
  assert.equal(thirdParty.blockingFailure, false);

  const aborted = classifyNetworkEntry(
    {
      requestId: "6",
      url: "http://127.0.0.1:4173/api/search?q=a",
      resourceType: "Fetch",
      failed: true,
      canceled: true,
      errorText: "net::ERR_ABORTED",
    },
    pageUrl,
  );
  assert.equal(aborted.tier, NETWORK_TIERS.BENIGN_ABORTED);
  assert.equal(aborted.failed, false);
  assert.equal(aborted.blockingFailure, false);

  // file:// origin comparison
  const fileScript = classifyNetworkEntry(
    { requestId: "7", url: "file:///tmp/app/main.js", resourceType: "Script", status: 200 },
    "file:///tmp/app/index.html",
  );
  assert.equal(fileScript.tier, NETWORK_TIERS.FIRST_PARTY_REQUIRED);
  assert.equal(fileScript.isFirstParty, true);

  const fileThirdParty = classifyNetworkEntry(
    { requestId: "8", url: "https://fonts.googleapis.com/css2", resourceType: "Stylesheet", failed: true },
    "file:///tmp/app/index.html",
  );
  assert.equal(fileThirdParty.tier, NETWORK_TIERS.THIRD_PARTY);
  assert.equal(fileThirdParty.isFirstParty, false);
});

test("summarizeNetworkEntries aggregates counts, failures, and blockingFailures across all 4 tiers", () => {
  const pageUrl = "http://localhost:3000/";
  const summary = summarizeNetworkEntries(
    [
      { requestId: "1", url: "http://localhost:3000/", resourceType: "Document", status: 200 },
      { requestId: "2", url: "http://localhost:3000/main.js", resourceType: "Script", status: 404 },
      { requestId: "3", url: "http://localhost:3000/favicon.ico", resourceType: "Favicon", status: 404 },
      { requestId: "4", url: "https://cdn.example.org/font.woff2", resourceType: "Font", status: 200 },
      { requestId: "5", url: "http://localhost:3000/prefetch", resourceType: "Fetch", canceled: true, errorText: "net::ERR_ABORTED" },
    ],
    pageUrl,
  );

  assert.equal(summary.total, 5);
  assert.deepEqual(summary.countsByTier, {
    "first-party-required": 2,
    "first-party-optional": 1,
    "third-party": 1,
    "benign-aborted": 1,
  });
  assert.deepEqual(summary.failuresByTier, {
    "first-party-required": 1,
    "first-party-optional": 1,
    "third-party": 0,
    "benign-aborted": 0,
  });
  assert.equal(summary.blockingFailures.length, 1);
  assert.equal(summary.blockingFailures[0].url, "http://localhost:3000/main.js");
});

test("classifyConsoleEntry and classifyConsoleEntries cover 5 tiers and deduplicate volatile occurrences", () => {
  assert.equal(
    classifyConsoleEntry({ source: "exception", level: "error", text: "Uncaught TypeError: x is not a function" }).tier,
    CONSOLE_TIERS.BLOCKING_ERROR,
  );
  assert.equal(
    classifyConsoleEntry({ source: "console", level: "error", text: "Failed to save draft: 422" }).tier,
    CONSOLE_TIERS.FUNCTIONAL_ERROR,
  );
  assert.equal(
    classifyConsoleEntry({ source: "console", level: "warning", text: "Deprecated API usage in ChartWidget" }).tier,
    CONSOLE_TIERS.RELEVANT_WARNING,
  );
  assert.equal(
    classifyConsoleEntry({ source: "console", level: "log", text: "Mounted view" }).tier,
    CONSOLE_TIERS.INFORMATIONAL,
  );
  assert.equal(
    classifyConsoleEntry({
      source: "console",
      level: "error",
      text: "Failed to load resource: favicon.ico responded with 404",
    }).tier,
    CONSOLE_TIERS.EXPECTED_OR_BENIGN,
  );
  assert.equal(
    classifyConsoleEntry({
      source: "console",
      level: "error",
      text: "ResizeObserver loop completed with undelivered notifications.",
    }).tier,
    CONSOLE_TIERS.EXPECTED_OR_BENIGN,
  );
  assert.equal(
    classifyConsoleEntry({ source: "console", level: "info", text: "[vite] connected." }).tier,
    CONSOLE_TIERS.EXPECTED_OR_BENIGN,
  );

  const report = classifyConsoleEntries([
    { source: "exception", level: "error", text: "Uncaught ReferenceError: foo is not defined at app.js:10:4", url: "app.js", timestamp: 100 },
    { source: "exception", level: "error", text: "Uncaught ReferenceError: foo is not defined at app.js:12:9", url: "app.js", timestamp: 200 },
    { source: "console", level: "error", text: "API call failed at 2026-12-17T10:00:00.000Z", timestamp: 300 },
    { source: "console", level: "error", text: "API call failed at 2026-12-17T10:00:05.000Z", timestamp: 400 },
    { source: "console", level: "warning", text: "Low contrast warning", timestamp: 500 },
    { source: "console", level: "log", text: "Init complete", timestamp: 600 },
    { source: "console", level: "log", text: "[HMR] Waiting for update signal", timestamp: 700 },
  ]);

  assert.equal(report.totalRaw, 7);
  assert.equal(report.totalUnique, 5);
  assert.equal(report.blockingCount, 1);
  assert.equal(report.functionalCount, 1);
  assert.deepEqual(report.countsByTier, {
    BLOCKING_ERROR: 1,
    FUNCTIONAL_ERROR: 1,
    RELEVANT_WARNING: 1,
    INFORMATIONAL: 1,
    EXPECTED_OR_BENIGN: 1,
  });
  assert.deepEqual(report.rawCountsByTier, {
    BLOCKING_ERROR: 2,
    FUNCTIONAL_ERROR: 2,
    RELEVANT_WARNING: 1,
    INFORMATIONAL: 1,
    EXPECTED_OR_BENIGN: 1,
  });
  assert.equal(report.entries[0].count, 2);
  assert.equal(report.entries[0].firstSeenAt, 100);
  assert.equal(report.entries[0].lastSeenAt, 200);
});

test(
  "live Chromium CDP captures Network.* and Runtime.* events into 4-tier network and 5-tier console summaries",
  { skip: !hasUsableBrowser() },
  async () => {
    const server = http.createServer((req, res) => {
      const reqUrl = new URL(req.url, "http://127.0.0.1");
      if (reqUrl.pathname === "/") {
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        res.end(`<!doctype html>
<html>
<head>
  <link rel="icon" href="/favicon.ico" />
  <link rel="stylesheet" href="/missing.css" />
</head>
<body>
  <script>
    console.log("app-boot");
    console.warn("deprecated-prop");
    console.error("validation-failed");
    const ctrl = new AbortController();
    fetch("/slow", { signal: ctrl.signal }).catch(() => {});
    ctrl.abort();
    setTimeout(() => { throw new Error("boom-uncaught"); }, 10);
  </script>
</body>
</html>`);
        return;
      }
      if (reqUrl.pathname === "/slow") {
        setTimeout(() => {
          res.writeHead(200);
          res.end("ok");
        }, 500);
        return;
      }
      res.writeHead(404);
      res.end("missing");
    });

    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const addr = server.address();
    const baseUrl = `http://127.0.0.1:${addr.port}`;
    let backend = null;

    try {
      backend = await createBrowserBackend({ url: baseUrl, backend: "cdp" });
      const page = await backend.openPage();
      await page.navigate(baseUrl);
      await new Promise((resolve) => setTimeout(resolve, 150));

      const netSummary = summarizeNetworkEntries(page.getNetworkEntries(), page.url());
      assert.ok(netSummary.countsByTier[NETWORK_TIERS.FIRST_PARTY_REQUIRED] >= 2);
      assert.ok(netSummary.blockingFailures.some((e) => e.url.endsWith("/missing.css")));
      assert.equal(
        netSummary.entries.some(
          (e) => e.url.endsWith("/favicon.ico") && e.tier === NETWORK_TIERS.FIRST_PARTY_OPTIONAL,
        ),
        true,
      );
      assert.equal(
        netSummary.entries.some(
          (e) => e.url.endsWith("/slow") && e.tier === NETWORK_TIERS.BENIGN_ABORTED,
        ),
        true,
      );

      const consoleSummary = classifyConsoleEntries(page.getConsoleEntries());
      assert.ok(consoleSummary.blockingCount >= 1);
      assert.ok(consoleSummary.functionalCount >= 1);
      assert.ok(consoleSummary.countsByTier[CONSOLE_TIERS.RELEVANT_WARNING] >= 1);
      assert.ok(consoleSummary.countsByTier[CONSOLE_TIERS.INFORMATIONAL] >= 1);
    } finally {
      if (backend) await backend.close();
      await new Promise((resolve) => server.close(() => resolve()));
    }
  },
);
