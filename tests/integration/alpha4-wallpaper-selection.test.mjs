import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { hexToOklch } from "../../skills/formforge/scripts/lib/tokens/oklch.mjs";
import { loadSourceRegistry, validateSourceRegistry } from "../../skills/formforge/scripts/lib/discover/live-fetch.mjs";

const TEST_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(TEST_DIR, "../..");
const EVIDENCE_WALLPAPERS = path.join(REPO_ROOT, ".alpha4-evidence/wallpapers");
const VISUAL_SYSTEM_PATH = path.join(REPO_ROOT, "skills/formforge/references/craft/visual-system.md");

const EXPECTED_10_DOMAINS = [
  "photography-portfolio",
  "luxury-ecommerce",
  "premium-saas",
  "financial-dashboard",
  "architecture-studio",
  "developer-documentation",
  "editorial-magazine",
  "hospitality-website",
  "educational-platform",
  "interactive-storytelling",
];

const VALID_BACKGROUND_CLASSES = new Set([
  "photographic-editorial",
  "procedural-textured",
  "light-field-atmospheric",
  "architectural-solid",
]);

const VALID_FOCAL_METHODS = new Set([
  "USER_DECLARED",
  "SOURCE_METADATA",
  "AGENT_OBSERVED",
  "OPTIONAL_PROVIDER_ESTIMATED",
  "UNKNOWN",
]);

const CLICHE_THEME_LABELS = /\b(dark-modern|premium-purple|cyber-neon|clean-minimal)\b/i;

test("covers all 10 wallpaper/theme-synthesis domains including explicit no-wallpaper architectural-solid decisions", (t) => {
  const bgPath = path.join(EVIDENCE_WALLPAPERS, "background-classification.json");
  if (!fs.existsSync(bgPath)) {
    t.diagnostic(".alpha4-evidence/wallpapers/background-classification.json absent on clean checkout; verifying visual-manifest schema backgroundClass enum.");
    const vmSchema = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "skills/formforge/assets/schemas/visual-manifest.schema.json"), "utf8"));
    const enumVals = vmSchema.properties.assets.items.properties.backgroundClass.enum;
    for (const cls of VALID_BACKGROUND_CLASSES) {
      assert.equal(enumVals.includes(cls), true, `Missing backgroundClass in schema: ${cls}`);
    }
    return;
  }
  const data = JSON.parse(fs.readFileSync(bgPath, "utf8"));

  assert.equal(data.domains.length, 10, "Must cover exactly all 10 canonical domains");
  const seenDomains = new Set(data.domains.map((d) => d.domain));
  for (const domain of EXPECTED_10_DOMAINS) {
    assert.equal(seenDomains.has(domain), true, `Missing required domain: ${domain}`);
  }

  const seenClasses = new Set();
  for (const entry of data.domains) {
    assert.equal(VALID_BACKGROUND_CLASSES.has(entry.backgroundClass), true, `Invalid backgroundClass on ${entry.domain}`);
    seenClasses.add(entry.backgroundClass);

    // No cliché labels and no deterministic numeric beauty score
    const serialized = JSON.stringify(entry);
    assert.doesNotMatch(serialized, CLICHE_THEME_LABELS, `Cliché theme label found in ${entry.domain}`);
    assert.equal("beautyScore" in entry, false, `${entry.domain} must not emit a deterministic beautyScore`);
  }

  // All 4 primary background classes must be represented
  for (const cls of VALID_BACKGROUND_CLASSES) {
    assert.equal(seenClasses.has(cls), true, `Missing background class across 10 domains: ${cls}`);
  }

  // Explicit no-wallpaper architectural-solid cases
  const finDash = data.domains.find((d) => d.domain === "financial-dashboard");
  const devDocs = data.domains.find((d) => d.domain === "developer-documentation");
  assert.equal(finDash.backgroundClass, "architectural-solid");
  assert.equal(finDash.useWallpaper, false);
  assert.equal(devDocs.backgroundClass, "architectural-solid");
  assert.equal(devDocs.useWallpaper, false);
});

