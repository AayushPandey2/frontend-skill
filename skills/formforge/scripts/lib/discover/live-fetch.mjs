/**
 * Opt-in live source fetching, source-registry validation, bounded caching,
 * TC-05 degradation telemetry, and `ff discover` CLI handler for Formforge v6.0.0-alpha.3.
 *
 * - Node.js >=18.18.0 ESM only, zero third-party runtime dependencies.
 * - Opt-in ONLY (`--live`): never performs network I/O without `--live`.
 * - Strictly validates endpoints & redirects against `source-registry.json`.
 * - Bounded timeout (default 5000ms), size cap (default 256KB), concurrency (default 3).
 * - Never executes downloaded content; never caches credentials or restricted sources.
 */
import fs from "node:fs";
import path from "node:path";
import { POLICY_ROOT, getRuntimePaths, resolveProjectRoot } from "../core/paths.mjs";
import { hashBufferSha256, readJson, writeJsonAtomic } from "../core/io.mjs";
import { ArgParseError, parseArgs } from "../core/args.mjs";
import { EXIT_CODES, buildEnvelope, buildErrorEnvelope, createTimer } from "../core/contract.mjs";
import { FormforgeError, badArgs } from "../core/errors.mjs";
import {
  createPrincipleRecord,
  validatePrincipleRecord,
} from "./principle-record.mjs";
import {
  deduplicateCandidates,
  getLocalCatalogItem,
  listLocalCatalog,
  searchLocalCatalog,
  tokenize,
} from "./local-bm25.mjs";

export const DEFAULT_CACHE_TTL_DAYS = Object.freeze({
  frequent: 7,
  slow: 30,
});

const DEFAULT_TIMEOUT_MS = 5000;
const DEFAULT_MAX_BYTES = 262144; // 256 KB
const DEFAULT_CONCURRENCY = 3;
const MAX_REDIRECTS = 3;

const VALID_CATEGORIES = new Set([
  "website-inspiration",
  "components-interactions",
  "typography",
  "visual-assets-backgrounds",
]);

const VALID_CAPABILITY_STATES = new Set([
  "LIVE_SUPPORTED",
  "MANUAL_REFERENCE_ONLY",
  "HOST_PROVIDER_REQUIRED",
  "AUTHENTICATION_REQUIRED",
  "OFFLINE_CATALOG_ONLY",
  "TEMPORARILY_UNAVAILABLE",
  "RESTRICTED",
  "UNVERIFIED",
]);

const VALID_PURPOSES = new Set([
  "INSPIRATION",
  "CODE_REUSE",
  "ASSET_REUSE",
  "TYPOGRAPHY_DISCOVERY",
  "DESIGN_PRINCIPLE",
]);

const VALID_CACHE_POLICIES = new Set(["standard", "metadata-only", "never-cache"]);

const CREDENTIAL_PATTERNS = [
  /(?:api[_-]?key|access[_-]?token|secret[_-]?key|client[_-]?secret|bearer\s+[a-z0-9._-]{8,})/i,
  /https?:\/\/[^/\s@]+:[^/\s@]+@/i,
  /\b(?:sk_live|pk_live|ghp_|gho_|AIza[0-9A-Za-z_-]{20,})\b/,
];

const SOURCE_REGISTRY_PATH = path.join(POLICY_ROOT, "source-registry.json");

/**
 * Load `skills/formforge/assets/policy/source-registry.json`.
 * @returns {Record<string, any>}
 */
export function loadSourceRegistry() {
  return readJson(SOURCE_REGISTRY_PATH);
}

/**
 * Validate a source registry object for structural integrity, unique IDs,
 * valid categories/states, approved HTTPS endpoints, license metadata,
 * zero embedded credentials, and Fontshare runtime-only policy.
 *
 * @param {unknown} registry
 * @returns {{ valid: boolean, errors: string[] }}
 */
