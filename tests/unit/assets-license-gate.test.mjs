import test from "node:test";
import assert from "node:assert/strict";
import {
  evaluateAssetLicense,
  validateFontBundlePolicy,
} from "../../skills/formforge/scripts/lib/assets/license-gate.mjs";

test("license-gate: 1. PERMISSIVE_OSS (MIT) allows CODE_REUSE, REDISTRIBUTE, and BUNDLE_IN_FORMFORGE", () => {
  const asset = {
    id: "ui-icon-set",
    category: "icon",
    source: { type: "external", sourceId: "iconify-collections", sourceUrl: "https://api.iconify.design/collections" },
    license: { identifier: "MIT", status: "VERIFIED", attributionRequired: false, attributionText: null },
  };
  for (const usage of ["INSPIRATION", "CODE_REUSE", "CODE_MODIFY", "REDISTRIBUTE", "WEBSITE_ASSET", "BUNDLE_IN_FORMFORGE"]) {
    const res = evaluateAssetLicense(asset, { intendedUsage: usage });
    assert.equal(res.allowed, true, `Expected MIT to allow ${usage}`);
    assert.equal(res.tier, "PERMISSIVE_OSS");
  }
});

test("license-gate: 2. SIL OFL-1.1 / Apache-2.0 bundled font passes BUNDLE_IN_FORMFORGE", () => {
  const font = {
    id: "inter-latin",
    category: "font",
    source: { type: "bundled", sourceId: "fontsource-api", sourceUrl: "https://api.fontsource.org/v1/fonts" },
    license: { identifier: "SIL OFL-1.1", status: "VERIFIED", attributionRequired: false, attributionText: null },
  };
  const res = evaluateAssetLicense(font, { intendedUsage: "BUNDLE_IN_FORMFORGE" });
  assert.equal(res.allowed, true);
  assert.equal(res.tier, "PERMISSIVE_OSS");
});

test("license-gate: 3. CONDITIONAL_FREE (Unsplash) allows WEBSITE_ASSET conditionally, blocks REDISTRIBUTE and BUNDLE_IN_FORMFORGE", () => {
  const photo = {
    id: "hero-editorial",
    category: "image",
    source: { type: "external", sourceId: "unsplash-api", sourceUrl: "https://unsplash.com/photos/abc" },
    license: { identifier: "UNSPLASH-LICENSE", status: "CONDITIONAL", attributionRequired: false, attributionText: null },
  };
  const webRes = evaluateAssetLicense(photo, { intendedUsage: "WEBSITE_ASSET" });
  assert.equal(webRes.allowed, true);
  assert.equal(webRes.decision, "ALLOW_CONDITIONAL");
  assert.equal(webRes.tier, "CONDITIONAL_FREE");

  const bundleRes = evaluateAssetLicense(photo, { intendedUsage: "BUNDLE_IN_FORMFORGE" });
  assert.equal(bundleRes.allowed, false);

  const redistRes = evaluateAssetLicense(photo, { intendedUsage: "REDISTRIBUTE" });
  assert.equal(redistRes.allowed, false);
});

test("license-gate: 4. Fontshare is CONDITIONAL_FREE — allows WEBSITE_ASSET/INSPIRATION, blocks BUNDLE_IN_FORMFORGE and FONT_REDISTRIBUTION", () => {
  const fontshareFont = {
    id: "satoshi-display",
    category: "font",
    source: { type: "external", sourceId: "fontshare", sourceUrl: "https://www.fontshare.com/fonts/satoshi" },
    license: { identifier: "ITF-FREE-FONT-LICENSE", status: "CONDITIONAL", attributionRequired: false, attributionText: null },
  };
  const webRes = evaluateAssetLicense(fontshareFont, { intendedUsage: "WEBSITE_ASSET" });
  assert.equal(webRes.allowed, true);
  assert.equal(webRes.tier, "CONDITIONAL_FREE");

  const bundleRes = evaluateAssetLicense(fontshareFont, { intendedUsage: "BUNDLE_IN_FORMFORGE" });
  assert.equal(bundleRes.allowed, false);
  assert.equal(bundleRes.tier, "CONDITIONAL_FREE");

  const redistRes = evaluateAssetLicense(fontshareFont, { intendedUsage: "FONT_REDISTRIBUTION" });
  assert.equal(redistRes.allowed, false);
});

