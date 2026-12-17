import test from "node:test";
import assert from "node:assert/strict";
import { loadSchema, validateSchema } from "../../skills/formforge/scripts/lib/core/schema.mjs";

function buildValidManifest() {
  return {
    schemaVersion: "1.0.0",
    projectId: "demo-site",
    designDirectionPath: ".formforge/design-direction.json",
    assets: [
      {
        id: "hero-bg",
        category: "background",
        role: "hero-background",
        localPath: "public/images/hero.png",
        source: {
          type: "user-owned",
          sourceId: null,
          sourceUrl: null,
        },
        license: {
          identifier: null,
          status: "VERIFIED",
          attributionRequired: false,
          attributionText: null,
          intendedUsage: "WEBSITE_ASSET",
        },
        declaredMetadata: {
          format: "png",
          width: 1600,
          height: 900,
          bytes: 240000,
        },
        usage: {
          routes: ["/"],
          sections: ["hero"],
          decorative: true,
          altText: null,
        },
        backgroundClass: "photographic-editorial",
        focalPoint: {
          x: 0.5,
          y: 0.35,
          method: "USER_DECLARED",
          confidence: "high",
        },
        cropIntentions: {
          desktop: { targetAspectRatio: 1.77 },
          mobile: { targetAspectRatio: 0.75 },
        },
        paletteCompatibility: {
          status: "ADVISORY",
          method: "visual-review",
          observations: ["Dark upper edge supports light hero typography"],
          surfacePolarity: "DARK",
          requiresVisualReview: true,
        },
        responsiveVariants: [
          {
            path: "public/images/hero-800.webp",
            width: 800,
            format: "webp",
            purpose: "responsive-width",
            verificationStatus: "PLANNED",
          },
        ],
        visualInspectionStatus: "METADATA_ONLY",
        verificationIntentions: ["verify hero contrast at 1440px and 390px"],
      },
      {
        id: "display-font",
        category: "font",
        role: "display-font",
        localPath: "public/fonts/display.woff2",
        source: {
          type: "bundled",
          sourceId: "fontsource-api",
          sourceUrl: "https://api.fontsource.org/v1/fonts",
        },
        license: {
          identifier: "SIL OFL-1.1",
          tier: "PERMISSIVE_OSS",
          status: "VERIFIED",
          attributionRequired: false,
          attributionText: null,
          intendedUsage: "BUNDLE_IN_FORMFORGE",
        },
        declaredMetadata: {
          format: "woff2",
          subset: "latin",
          weights: [400, 700],
        },
        visualInspectionStatus: "METADATA_ONLY",
      },
    ],
    budgets: {
      unitConvention: "decimal-kb-1000-bytes",
      maxImageKb: 500,
      maxHeroImageKb: 800,
      maxFontKb: 150,
      maxBundledFontsKb: 400,
      maxRouteAssetsKb: 1500,
      maxTotalAuditedAssets: 100,
      mandatoryLimits: ["maxBundledFontsKb"],
    },
  };
}

test("visual-manifest schema: loads cleanly and accepts valid manifest including fonts without width/height", () => {
  const schema = loadSchema("visual-manifest");
  assert.equal(schema.type, "object");
  const manifest = buildValidManifest();
  const res = validateSchema("visual-manifest", manifest);
  assert.equal(res.valid, true, JSON.stringify(res.errors));
});

test("visual-manifest schema: rejects invalid focalPoint coordinates outside 0..1", () => {
  const manifest = buildValidManifest();
  manifest.assets[0].focalPoint.x = 1.25;
  const res = validateSchema("visual-manifest", manifest);
  assert.equal(res.valid, false);
  assert.ok(res.errors.some((e) => e.instancePath.includes("/focalPoint/x")));

  manifest.assets[0].focalPoint.x = 0.5;
  manifest.assets[0].focalPoint.y = -0.1;
  const res2 = validateSchema("visual-manifest", manifest);
  assert.equal(res2.valid, false);
  assert.ok(res2.errors.some((e) => e.instancePath.includes("/focalPoint/y")));
});

test("visual-manifest schema: rejects invalid category, invalid schemaVersion, and maxBundledFontsKb > 400", () => {
  const badCat = buildValidManifest();
  badCat.assets[0].category = "3d-model";
  const catRes = validateSchema("visual-manifest", badCat);
  assert.equal(catRes.valid, false);
  assert.ok(catRes.errors.some((e) => e.instancePath.includes("/category")));

  const badVer = buildValidManifest();
  badVer.schemaVersion = "2.0.0";
  assert.equal(validateSchema("visual-manifest", badVer).valid, false);

  const badFontCap = buildValidManifest();
  badFontCap.budgets.maxBundledFontsKb = 450;
  const capRes = validateSchema("visual-manifest", badFontCap);
  assert.equal(capRes.valid, false);
  assert.ok(capRes.errors.some((e) => e.instancePath.includes("/budgets/maxBundledFontsKb")));
});
