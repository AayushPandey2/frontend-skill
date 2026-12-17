import { test } from "node:test";
import assert from "node:assert/strict";

import {
  loadSourceRegistry,
  validateSourceRegistry,
  DEFAULT_CACHE_TTL_DAYS,
} from "../../skills/formforge/scripts/lib/discover/live-fetch.mjs";

test("source-registry.json passes structural, license, endpoint, and zero-credential validation", () => {
  const registry = loadSourceRegistry();
  const res = validateSourceRegistry(registry);
  assert.equal(res.valid, true, `Validation errors: ${res.errors.join("; ")}`);

  // Covers all 4 required categories
  const categoriesPresent = new Set(registry.sources.map((s) => s.category));
  for (const cat of [
    "website-inspiration",
    "components-interactions",
    "typography",
    "visual-assets-backgrounds",
  ]) {
    assert.equal(categoriesPresent.has(cat), true, `Missing category: ${cat}`);
  }

  // Unique IDs
  const ids = registry.sources.map((s) => s.id);
  assert.equal(new Set(ids).size, ids.length, "Source IDs must be unique");

  // Unverified sources declare lastVerifiedAt: null; live-verified sources carry YYYY-MM-DD
  for (const src of registry.sources) {
    assert.ok(
      src.lastVerifiedAt === null || /^\d{4}-\d{2}-\d{2}$/.test(src.lastVerifiedAt),
      `Source ${src.id} has invalid lastVerifiedAt: ${src.lastVerifiedAt}`,
    );
  }

  // Default cache TTLs match contract
  assert.deepEqual(DEFAULT_CACHE_TTL_DAYS, { frequent: 7, slow: 30 });
});

test("Fontshare explicitly enforces runtime-discovery-only and non-redistributable license policy", () => {
  const registry = loadSourceRegistry();
  const fontshare = registry.sources.find((s) => s.id === "fontshare");
  assert.ok(fontshare, "Fontshare entry must exist in source-registry.json");
  assert.equal(fontshare.license.redistributable, false);
  assert.equal(fontshare.license.runtimeDiscoveryOnly, true);
  assert.match(fontshare.license.policyNote, /NOT be bundled or redistributed/i);
});

test("validateSourceRegistry rejects embedded credentials, duplicate IDs, non-HTTPS endpoints, and bad Fontshare policy", () => {
  const registry = loadSourceRegistry();
  const cloned = structuredClone(registry);

  // Inject fake API key
  cloned.sources[0].notes = "api_key=sk_live_1234567890abcdef";
  const credRes = validateSourceRegistry(cloned);
  assert.equal(credRes.valid, false);
  assert.ok(credRes.errors.some((e) => /credential/i.test(e)));

  // Duplicate ID
  const dup = structuredClone(registry);
  dup.sources.push({ ...dup.sources[0] });
  const dupRes = validateSourceRegistry(dup);
  assert.equal(dupRes.valid, false);
  assert.ok(dupRes.errors.some((e) => /duplicate source id/i.test(e)));

  // Non-HTTPS endpoint
  const badUrl = structuredClone(registry);
  const liveSrc = badUrl.sources.find((s) => s.capabilityStatus === "LIVE_SUPPORTED");
  liveSrc.approvedEndpoints[0].url = "http://insecure.example.com/feed.json";
  const urlRes = validateSourceRegistry(badUrl);
  assert.equal(urlRes.valid, false);
  assert.ok(urlRes.errors.some((e) => /must use https/i.test(e)));

  // Invalid Fontshare redistributable flag
  const badFontshare = structuredClone(registry);
  const fsEntry = badFontshare.sources.find((s) => s.id === "fontshare");
  fsEntry.license.redistributable = true;
  const fsRes = validateSourceRegistry(badFontshare);
  assert.equal(fsRes.valid, false);
  assert.ok(fsRes.errors.some((e) => /Fontshare/i.test(e)));
});