test("license-gate: 5. Explicit Formforge policy block on undraw.co for redistribution/bundling/website asset", () => {
  const undrawAsset = {
    id: "empty-state-svg",
    category: "illustration",
    source: { type: "external", sourceId: "undraw", sourceUrl: "https://undraw.co/illustrations" },
    license: { identifier: "MIT", status: "VERIFIED", attributionRequired: false, attributionText: null },
  };
  for (const usage of ["REDISTRIBUTE", "BUNDLE_IN_FORMFORGE", "WEBSITE_ASSET"]) {
    const res = evaluateAssetLicense(undrawAsset, { intendedUsage: usage });
    assert.equal(res.allowed, false, `Expected undraw.co to block ${usage}`);
    assert.equal(res.tier, "BLOCKED");
  }
  const inspRes = evaluateAssetLicense(undrawAsset, { intendedUsage: "INSPIRATION" });
  assert.equal(inspRes.allowed, true);
});

test("license-gate: 6. Explicit Formforge policy block on hover.dev for code reuse/modify", () => {
  const hoverComponent = {
    id: "hover-card",
    category: "other",
    source: { type: "external", sourceId: "hover-dev", sourceUrl: "https://www.hover.dev/components/cards" },
    license: { identifier: "HOVER-DEV-PROPRIETARY", status: "BLOCKED", attributionRequired: true, attributionText: null },
  };
  for (const usage of ["CODE_REUSE", "CODE_MODIFY", "REDISTRIBUTE", "BUNDLE_IN_FORMFORGE"]) {
    const res = evaluateAssetLicense(hoverComponent, { intendedUsage: usage });
    assert.equal(res.allowed, false, `Expected hover.dev to block ${usage}`);
    assert.equal(res.tier, "BLOCKED");
  }
  const inspRes = evaluateAssetLicense(hoverComponent, { intendedUsage: "INSPIRATION" });
  assert.equal(inspRes.allowed, true);
});

test("license-gate: 7. ATTRIBUTION_REQUIRED (CC-BY-4.0) enforces non-empty attributionText", () => {
  const missingAttr = {
    id: "wiki-photo",
    category: "image",
    source: { type: "external", sourceId: null, sourceUrl: "https://commons.wikimedia.org/wiki/File:Example.jpg" },
    license: { identifier: "CC-BY-4.0", status: "VERIFIED", attributionRequired: true, attributionText: null },
  };
  const blocked = evaluateAssetLicense(missingAttr, { intendedUsage: "WEBSITE_ASSET" });
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.code, "ATTRIBUTION_TEXT_MISSING");

  const withAttr = {
    ...missingAttr,
    license: { ...missingAttr.license, attributionText: "Photo by Jane Doe via Wikimedia Commons (CC-BY-4.0)" },
  };
  const allowed = evaluateAssetLicense(withAttr, { intendedUsage: "WEBSITE_ASSET" });
  assert.equal(allowed.allowed, true);
  assert.equal(allowed.attributionSatisfied, true);
});

test("license-gate: 8. LICENSE_UNVERIFIED is rejected for mandatory activities, allowed conditionally only for INSPIRATION", () => {
  const unknownAsset = {
    id: "mystery-banner",
    category: "image",
    source: { type: "external", sourceId: null, sourceUrl: "https://example.org/banner.png" },
    license: { identifier: null, status: "UNVERIFIED", attributionRequired: false, attributionText: null },
  };
  for (const usage of ["CODE_REUSE", "CODE_MODIFY", "REDISTRIBUTE", "WEBSITE_ASSET", "FONT_REDISTRIBUTION", "BUNDLE_IN_FORMFORGE"]) {
    const res = evaluateAssetLicense(unknownAsset, { intendedUsage: usage });
    assert.equal(res.allowed, false, `Expected LICENSE_UNVERIFIED to block ${usage}`);
    assert.equal(res.code, "LICENSE_UNVERIFIED_BLOCKED");
    assert.equal(res.licenseIdentifier, null); // Never invents an SPDX identifier
  }
  const insp = evaluateAssetLicense(unknownAsset, { intendedUsage: "INSPIRATION" });
  assert.equal(insp.allowed, true);
});