test("reuses alpha.3 OKLCH math for advisory palette compatibility across all 10 domains", (t) => {
  const bgPath = path.join(EVIDENCE_WALLPAPERS, "background-classification.json");
  if (!fs.existsSync(bgPath)) {
    t.diagnostic(".alpha4-evidence/wallpapers/background-classification.json absent on clean checkout; verifying OKLCH surface polarity math directly.");
    const dark = hexToOklch("#0b1018");
    const light = hexToOklch("#f8fafc");
    assert.ok(dark.L < 0.4);
    assert.ok(light.L >= 0.4);
    assert.ok(Math.abs(light.L - dark.L) >= 0.7);
    return;
  }
  const data = JSON.parse(fs.readFileSync(bgPath, "utf8"));

  for (const entry of data.domains) {
    const { surface, foreground } = entry.paletteSamples;
    const sOklch = hexToOklch(surface);
    const fOklch = hexToOklch(foreground);
    const computedDeltaL = Math.abs(fOklch.L - sOklch.L);
    const expectedPolarity = sOklch.L < 0.4 ? "DARK" : "LIGHT";

    const compat = entry.paletteCompatibility;
    assert.equal(compat.status, "ADVISORY", `${entry.domain}: paletteCompatibility must be ADVISORY`);
    assert.equal(compat.requiresVisualReview, true, `${entry.domain}: requiresVisualReview must be true`);
    assert.equal(compat.surfacePolarity, expectedPolarity, `${entry.domain}: surfacePolarity mismatch`);
    assert.ok(
      Math.abs(compat.deltaL - computedDeltaL) < 0.001,
      `${entry.domain}: deltaL (${compat.deltaL}) must match OKLCH math (${computedDeltaL.toFixed(4)})`,
    );
    assert.ok(computedDeltaL >= 0.7, `${entry.domain}: expected strong surface/foreground lightness separation`);
  }
});

test("focal-point normalized coordinates and responsive crop plans cover all 5 provenance methods and avoid blind CSS crops", (t) => {
  const cropPath = path.join(EVIDENCE_WALLPAPERS, "crop-planning-results.json");
  if (!fs.existsSync(cropPath)) {
    t.diagnostic(".alpha4-evidence/wallpapers/crop-planning-results.json absent on clean checkout; verifying visual-manifest focalPoint methods.");
    const vmSchema = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "skills/formforge/assets/schemas/visual-manifest.schema.json"), "utf8"));
    const methods = vmSchema.properties.assets.items.properties.focalPoint.properties.method.enum;
    for (const method of VALID_FOCAL_METHODS) {
      assert.equal(methods.includes(method), true, `Missing focalPoint method in schema: ${method}`);
    }
    return;
  }
  const data = JSON.parse(fs.readFileSync(cropPath, "utf8"));

  assert.ok(Array.isArray(data.cropPlans) && data.cropPlans.length >= 5);
  const seenMethods = new Set();

  for (const plan of data.cropPlans) {
    const fp = plan.focalPoint;
    assert.ok(fp.x >= 0 && fp.x <= 1, `${plan.assetId}: focalPoint.x out of [0,1]`);
    assert.ok(fp.y >= 0 && fp.y <= 1, `${plan.assetId}: focalPoint.y out of [0,1]`);
    assert.equal(VALID_FOCAL_METHODS.has(fp.method), true, `${plan.assetId}: invalid focalPoint.method ${fp.method}`);
    seenMethods.add(fp.method);

    assert.ok(plan.cropIntentions.desktop, `${plan.assetId}: missing desktop cropIntention`);
    assert.ok(plan.cropIntentions.tablet, `${plan.assetId}: missing tablet cropIntention`);
    assert.ok(plan.cropIntentions.mobile, `${plan.assetId}: missing mobile cropIntention`);

    if (plan.blindCssPositionSafe === false) {
      const mobileStrategy = plan.cropIntentions.mobile.strategy;
      assert.ok(
        mobileStrategy === "art-directed-picture-source" || mobileStrategy === "object-contain-or-visual-review",
        `${plan.assetId}: unsafe blind CSS crop must specify art-directed or visual-review fallback`,
      );
    }
  }

  for (const method of VALID_FOCAL_METHODS) {
    assert.equal(seenMethods.has(method), true, `Missing focal-point provenance method: ${method}`);
  }
});