export function validateSourceRegistry(registry) {
  const errors = [];
  if (!registry || typeof registry !== "object" || Array.isArray(registry)) {
    return { valid: false, errors: ["Source registry must be a plain JSON object"] };
  }

  // Scan serialized registry for accidental embedded credentials
  let rawJson = "";
  try {
    rawJson = JSON.stringify(registry);
  } catch {
    errors.push("Source registry is not JSON-serializable");
  }
  for (const re of CREDENTIAL_PATTERNS) {
    if (re.test(rawJson)) {
      errors.push(`Potential embedded credential detected in source registry (${re.source})`);
    }
  }

  if (!Array.isArray(registry.sources) || registry.sources.length === 0) {
    errors.push("Source registry must declare a non-empty sources array");
    return { valid: false, errors };
  }

  const seenIds = new Set();

  for (let i = 0; i < registry.sources.length; i += 1) {
    const src = registry.sources[i];
    const prefix = `sources[${i}] (${src?.id || "unknown"})`;

    if (!src || typeof src !== "object" || Array.isArray(src)) {
      errors.push(`${prefix}: must be an object`);
      continue;
    }

    if (typeof src.id !== "string" || !/^[a-z0-9][a-z0-9-]*$/.test(src.id)) {
      errors.push(`${prefix}: invalid id "${src.id}"`);
    } else if (seenIds.has(src.id)) {
      errors.push(`${prefix}: duplicate source id "${src.id}"`);
    } else {
      seenIds.add(src.id);
    }

    if (typeof src.name !== "string" || src.name.trim().length === 0) {
      errors.push(`${prefix}: name must be a non-empty string`);
    }

    if (!VALID_CATEGORIES.has(src.category)) {
      errors.push(`${prefix}: invalid category "${src.category}"`);
    }

    if (!VALID_CAPABILITY_STATES.has(src.capabilityStatus)) {
      errors.push(`${prefix}: invalid capabilityStatus "${src.capabilityStatus}"`);
    }

    if (!Array.isArray(src.purposes) || src.purposes.length === 0) {
      errors.push(`${prefix}: purposes must be a non-empty array`);
    } else {
      for (const p of src.purposes) {
        if (!VALID_PURPOSES.has(p)) {
          errors.push(`${prefix}: invalid purpose "${p}"`);
        }
      }
    }

    if (!VALID_CACHE_POLICIES.has(src.cachePolicy)) {
      errors.push(`${prefix}: invalid cachePolicy "${src.cachePolicy}"`);
    }

    if (
      (src.capabilityStatus === "AUTHENTICATION_REQUIRED" || src.capabilityStatus === "RESTRICTED") &&
      src.cachePolicy !== "never-cache"
    ) {
      errors.push(`${prefix}: ${src.capabilityStatus} sources must use cachePolicy "never-cache"`);
    }

    if (!Array.isArray(src.approvedEndpoints)) {
      errors.push(`${prefix}: approvedEndpoints must be an array`);
    } else {
      if (src.capabilityStatus === "LIVE_SUPPORTED" && src.approvedEndpoints.length === 0) {
        errors.push(`${prefix}: LIVE_SUPPORTED source must declare at least one approvedEndpoint`);
      }
      for (const ep of src.approvedEndpoints) {
        if (!ep || typeof ep.url !== "string") {
          errors.push(`${prefix}: approvedEndpoint missing url`);
          continue;
        }
        try {
          const parsed = new URL(ep.url);
          if (parsed.protocol !== "https:") {
            errors.push(`${prefix}: approvedEndpoint must use https (${ep.url})`);
          }
          if (parsed.username || parsed.password) {
            errors.push(`${prefix}: approvedEndpoint must not contain credentials (${ep.url})`);
          }
        } catch {
          errors.push(`${prefix}: invalid approvedEndpoint URL (${ep.url})`);
        }
      }
    }

    if (!src.license || typeof src.license !== "object") {
      errors.push(`${prefix}: missing license metadata`);
    } else {
      if (typeof src.license.spdx !== "string" || src.license.spdx.trim().length === 0) {
        errors.push(`${prefix}: license.spdx must be a non-empty string`);
      }
      if (typeof src.license.redistributable !== "boolean") {
        errors.push(`${prefix}: license.redistributable must be boolean`);
      }
      if (typeof src.license.runtimeDiscoveryOnly !== "boolean") {
        errors.push(`${prefix}: license.runtimeDiscoveryOnly must be boolean`);
      }
      if (typeof src.license.policyNote !== "string" || src.license.policyNote.trim().length === 0) {
        errors.push(`${prefix}: license.policyNote must be a non-empty string`);
      }
    }

    // Explicit Fontshare runtime-only non-redistributable policy check
    if (src.id === "fontshare") {
      if (src.license?.redistributable !== false || src.license?.runtimeDiscoveryOnly !== true) {
        errors.push(`${prefix}: Fontshare must have redistributable=false and runtimeDiscoveryOnly=true`);
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

function sanitizeUntrustedText(raw, maxLen = 500) {
  if (typeof raw !== "string") return "";
  return raw
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

function isUrlApprovedForSource(targetUrl, source, allowLocalhostForTest = false) {
  let parsed;
  try {
    parsed = new URL(targetUrl);
  } catch {
    return false;
  }

  if (parsed.username || parsed.password) return false;
  if (parsed.protocol !== "https:" && !(allowLocalhostForTest && parsed.protocol === "http:" && (parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost"))) {
    return false;
  }

  const exactMatch = (source.approvedEndpoints || []).some((ep) => ep.url === targetUrl);
  if (exactMatch) return true;

  const allowedDomains = Array.isArray(source.allowedDomains) ? source.allowedDomains : [];
  return allowedDomains.some((dom) => parsed.hostname.toLowerCase() === String(dom).toLowerCase());
}

/**
 * Parse JSON registry responses into normalized discovery candidates.
 * @param {string} bodyText
 * @param {Record<string, any>} source
 * @param {string} query
 */
function parseJsonRegistry(bodyText, source, query) {
  let parsed;
  try {
    parsed = JSON.parse(bodyText);
  } catch (err) {
    return { ok: false, reason: "MALFORMED_RESPONSE", error: `Invalid JSON: ${err.message}`, items: [] };
  }

  let rawList = [];
  if (Array.isArray(parsed)) {
    rawList = parsed;
  } else if (parsed && typeof parsed === "object") {
    if (Array.isArray(parsed.items)) rawList = parsed.items;
    else if (Array.isArray(parsed.fonts)) rawList = parsed.fonts;
    else if (Array.isArray(parsed.results)) rawList = parsed.results;
    else {
      // Keyed registry object (e.g., Iconify collections)
      rawList = Object.entries(parsed)
        .filter(([, val]) => val && typeof val === "object")
        .map(([key, val]) => ({ id: key, ...val }));
    }
  } else {
    return { ok: false, reason: "MALFORMED_RESPONSE", error: "JSON root must be array or object", items: [] };
  }

  const queryTerms = tokenize(query);
  const candidates = [];

  for (let i = 0; i < rawList.length; i += 1) {
    const row = rawList[i];
    if (!row || typeof row !== "object") continue;

    const rawId = row.id || row.name || row.slug || row.family || `${source.id}-${i}`;
    const title = sanitizeUntrustedText(String(row.title || row.name || row.family || rawId), 160);
    const summary = sanitizeUntrustedText(
      String(row.description || row.summary || row.category || `Registry entry from ${source.name}`),
      320,
    );
    const url =
      typeof row.url === "string" && row.url.startsWith("http")
        ? row.url
        : typeof row.homepage === "string" && row.homepage.startsWith("http")
          ? row.homepage
          : source.approvedEndpoints?.[0]?.url || null;

    const tags = [
      ...(Array.isArray(row.tags) ? row.tags : []),
      ...(Array.isArray(row.categories) ? row.categories : []),
      ...(typeof row.category === "string" ? [row.category] : []),
      ...(typeof row.type === "string" ? [row.type] : []),
    ]
      .map((t) => sanitizeUntrustedText(String(t), 60).toLowerCase())
      .filter(Boolean);

    const searchable = `${rawId} ${title} ${summary} ${tags.join(" ")}`.toLowerCase();
    const matchedTerms = queryTerms.filter((t) => searchable.includes(t));
    if (queryTerms.length > 0 && matchedTerms.length === 0) continue;

    candidates.push({
      id: `${source.id}:${String(rawId).toLowerCase().replace(/[^a-z0-9._-]+/g, "-")}`,
      title,
      category: source.category,
      summary,
      sourceTier: "live-fetch",
      sourceId: source.id,
      canonicalUrl: url,
      license: row.license?.spdx || row.license || source.license?.spdx || null,
      redistributable: Boolean(source.license?.redistributable),
      tags,
      visualInspectionPerformed: false,
      ranking: {
        lexicalScore: Math.round((matchedTerms.length / Math.max(1, queryTerms.length)) * 1000) / 1000,
        matchedTerms: [...new Set(matchedTerms)].sort(),
        matchedTags: tags.filter((t) => matchedTerms.some((m) => t.includes(m))).sort(),
        compatibilitySignals: [`live-source:${source.id}`],
        warnings: ["Metadata-only live registry match; no rendered visual inspection performed."],
        note: "Lexical relevance only; not an aesthetic quality score",
      },
    });
  }

  return { ok: true, items: candidates };
}

/**
 * Parse RSS `<item>` or Atom `<entry>` XML feeds safely without executing content.
 * @param {string} bodyText
 * @param {Record<string, any>} source
 * @param {string} query
 */
function parseRssFeed(bodyText, source, query) {
  if (!/<(?:rss|feed|channel)\b/i.test(bodyText) || !/<\/(?:rss|feed|channel)>/i.test(bodyText)) {
    return { ok: false, reason: "MALFORMED_RESPONSE", error: "XML is not a complete RSS/Atom feed", items: [] };
  }
  const openItems = (bodyText.match(/<item\b[^>]*>/gi) || []).length;
  const closeItems = (bodyText.match(/<\/item>/gi) || []).length;
  const openEntries = (bodyText.match(/<entry\b[^>]*>/gi) || []).length;
  const closeEntries = (bodyText.match(/<\/entry>/gi) || []).length;
  if (openItems !== closeItems || openEntries !== closeEntries) {
    return { ok: false, reason: "MALFORMED_RESPONSE", error: "Truncated or unclosed RSS/Atom item tags", items: [] };
  }

  const itemBlocks = [
    ...(bodyText.match(/<item\b[^>]*>[\s\S]*?<\/item>/gi) || []),
    ...(bodyText.match(/<entry\b[^>]*>[\s\S]*?<\/entry>/gi) || []),
  ];

  const extractTag = (block, tagName) => {
    const m = block.match(new RegExp(`<${tagName}\\b[^>]*>([\\s\\S]*?)<\\/${tagName}>`, "i"));
    return m ? sanitizeUntrustedText(m[1], 320) : "";
  };

  const extractAtomLink = (block) => {
    const hrefMatch = block.match(/<link\b[^>]*href=["']([^"']+)["'][^>]*\/?>/i);
    if (hrefMatch) return hrefMatch[1].trim();
    return extractTag(block, "link");
  };

  const queryTerms = tokenize(query);
  const candidates = [];

  for (let i = 0; i < itemBlocks.length; i += 1) {
    const block = itemBlocks[i];
    const title = extractTag(block, "title");
    const link = extractAtomLink(block);
    const desc = extractTag(block, "description") || extractTag(block, "summary");
    if (!title && !link) continue;

    const searchable = `${title} ${desc} ${link}`.toLowerCase();
    const matchedTerms = queryTerms.filter((t) => searchable.includes(t));
    if (queryTerms.length > 0 && matchedTerms.length === 0) continue;

    candidates.push({
      id: `${source.id}:item-${i + 1}`,
      title: title || link,
      category: source.category,
      summary: desc || `RSS feed entry from ${source.name}`,
      sourceTier: "live-fetch",
      sourceId: source.id,
      canonicalUrl: link || source.approvedEndpoints?.[0]?.url || null,
      license: source.license?.spdx || null,
      redistributable: Boolean(source.license?.redistributable),
      tags: ["rss", source.category],
      visualInspectionPerformed: false,
      parserLimitation: "RSS extraction provides feed title, summary, and link metadata only.",
      ranking: {
        lexicalScore: Math.round((matchedTerms.length / Math.max(1, queryTerms.length)) * 1000) / 1000,
        matchedTerms: [...new Set(matchedTerms)].sort(),
        matchedTags: [],
        compatibilitySignals: [`live-rss:${source.id}`],
        warnings: ["RSS metadata only; no rendered visual inspection performed."],
        note: "Lexical relevance only; not an aesthetic quality score",
      },
    });
  }

  return { ok: true, items: candidates };
}

/**
 * Parse XML sitemap `<url><loc>` entries safely.
 * Explicitly documents that sitemap URLs are NOT full semantic search results.
 * @param {string} bodyText
 * @param {Record<string, any>} source
 * @param {string} query
 */
function parseXmlSitemap(bodyText, source, query) {
  const hasUrlset = /<urlset\b/i.test(bodyText) && /<\/urlset>/i.test(bodyText);
  const hasIndex = /<sitemapindex\b/i.test(bodyText) && /<\/sitemapindex>/i.test(bodyText);
  if (!hasUrlset && !hasIndex) {
    return { ok: false, reason: "MALFORMED_RESPONSE", error: "XML is not a complete sitemap", items: [] };
  }
  const openUrls = (bodyText.match(/<url\b[^>]*>/gi) || []).length;
  const closeUrls = (bodyText.match(/<\/url>/gi) || []).length;
  if (openUrls !== closeUrls) {
    return { ok: false, reason: "MALFORMED_RESPONSE", error: "Truncated or unclosed sitemap <url> tags", items: [] };
  }

  const urlBlocks = bodyText.match(/<url\b[^>]*>[\s\S]*?<\/url>/gi) || [];
  const queryTerms = tokenize(query);
  const candidates = [];

  for (let i = 0; i < urlBlocks.length; i += 1) {
    const locMatch = urlBlocks[i].match(/<loc\b[^>]*>([\s\S]*?)<\/loc>/i);
    if (!locMatch) continue;
    const loc = sanitizeUntrustedText(locMatch[1], 400);
    if (!loc.startsWith("http")) continue;

    const slugText = loc.replace(/https?:\/\/[^/]+/, "").replace(/[/_-]+/g, " ");
    const matchedTerms = queryTerms.filter((t) => slugText.toLowerCase().includes(t));
    if (queryTerms.length > 0 && matchedTerms.length === 0) continue;

    candidates.push({
      id: `${source.id}:url-${i + 1}`,
      title: slugText.trim() || loc,
      category: source.category,
      summary: `Sitemap URL discovered from ${source.name}: ${loc}`,
      sourceTier: "live-fetch",
      sourceId: source.id,
      canonicalUrl: loc,
      license: source.license?.spdx || null,
      redistributable: Boolean(source.license?.redistributable),
      tags: ["sitemap", source.category],
      visualInspectionPerformed: false,
      isSitemapUrlOnly: true,
      parserLimitation: "Sitemap URLs provide URL slugs only; not full semantic search results.",
      ranking: {
        lexicalScore: Math.round((matchedTerms.length / Math.max(1, queryTerms.length)) * 1000) / 1000,
        matchedTerms: [...new Set(matchedTerms)].sort(),
        matchedTags: [],
        compatibilitySignals: [`live-sitemap:${source.id}`],
        warnings: ["Sitemap URL slug match only; not a full semantic search result."],
        note: "Lexical relevance only; not an aesthetic quality score",
      },
    });
  }

  return { ok: true, items: candidates };
}

function getCacheFilePath(projectDir, sourceId, endpointUrl) {
  const runtimePaths = getRuntimePaths(projectDir);
  const keyHash = hashBufferSha256(`${sourceId}|${endpointUrl}`).slice(0, 24);
  return path.join(runtimePaths.discoveryCache, `${sourceId}-${keyHash}.json`);
}

function readCacheEntry(cacheFile, ttlDays, nowMs) {
  if (!fs.existsSync(cacheFile)) {
    return { status: "MISS", entry: null };
  }
  try {
    const parsed = readJson(cacheFile);
    if (
      !parsed ||
      typeof parsed !== "object" ||
      typeof parsed.fetchedAtMs !== "number" ||
      typeof parsed.bodyText !== "string" ||
      typeof parsed.format !== "string"
    ) {
      return { status: "INVALID", entry: null };
    }
    const ageMs = nowMs - parsed.fetchedAtMs;
    const ttlMs = ttlDays * 24 * 60 * 60 * 1000;
    if (ageMs >= 0 && ageMs <= ttlMs) {
      return { status: "HIT_FRESH", entry: parsed };
    }
    return { status: "HIT_STALE", entry: parsed };
  } catch {
    return { status: "INVALID", entry: null };
  }
}

/**
 * Perform a bounded HTTP GET with timeout, size limit, content-type validation,
 * and strict redirect validation against the source's approved domains.
 */
async function boundedFetch({ url, source, expectedFormat, timeoutMs, maxBytes, fetchImpl, allowLocalhostForTest }) {
  let currentUrl = url;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    if (!isUrlApprovedForSource(currentUrl, source, allowLocalhostForTest)) {
      return { ok: false, reason: hop === 0 ? "UNAPPROVED_ENDPOINT" : "UNAPPROVED_REDIRECT", error: `Unapproved URL: ${currentUrl}` };
    }

    const controller = new AbortController();
    const timerId = setTimeout(() => controller.abort(), timeoutMs);

    let res;
    try {
      res = await fetchImpl(currentUrl, {
        method: "GET",
        redirect: "manual",
        signal: controller.signal,
        headers: {
          "user-agent": "Formforge-Discovery/6.0.0-alpha.3",
          "accept": expectedFormat === "json"
            ? "application/json"
            : "application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9",
        },
      });
    } catch (err) {
      clearTimeout(timerId);
      const isAbort = err && (err.name === "AbortError" || /abort|timeout/i.test(String(err.message)));
      return {
        ok: false,
        reason: isAbort ? "TIMEOUT" : "NETWORK_ERROR",
        error: err instanceof Error ? err.message : String(err),
      };
    }

    // Handle redirects manually so we strictly validate redirect targets
    if (res.status >= 300 && res.status < 400) {
      clearTimeout(timerId);
      const location = res.headers?.get?.("location");
      if (!location) {
        return { ok: false, reason: "MALFORMED_REDIRECT", error: "Redirect missing Location header" };
      }
      currentUrl = new URL(location, currentUrl).toString();
      continue;
    }

    if (res.status === 401 || res.status === 403) {
      clearTimeout(timerId);
      return { ok: false, reason: "AUTHENTICATION_REQUIRED", error: `HTTP ${res.status}` };
    }
    if (res.status === 429) {
      clearTimeout(timerId);
      return { ok: false, reason: "RATE_LIMITED", error: "HTTP 429 Too Many Requests" };
    }
    if (!res.ok) {
      clearTimeout(timerId);
      return { ok: false, reason: `HTTP_${res.status}`, error: `HTTP ${res.status}` };
    }

    const contentType = String(res.headers?.get?.("content-type") || "").toLowerCase();
    if (expectedFormat === "json" && contentType && !contentType.includes("json")) {
      clearTimeout(timerId);
      return { ok: false, reason: "UNSUPPORTED_FORMAT", error: `Unexpected content-type: ${contentType}` };
    }
    if (
      (expectedFormat === "rss" || expectedFormat === "sitemap") &&
      contentType &&
      !contentType.includes("xml") &&
      !contentType.includes("rss") &&
      !contentType.includes("atom") &&
      !contentType.includes("text/plain")
    ) {
      clearTimeout(timerId);
      return { ok: false, reason: "UNSUPPORTED_FORMAT", error: `Unexpected content-type: ${contentType}` };
    }

    const contentLengthHeader = res.headers?.get?.("content-length");
    if (contentLengthHeader) {
      const declaredLen = Number.parseInt(contentLengthHeader, 10);
      if (Number.isFinite(declaredLen) && declaredLen > maxBytes) {
        clearTimeout(timerId);
        return { ok: false, reason: "RESPONSE_TOO_LARGE", error: `Content-Length ${declaredLen} exceeds ${maxBytes} bytes` };
      }
    }

    let bodyBuffer;
    try {
      if (res.body && typeof res.body.getReader === "function") {
        const reader = res.body.getReader();
        const chunks = [];
        let total = 0;
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          const chunk = Buffer.from(value);
          total += chunk.byteLength;
          if (total > maxBytes) {
            try {
              await reader.cancel();
            } catch {
              // ignore cancel error
            }
            clearTimeout(timerId);
            return { ok: false, reason: "RESPONSE_TOO_LARGE", error: `Response exceeded ${maxBytes} bytes` };
          }
          chunks.push(chunk);
        }
        bodyBuffer = Buffer.concat(chunks);
      } else {
        const text = await res.text();
        bodyBuffer = Buffer.from(text, "utf8");
        if (bodyBuffer.byteLength > maxBytes) {
          clearTimeout(timerId);
          return { ok: false, reason: "RESPONSE_TOO_LARGE", error: `Response exceeded ${maxBytes} bytes` };
        }
      }
    } catch (err) {
      clearTimeout(timerId);
      const isAbort = err && (err.name === "AbortError" || /abort|timeout/i.test(String(err.message)));
      return {
        ok: false,
        reason: isAbort ? "TIMEOUT" : "NETWORK_ERROR",
        error: err instanceof Error ? err.message : String(err),
      };
    }

    clearTimeout(timerId);
    return {
      ok: true,
      bodyText: bodyBuffer.toString("utf8"),
      bytes: bodyBuffer.byteLength,
      contentType,
      finalUrl: currentUrl,
    };
  }

  return { ok: false, reason: "TOO_MANY_REDIRECTS", error: `Exceeded ${MAX_REDIRECTS} redirects` };
}

/**
 * Execute bounded-concurrency async worker pool.
 */
async function runWithConcurrency(items, limit, worker) {
  const results = new Array(items.length);
  let nextIdx = 0;
  const workerCount = Math.min(Math.max(1, limit), items.length);

  async function runOne() {
    while (true) {
      const idx = nextIdx;
      nextIdx += 1;
      if (idx >= items.length) break;
      results[idx] = await worker(items[idx], idx);
    }
  }

  await Promise.all(Array.from({ length: workerCount }, () => runOne()));
  return results;
}

/**
 * Fetch approved live sources with strict endpoint validation, caching,
 * bounded timeout/size/concurrency, and TC-05 degradation telemetry.
 *
 * @param {{
 *   query: string,
 *   sources?: Array<string | Record<string, any>>,
 *   projectDir?: string | null,
 *   cacheTtlDays?: number | null,
 *   timeoutMs?: number,
 *   maxBytes?: number,
 *   concurrency?: number,
 *   fetchImpl?: typeof fetch,
 *   nowMs?: number,
 *   allowLocalhostForTest?: boolean,
 * }} opts
 */
export async function fetchApprovedSources({
  query,
  sources = null,
  purpose = null,
  category = null,
  framework = null,
  projectDir = null,
  cacheTtlDays = null,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  maxBytes = DEFAULT_MAX_BYTES,
  concurrency = DEFAULT_CONCURRENCY,
  fetchImpl = globalThis.fetch,
  nowMs = Date.now(),
  allowLocalhostForTest = false,
} = {}) {
  if (typeof query !== "string" || query.trim().length === 0) {
    throw badArgs("fetchApprovedSources requires a non-empty query string");
  }

  const registry = loadSourceRegistry();
  const byId = new Map((registry.sources || []).map((s) => [s.id, s]));

  // Resolve requested source entries
  let targetSources = [];
  if (Array.isArray(sources) && sources.length > 0) {
    for (const entry of sources) {
      if (typeof entry === "string") {
        const found = byId.get(entry);
        if (found) {
          targetSources.push(found);
        } else {
          targetSources.push({
            id: entry,
            name: entry,
            capabilityStatus: "UNVERIFIED",
            approvedEndpoints: [],
            allowedDomains: [],
            cachePolicy: "never-cache",
            _unknown: true,
          });
        }
      } else if (entry && typeof entry === "object") {
        targetSources.push(entry);
      }
    }
  } else {
    // Default live selection: all LIVE_SUPPORTED sources plus HOST_PROVIDER_REQUIRED handoffs
    targetSources = (registry.sources || []).filter(
      (s) => s.capabilityStatus === "LIVE_SUPPORTED" || s.capabilityStatus === "HOST_PROVIDER_REQUIRED",
    );
  }

  const allCandidates = [];
  const hostProviderHandoffs = [];
  const failedSources = [];
  const succeededSources = [];
  const failureReasonSet = new Set();
  const perSourceStatus = {};
  const warnings = [];
  const observedCacheStatuses = new Set();

  await runWithConcurrency(targetSources, concurrency, async (source) => {
    const t0 = createTimer();
    const srcId = source.id || "unknown";

    if (source._unknown) {
      failedSources.push(srcId);
      failureReasonSet.add("UNKNOWN_SOURCE");
      perSourceStatus[srcId] = {
        status: "FAILED",
        cacheStatus: "MISS",
        reason: "UNKNOWN_SOURCE",
        itemCount: 0,
        durationMs: t0.elapsedMs(),
      };
      return;
    }

    const requiresRedistributable = purpose === "CODE_REUSE" || purpose === "ASSET_REUSE";
    if (requiresRedistributable && !Boolean(source.license?.redistributable)) {
      perSourceStatus[srcId] = {
        status: "SKIPPED",
        cacheStatus: "MISS",
        reason: "LICENSE_NOT_REDISTRIBUTABLE",
        itemCount: 0,
        durationMs: t0.elapsedMs(),
      };
      return;
    }

    if (
      typeof category === "string" &&
      category.trim().length > 0 &&
      typeof source.category === "string" &&
      source.category.toLowerCase() !== category.trim().toLowerCase()
    ) {
      perSourceStatus[srcId] = {
        status: "SKIPPED",
        cacheStatus: "MISS",
        reason: "CATEGORY_MISMATCH",
        itemCount: 0,
        durationMs: t0.elapsedMs(),
      };
      return;
    }

    if (source.capabilityStatus === "HOST_PROVIDER_REQUIRED") {
      hostProviderHandoffs.push({
        sourceId: srcId,
        name: source.name,
        category: source.category,
        capabilityStatus: "HOST_PROVIDER_REQUIRED",
        handoffTier: "tier-3-host-handoff",
        handoffAction: "Use host web-browsing or search provider to inspect visual references.",
        query,
        manualUrl: source.approvedEndpoints?.[0]?.url || null,
      });
      perSourceStatus[srcId] = {
        status: "HOST_PROVIDER_REQUIRED",
        cacheStatus: "MISS",
        reason: "HOST_PROVIDER_REQUIRED",
        itemCount: 0,
        durationMs: t0.elapsedMs(),
      };
      return;
    }

    if (
      source.capabilityStatus === "AUTHENTICATION_REQUIRED" ||
      source.capabilityStatus === "RESTRICTED" ||
      source.capabilityStatus === "MANUAL_REFERENCE_ONLY" ||
      source.capabilityStatus === "OFFLINE_CATALOG_ONLY" ||
      source.capabilityStatus === "UNVERIFIED" ||
      source.capabilityStatus === "TEMPORARILY_UNAVAILABLE"
    ) {
      failedSources.push(srcId);
      failureReasonSet.add(source.capabilityStatus);
      perSourceStatus[srcId] = {
        status: "SKIPPED",
        cacheStatus: "MISS",
        reason: source.capabilityStatus,
        itemCount: 0,
        durationMs: t0.elapsedMs(),
      };
      return;
    }

    const endpoint = source.approvedEndpoints?.[0];
    if (!endpoint || !endpoint.url) {
      failedSources.push(srcId);
      failureReasonSet.add("NO_APPROVED_ENDPOINT");
      perSourceStatus[srcId] = {
        status: "FAILED",
        cacheStatus: "MISS",
        reason: "NO_APPROVED_ENDPOINT",
        itemCount: 0,
        durationMs: t0.elapsedMs(),
      };
      return;
    }

    const format = endpoint.format || source.format || "json";
    const ttlDays =
      typeof cacheTtlDays === "number" && Number.isFinite(cacheTtlDays) && cacheTtlDays >= 0
        ? cacheTtlDays
        : source.ttlTier === "slow"
          ? DEFAULT_CACHE_TTL_DAYS.slow
          : DEFAULT_CACHE_TTL_DAYS.frequent;

    const canCache = Boolean(projectDir) && source.cachePolicy !== "never-cache";
    const cacheFile = canCache ? getCacheFilePath(projectDir, srcId, endpoint.url) : null;

    let cacheState = { status: "MISS", entry: null };
    if (cacheFile) {
      cacheState = readCacheEntry(cacheFile, ttlDays, nowMs);
    }

    const parseBody = (bodyText) => {
      if (format === "json") return parseJsonRegistry(bodyText, source, query);
      if (format === "rss") return parseRssFeed(bodyText, source, query);
      if (format === "sitemap") return parseXmlSitemap(bodyText, source, query);
      return { ok: false, reason: "UNSUPPORTED_FORMAT", error: `Unsupported format: ${format}`, items: [] };
    };

    // Fresh cache hit: zero network I/O needed
    if (cacheState.status === "HIT_FRESH" && cacheState.entry) {
      const parsed = parseBody(cacheState.entry.bodyText);
      if (parsed.ok) {
        allCandidates.push(...parsed.items);
        succeededSources.push(srcId);
        observedCacheStatuses.add("HIT_FRESH");
        perSourceStatus[srcId] = {
          status: "OK",
          cacheStatus: "HIT_FRESH",
          reason: null,
          itemCount: parsed.items.length,
          durationMs: t0.elapsedMs(),
        };
        return;
      }
      // Cached payload was malformed -> treat as INVALID and fall through to refresh
      cacheState = { status: "INVALID", entry: null };
    }

    if (typeof fetchImpl !== "function") {
      if (cacheState.status === "HIT_STALE" && cacheState.entry) {
        const parsed = parseBody(cacheState.entry.bodyText);
        if (parsed.ok) {
          allCandidates.push(...parsed.items);
          succeededSources.push(srcId);
          observedCacheStatuses.add("HIT_STALE");
          failureReasonSet.add("OFFLINE_USING_STALE_CACHE");
          perSourceStatus[srcId] = {
            status: "DEGRADED_STALE_CACHE",
            cacheStatus: "HIT_STALE",
            reason: "OFFLINE_USING_STALE_CACHE",
            itemCount: parsed.items.length,
            durationMs: t0.elapsedMs(),
          };
          return;
        }
      }
      failedSources.push(srcId);
      failureReasonSet.add("OFFLINE");
      observedCacheStatuses.add("OFFLINE");
      perSourceStatus[srcId] = {
        status: "FAILED",
        cacheStatus: "OFFLINE",
        reason: "OFFLINE",
        itemCount: 0,
        durationMs: t0.elapsedMs(),
      };
      return;
    }

    const fetched = await boundedFetch({
      url: endpoint.url,
      source,
      expectedFormat: format,
      timeoutMs,
      maxBytes,
      fetchImpl,
      allowLocalhostForTest,
    });

    if (!fetched.ok) {
      // Network/HTTP error: fall back to stale cache if available
      if (cacheState.status === "HIT_STALE" && cacheState.entry) {
        const parsed = parseBody(cacheState.entry.bodyText);
        if (parsed.ok) {
          allCandidates.push(...parsed.items);
          succeededSources.push(srcId);
          observedCacheStatuses.add("HIT_STALE");
          failureReasonSet.add(fetched.reason);
          warnings.push(`Source "${srcId}" failed (${fetched.reason}); served stale cache.`);
          perSourceStatus[srcId] = {
            status: "DEGRADED_STALE_CACHE",
            cacheStatus: "HIT_STALE",
            reason: fetched.reason,
            itemCount: parsed.items.length,
            durationMs: t0.elapsedMs(),
          };
          return;
        }
      }

      const finalCacheStatus =
        fetched.reason === "NETWORK_ERROR" || fetched.reason === "TIMEOUT"
          ? "OFFLINE"
          : cacheState.status;
      observedCacheStatuses.add(finalCacheStatus);
      failedSources.push(srcId);
      failureReasonSet.add(fetched.reason);
      perSourceStatus[srcId] = {
        status: "FAILED",
        cacheStatus: finalCacheStatus,
        reason: fetched.reason,
        itemCount: 0,
        durationMs: t0.elapsedMs(),
      };
      return;
    }

    const parsed = parseBody(fetched.bodyText);
    if (!parsed.ok) {
      failedSources.push(srcId);
      failureReasonSet.add(parsed.reason);
      observedCacheStatuses.add(cacheState.status);
      perSourceStatus[srcId] = {
        status: "FAILED",
        cacheStatus: cacheState.status,
        reason: parsed.reason,
        itemCount: 0,
        durationMs: t0.elapsedMs(),
      };
      return;
    }

    // Write valid response to project-local discovery cache if allowed
    let finalCacheStatus = cacheState.status === "HIT_STALE" || cacheState.status === "INVALID" ? "REFRESHED" : "MISS";
    if (cacheFile) {
      try {
        writeJsonAtomic(
          cacheFile,
          {
            schemaVersion: "1.0.0",
            sourceId: srcId,
            endpointUrl: endpoint.url,
            format,
            fetchedAtMs: nowMs,
            fetchedAt: new Date(nowMs).toISOString(),
            bodyText: fetched.bodyText,
          },
          { projectDir },
        );
        finalCacheStatus = "REFRESHED";
      } catch (err) {
        warnings.push(`Unable to write discovery cache for "${srcId}": ${err.message}`);
      }
    }

    observedCacheStatuses.add(finalCacheStatus);
    allCandidates.push(...parsed.items);
    succeededSources.push(srcId);
    perSourceStatus[srcId] = {
      status: "OK",
      cacheStatus: finalCacheStatus,
      reason: null,
      itemCount: parsed.items.length,
      durationMs: t0.elapsedMs(),
    };
  });

  // Compute overall cacheStatus and tierUsed
  let cacheStatus = "MISS";
  if (observedCacheStatuses.has("HIT_FRESH") && observedCacheStatuses.size === 1) {
    cacheStatus = "HIT_FRESH";
  } else if (observedCacheStatuses.has("REFRESHED")) {
    cacheStatus = "REFRESHED";
  } else if (observedCacheStatuses.has("HIT_STALE")) {
    cacheStatus = "HIT_STALE";
  } else if (observedCacheStatuses.has("OFFLINE")) {
    cacheStatus = "OFFLINE";
  } else if (observedCacheStatuses.has("INVALID")) {
    cacheStatus = "INVALID";
  }

  const fallbackUsed =
    failedSources.length > 0 ||
    observedCacheStatuses.has("HIT_STALE") ||
    (succeededSources.length === 0 && hostProviderHandoffs.length > 0);

  let tierUsed = "tier-2-live";
  if (succeededSources.length === 0 && hostProviderHandoffs.length > 0) {
    tierUsed = "tier-3-host-handoff";
  } else if (succeededSources.length === 0) {
    tierUsed = "tier-1-local";
  } else if (cacheStatus === "HIT_FRESH" || cacheStatus === "HIT_STALE") {
    tierUsed = "tier-2-cache";
  }

  const requiresRedistributablePost = purpose === "CODE_REUSE" || purpose === "ASSET_REUSE";
  const categoryFilter = typeof category === "string" && category.trim().length > 0 ? category.trim().toLowerCase() : null;
  const frameworkFilter = typeof framework === "string" && framework.trim().length > 0 ? framework.trim().toLowerCase() : null;
  const filteredCandidates = allCandidates.filter((item) => {
    if (requiresRedistributablePost && item.redistributable !== true) return false;
    if (categoryFilter && typeof item.category === "string" && item.category.toLowerCase() !== categoryFilter) return false;
    if (
      frameworkFilter &&
      Array.isArray(item.frameworks) &&
      item.frameworks.length > 0 &&
      !item.frameworks.some((fw) => String(fw).toLowerCase() === frameworkFilter)
    ) {
      return false;
    }
    return true;
  });
  const deduped = deduplicateCandidates(filteredCandidates);

  return {
    candidates: deduped,
    hostProviderHandoffs,
    warnings,
    telemetry: {
      fallbackUsed,
      tierUsed,
      failureReasons: [...failureReasonSet].sort(),
      failedSources: [...failedSources].sort(),
      succeededSources: [...succeededSources].sort(),
      cacheStatus,
      perSourceStatus,
    },
  };
}

function buildDiscoverHelpData() {
  return {
    command: "discover",
    usage: "ff discover <list|get|search> [options]",
    subcommands: {
      list: "ff discover list [--project <dir>] [--category <cat>] [--mode <register>] [--purpose <purpose>] [--limit <n>] [--json]",
      get: "ff discover get --id <id> [--project <dir>] [--json]",
      search: "ff discover search --query \"<query>\" [--project <dir>] [--live] [--mode <register>] [--purpose <purpose>] [--framework <fw>] [--cache-ttl <days>] [--limit <n>] [--json]",
    },
    options: [
      "--query <text>",
      "--id <id>",
      "--project <dir>",
      "--live",
      "--category <cat>",
      "--mode <register>",
      "--purpose <INSPIRATION|CODE_REUSE|ASSET_REUSE|TYPOGRAPHY_DISCOVERY|DESIGN_PRINCIPLE>",
      "--framework <fw>",
      "--cache-ttl <days>",
      "--limit <n>",
      "--json",
      "--help",
    ],
  };
}

/**
 * CLI handler for `ff discover <list|get|search|--help>`.
 *
 * @param {string[]} argv
 * @param {{ fetchImpl?: typeof fetch, allowLocalhostForTest?: boolean }} [opts]
 * @returns {Promise<{ envelope: Record<string, unknown>, exitCode: number }>}
 */
export async function runDiscoverCommand(argv = [], opts = {}) {
  const timer = createTimer();

  try {
    if (!Array.isArray(argv) || argv.length === 0 || argv.includes("--help")) {
      const envelope = await buildEnvelope({
        command: "discover",
        ok: true,
        exitCode: EXIT_CODES.OK,
        durationMs: timer.elapsedMs(),
        data: buildDiscoverHelpData(),
      });
      return { envelope, exitCode: envelope.exitCode };
    }

    const subcommand = argv[0];
    const subArgv = argv.slice(1);

    if (subcommand === "list") {
      const parsed = parseArgs(subArgv, {
        options: {
          project: { type: "string" },
          category: { type: "string" },
          mode: { type: "string" },
          purpose: {
            type: "enum",
            values: ["INSPIRATION", "CODE_REUSE", "ASSET_REUSE", "TYPOGRAPHY_DISCOVERY", "DESIGN_PRINCIPLE"],
          },
          limit: { type: "number", integer: true, minimum: 1, maximum: 500, default: 50 },
          json: { type: "boolean", default: true },
        },
        positionals: { min: 0, max: 0 },
      });

      const projectDir = parsed.provided.has("project")
        ? resolveProjectRoot(String(parsed.options.project))
        : null;

      const listResult = listLocalCatalog({
        category: parsed.options.category ?? null,
        mode: parsed.options.mode ?? null,
        purpose: parsed.options.purpose ?? null,
        limit: Number(parsed.options.limit),
      });

      const envelope = await buildEnvelope({
        command: "discover",
        ok: true,
        exitCode: EXIT_CODES.OK,
        durationMs: timer.elapsedMs(),
        data: {
          subcommand: "list",
          ...listResult,
        },
        projectDir,
        summaryProjector: (d) => ({
          summary: true,
          command: "discover",
          subcommand: "list",
          totalAvailable: d.totalAvailable,
          totalMatched: d.totalMatched,
          returned: d.returned,
        }),
      });
      return { envelope, exitCode: envelope.exitCode };
    }

    if (subcommand === "get") {
      const parsed = parseArgs(subArgv, {
        options: {
          id: { type: "string", required: true },
          project: { type: "string" },
          json: { type: "boolean", default: true },
        },
        positionals: { min: 0, max: 0 },
      });

      const projectDir = parsed.provided.has("project")
        ? resolveProjectRoot(String(parsed.options.project))
        : null;

      const item = getLocalCatalogItem(String(parsed.options.id));
      if (!item) {
        const envelope = buildErrorEnvelope({
          command: "discover",
          code: "NOT_FOUND",
          message: `Catalog item not found: ${parsed.options.id}`,
          exitCode: EXIT_CODES.CHECK_FAILED,
          durationMs: timer.elapsedMs(),
          details: { id: parsed.options.id },
        });
        return { envelope, exitCode: envelope.exitCode };
      }

      const envelope = await buildEnvelope({
        command: "discover",
        ok: true,
        exitCode: EXIT_CODES.OK,
        durationMs: timer.elapsedMs(),
        data: {
          subcommand: "get",
          item,
        },
        projectDir,
      });
      return { envelope, exitCode: envelope.exitCode };
    }

    if (subcommand === "search") {
      const parsed = parseArgs(subArgv, {
        options: {
          query: { type: "string", required: true },
          project: { type: "string" },
          live: { type: "boolean", default: false },
          mode: { type: "string" },
          purpose: {
            type: "enum",
            values: ["INSPIRATION", "CODE_REUSE", "ASSET_REUSE", "TYPOGRAPHY_DISCOVERY", "DESIGN_PRINCIPLE"],
            default: "DESIGN_PRINCIPLE",
          },
          framework: { type: "string" },
          category: { type: "string" },
          "cache-ttl": { type: "number", minimum: 0, maximum: 365 },
          limit: { type: "number", integer: true, minimum: 1, maximum: 100, default: 10 },
          json: { type: "boolean", default: true },
        },
        positionals: { min: 0, max: 0 },
      });

      const projectDir = parsed.provided.has("project")
        ? resolveProjectRoot(String(parsed.options.project))
        : null;

      const localResult = searchLocalCatalog({
        query: String(parsed.options.query),
        projectDir,
        mode: parsed.options.mode ?? null,
        purpose: String(parsed.options.purpose),
        framework: parsed.options.framework ?? null,
        category: parsed.options.category ?? null,
        limit: Number(parsed.options.limit),
      });

      let telemetry = {
        fallbackUsed: false,
        tierUsed: "tier-1-local",
        failureReasons: [],
        failedSources: [],
        succeededSources: ["formforge-local-catalog"],
        cacheStatus: "OFFLINE",
        perSourceStatus: {
          "formforge-local-catalog": {
            status: "OK",
            cacheStatus: "OFFLINE",
            reason: null,
            itemCount: localResult.results.length,
            durationMs: timer.elapsedMs(),
          },
        },
      };
      let hostProviderHandoffs = [];
      let mergedResults = localResult.results;
      const warnings = [];

      // Opt-in ONLY: never perform network I/O without --live
      if (parsed.options.live === true) {
        const liveRes = await fetchApprovedSources({
          query: String(parsed.options.query),
          purpose: String(parsed.options.purpose),
          category: parsed.options.category ?? null,
          framework: parsed.options.framework ?? null,
          projectDir,
          cacheTtlDays: parsed.provided.has("cache-ttl") ? Number(parsed.options["cache-ttl"]) : null,
          fetchImpl: opts.fetchImpl ?? globalThis.fetch,
          allowLocalhostForTest: Boolean(opts.allowLocalhostForTest),
        });
        warnings.push(...liveRes.warnings);
        hostProviderHandoffs = liveRes.hostProviderHandoffs;
        telemetry = {
          ...liveRes.telemetry,
          fallbackUsed: liveRes.telemetry.fallbackUsed || liveRes.candidates.length === 0,
          tierUsed:
            liveRes.candidates.length > 0
              ? liveRes.telemetry.tierUsed
              : liveRes.hostProviderHandoffs.length > 0 && localResult.results.length === 0
                ? "tier-3-host-handoff"
                : "tier-1-local",
        };
        mergedResults = deduplicateCandidates([
          ...localResult.results,
          ...liveRes.candidates,
        ]).slice(0, Number(parsed.options.limit));
      }

      const principleRecords = mergedResults.slice(0, 5).map((item) => {
        const record = createPrincipleRecord({
          id: item.id,
          title: item.title || item.id,
          purpose: String(parsed.options.purpose || "DESIGN_PRINCIPLE"),
          utilizationStatus: "DISCOVERED",
          sourceId: item.sourceId || "formforge-local-catalog",
          sourceName: item.sourceName || item.sourceTier || "local-catalog",
          category: item.category || "patterns",
          canonicalUrl: item.url || item.sourceUrl || null,
          license: item.license || "MIT",
          retrievedAt: item.retrievedAt || null,
          retrievedMetadata: [
            item.summary || item.description || `Discovered candidate ${item.id}`,
          ].filter(Boolean),
          problemSolved: item.summary || item.title || `Design pattern ${item.id}`,
          applicableRegisters: Array.isArray(item.applicableRegisters) && item.applicableRegisters.length > 0
            ? item.applicableRegisters
            : ["persuasive-marketing", "operational-dense", "editorial-read", "expressive-showcase", "transactional-commerce"],
          whenAppropriate: Array.isArray(item.whenAppropriate) && item.whenAppropriate.length > 0
            ? item.whenAppropriate
            : [`Matches query: ${localResult.query}`],
          whenInappropriate: Array.isArray(item.whenInappropriate) && item.whenInappropriate.length > 0
            ? item.whenInappropriate
            : ["Do not copy mechanically without adapting to Brand Spine and tokens"],
          adaptationNotes: [],
          visualInspectionPerformed: false,
        });
        const v = validatePrincipleRecord(record);
        return v.valid ? record : null;
      }).filter(Boolean);

      const envelope = await buildEnvelope({
        command: "discover",
        ok: true,
        exitCode: EXIT_CODES.OK,
        durationMs: timer.elapsedMs(),
        data: {
          subcommand: "search",
          liveRequested: Boolean(parsed.options.live),
          query: localResult.query,
          purpose: localResult.purpose,
          mode: localResult.mode,
          framework: localResult.framework,
          projectContext: localResult.projectContext,
          results: mergedResults,
          principleRecords,
          telemetry,
          hostProviderHandoffs,
        },
        warnings,
        projectDir,
        summaryProjector: (d) => ({
          summary: true,
          command: "discover",
          subcommand: "search",
          query: d.query,
          liveRequested: d.liveRequested,
          resultCount: Array.isArray(d.results) ? d.results.length : 0,
          tierUsed: d.telemetry?.tierUsed || "tier-1-local",
          fallbackUsed: Boolean(d.telemetry?.fallbackUsed),
          cacheStatus: d.telemetry?.cacheStatus || "OFFLINE",
        }),
      });

      return { envelope, exitCode: envelope.exitCode };
    }

    throw badArgs(`Unknown discover subcommand "${subcommand}". Expected: list, get, or search.`, {
      subcommand,
      expected: ["list", "get", "search"],
    });
  } catch (err) {
    if (err instanceof ArgParseError) {
      const envelope = buildErrorEnvelope({
        command: "discover",
        code: err.code,
        message: err.message,
        exitCode: EXIT_CODES.BAD_ARGS,
        durationMs: timer.elapsedMs(),
        details: err.details,
      });
      return { envelope, exitCode: envelope.exitCode };
    }
    if (err instanceof FormforgeError) {
      const envelope = buildErrorEnvelope({
        command: "discover",
        code: err.code,
        message: err.message,
        exitCode: err.exitCode,
        durationMs: timer.elapsedMs(),
        details: err.details,
      });
      return { envelope, exitCode: envelope.exitCode };
    }
    const envelope = buildErrorEnvelope({
      command: "discover",
      code: "INTERNAL_ERROR",
      message: err instanceof Error ? err.message : String(err),
      exitCode: EXIT_CODES.INTERNAL_ERROR,
      durationMs: timer.elapsedMs(),
    });
    return { envelope, exitCode: envelope.exitCode };
  }
}