test("license-gate: 9. Proprietary / ALL-RIGHTS-RESERVED is BLOCKED for reuse/redistribution", () => {
  const prop = {
    id: "dribbble-shot",
    category: "image",
    source: { type: "external", sourceId: "dribbble-restricted", sourceUrl: "https://dribbble.com/shots/1" },
    license: { identifier: "ALL-RIGHTS-RESERVED", status: "BLOCKED", attributionRequired: true, attributionText: null },
  };
  assert.equal(evaluateAssetLicense(prop, { intendedUsage: "WEBSITE_ASSET" }).allowed, false);
  assert.equal(evaluateAssetLicense(prop, { intendedUsage: "CODE_REUSE" }).allowed, false);
});

test("license-gate: 10. user-owned assets allowed for WEBSITE_ASSET without inventing SPDX, blocked for BUNDLE_IN_FORMFORGE unless verified permissive", () => {
  const userPhoto = {
    id: "founder-portrait",
    category: "image",
    source: { type: "user-owned", sourceId: null, sourceUrl: null },
    license: { identifier: null, status: "VERIFIED", attributionRequired: false, attributionText: null },
  };
  const web = evaluateAssetLicense(userPhoto, { intendedUsage: "WEBSITE_ASSET" });
  assert.equal(web.allowed, true);
  assert.equal(web.licenseIdentifier, null);

  const bundle = evaluateAssetLicense(userPhoto, { intendedUsage: "BUNDLE_IN_FORMFORGE" });
  assert.equal(bundle.allowed, false);
});

test("license-gate: 11. agent-created and generated assets evaluated accurately", () => {
  const agentSvg = {
    id: "mesh-bg",
    category: "background",
    source: { type: "agent-created", sourceId: null, sourceUrl: null },
    license: { identifier: "MIT", status: "VERIFIED", attributionRequired: false, attributionText: null },
  };
  assert.equal(evaluateAssetLicense(agentSvg, { intendedUsage: "WEBSITE_ASSET" }).allowed, true);

  const genUnverified = {
    id: "ai-art",
    category: "image",
    source: { type: "generated", sourceId: null, sourceUrl: null, provider: "model-x" },
    license: { identifier: null, status: "UNVERIFIED", attributionRequired: false, attributionText: null },
  };
  assert.equal(evaluateAssetLicense(genUnverified, { intendedUsage: "WEBSITE_ASSET" }).allowed, true);
  assert.equal(evaluateAssetLicense(genUnverified, { intendedUsage: "REDISTRIBUTE" }).allowed, false);
});

test("license-gate: 12. validateFontBundlePolicy enforces 400 KB decimal cap, WOFF2 format, allowed licenses, and zero Fontshare", () => {
  const validPass = validateFontBundlePolicy([
    { id: "inter.woff2", bytes: 180000, format: "woff2", license: "SIL OFL-1.1", redistributable: true },
    { id: "jetbrains.woff2", bytes: 195000, format: "woff2", license: "Apache-2.0", redistributable: true },
  ]);
  assert.equal(validPass.ok, true);
  assert.equal(validPass.totalBytes, 375000);
  assert.equal(validPass.totalKb, 375);
  assert.equal(validPass.unitConvention, "decimal-kb-1000-bytes");

  const overBudget = validateFontBundlePolicy([
    { id: "a.woff2", bytes: 250000, format: "woff2", license: "OFL-1.1", redistributable: true },
    { id: "b.woff2", bytes: 150001, format: "woff2", license: "Apache-2.0", redistributable: true },
  ]);
  assert.equal(overBudget.ok, false);
  assert.ok(overBudget.violations.some((v) => v.code === "FONT_BUNDLE_BUDGET_EXCEEDED"));

  const fontshareBad = validateFontBundlePolicy([
    { id: "satoshi.woff2", bytes: 50000, format: "woff2", license: "ITF-FREE-FONT-LICENSE", sourceId: "fontshare", redistributable: false },
  ]);
  assert.equal(fontshareBad.ok, false);
  assert.ok(fontshareBad.violations.some((v) => v.code === "FONT_DISALLOWED_SOURCE_FONTSHARE"));
  assert.ok(fontshareBad.violations.some((v) => v.code === "FONT_DISALLOWED_LICENSE"));
  assert.ok(fontshareBad.violations.some((v) => v.code === "FONT_NOT_REDISTRIBUTABLE"));

  const wrongFormat = validateFontBundlePolicy([
    { id: "bad.ttf", bytes: 40000, format: "ttf", license: "OFL-1.1", redistributable: true },
  ]);
  assert.equal(wrongFormat.ok, false);
  assert.ok(wrongFormat.violations.some((v) => v.code === "FONT_DISALLOWED_FORMAT"));
});