test("source-registry.json contains all alpha.4 wallpaper, component, and restricted sources and validates cleanly", () => {
  const registry = loadSourceRegistry();
  const validation = validateSourceRegistry(registry);
  assert.equal(validation.valid, true, `source-registry errors: ${validation.errors.join("; ")}`);

  const byId = new Map(registry.sources.map((s) => [s.id, s]));
  const requiredAlpha4Ids = [
    "wikimedia-commons",
    "nasa-images",
    "reka-ui",
    "headless-ui",
    "react-bits",
    "magic-ui",
    "aceternity-ui",
    "21st-dev",
    "uiverse",
    "undraw",
    "hover-dev",
  ];
  for (const id of requiredAlpha4Ids) {
    assert.equal(byId.has(id), true, `Missing alpha.4 source-registry entry: ${id}`);
  }

  // Explicit policy-restricted entries
  assert.equal(byId.get("undraw").capabilityStatus, "RESTRICTED");
  assert.equal(byId.get("undraw").cachePolicy, "never-cache");
  assert.equal(byId.get("undraw").license.redistributable, false);

  assert.equal(byId.get("hover-dev").capabilityStatus, "RESTRICTED");
  assert.equal(byId.get("hover-dev").cachePolicy, "never-cache");
  assert.equal(byId.get("hover-dev").license.redistributable, false);

  // Verify candidate comparisons honor provenance and reject blocked/unverified sources
  const compPath = path.join(EVIDENCE_WALLPAPERS, "candidate-comparisons.json");
  if (!fs.existsSync(compPath)) return;
  const comparisons = JSON.parse(fs.readFileSync(compPath, "utf8"));
  assert.ok(comparisons.comparisons.length >= 4);
  for (const scenario of comparisons.comparisons) {
    const selected = scenario.candidates.find((c) => c.id === scenario.recommendedCandidateId);
    assert.ok(selected, `${scenario.scenarioId}: recommended candidate missing`);
    assert.equal(selected.suitability, "SELECTED");
    assert.equal(selected.license.status, "VERIFIED");

    for (const c of scenario.candidates) {
      if (c.sourceId) {
        assert.equal(byId.has(c.sourceId), true, `Unknown sourceId in candidate comparison: ${c.sourceId}`);
        if (byId.get(c.sourceId).capabilityStatus === "RESTRICTED") {
          assert.notEqual(c.suitability, "SELECTED", `Restricted source ${c.sourceId} must never be selected`);
        }
      }
      if (c.license.status === "UNVERIFIED" || c.license.status === "BLOCKED") {
        assert.notEqual(c.suitability, "SELECTED", `Unverified/blocked candidate ${c.id} must never be selected`);
      }
    }
  }
});

test("craft/visual-system.md stays within L2 progressive-disclosure token budget and documents alpha.4 visual contracts", () => {
  const md = fs.readFileSync(VISUAL_SYSTEM_PATH, "utf8");
  const estimatedTokens = Math.ceil(md.length / 4);
  assert.ok(estimatedTokens <= 2500, `visual-system.md estimated tokens (${estimatedTokens}) exceed L2 budget of 2500`);

  for (const phrase of [
    "photographic-editorial",
    "procedural-textured",
    "light-field-atmospheric",
    "architectural-solid",
    "USER_DECLARED",
    "OPTIONAL_PROVIDER_ESTIMATED",
    "requiresVisualReview: true",
    "ZERO Fontshare",
    "next/image",
    "astro:assets",
    "beauty score",
  ]) {
    assert.ok(md.includes(phrase), `visual-system.md missing required topic: ${phrase}`);
  }
});
