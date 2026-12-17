import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { auditVisualManifest } from "../../skills/formforge/scripts/lib/assets/media-audit.mjs";

function makePngBuffer(width, height, extraPadBytes = 0) {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdrLen = Buffer.alloc(4);
  ihdrLen.writeUInt32BE(13, 0);
  const ihdrType = Buffer.from("IHDR", "ascii");
  const ihdrData = Buffer.alloc(13);
  ihdrData.writeUInt32BE(width, 0);
  ihdrData.writeUInt32BE(height, 4);
  ihdrData[8] = 8;
  ihdrData[9] = 6;
  const ihdrCrc = Buffer.alloc(4);
  const iend = Buffer.from([0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82]);
  if (extraPadBytes <= 0) {
    return Buffer.concat([sig, ihdrLen, ihdrType, ihdrData, ihdrCrc, iend]);
  }
  const padLen = Buffer.alloc(4);
  padLen.writeUInt32BE(extraPadBytes, 0);
  const padType = Buffer.from("tEXt", "ascii");
  const padData = Buffer.alloc(extraPadBytes, 0x42);
  const padCrc = Buffer.alloc(4);
  return Buffer.concat([sig, ihdrLen, ihdrType, ihdrData, ihdrCrc, padLen, padType, padData, padCrc, iend]);
}

function baseAsset(overrides = {}) {
  return {
    id: "hero-main",
    category: "image",
    role: "hero-background",
    localPath: "public/hero-1600.png",
    source: { type: "user-owned", sourceId: "studio", sourceUrl: null },
    license: {
      identifier: "MIT",
      tier: "PERMISSIVE_OSS",
      status: "VERIFIED",
      attributionRequired: false,
      attributionText: null,
      intendedUsage: "WEBSITE_ASSET",
    },
    declaredMetadata: { format: "png", width: 1600, height: 900 },
    usage: { routes: ["/"], sections: ["hero"], decorative: false, altText: "Hero scene" },
    visualInspectionStatus: "METADATA_ONLY",
    verificationIntentions: ["Check hero rendering"],
    ...overrides,
  };
}

describe("Formforge v6.0.0-alpha.4 responsive media scenarios (Section 77)", () => {
  it("1. passes valid responsive variants matching declared widths, heights, and formats", async (t) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ff-resp-valid-"));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    fs.mkdirSync(path.join(dir, "public"), { recursive: true });
    fs.writeFileSync(path.join(dir, "public/hero-1600.png"), makePngBuffer(1600, 900, 1024));
    fs.writeFileSync(path.join(dir, "public/hero-960.png"), makePngBuffer(960, 540, 512));
    fs.writeFileSync(path.join(dir, "public/hero-480.png"), makePngBuffer(480, 270, 256));

    const report = await auditVisualManifest(
      {
        schemaVersion: "1.0.0",
        projectId: "resp-valid",
        assets: [
          baseAsset({
            responsiveVariants: [
              { path: "public/hero-960.png", width: 960, height: 540, format: "png", purpose: "responsive-width", verificationStatus: "GENERATED" },
              { path: "public/hero-480.png", width: 480, height: 270, format: "png", purpose: "responsive-width", verificationStatus: "VERIFIED" },
            ],
          }),
        ],
      },
      { projectDir: dir },
    );

    assert.equal(report.summary.ok, true);
    assert.equal(report.responsiveVariantChecks.length, 2);
    assert.ok(report.responsiveVariantChecks.every((v) => v.status === "PASS"));
  });

  it("2. fails when a GENERATED/VERIFIED responsive variant file is missing on disk", async (t) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ff-resp-missing-"));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    fs.mkdirSync(path.join(dir, "public"), { recursive: true });
    fs.writeFileSync(path.join(dir, "public/hero-1600.png"), makePngBuffer(1600, 900));

    const report = await auditVisualManifest(
      {
        schemaVersion: "1.0.0",
        projectId: "resp-missing",
        assets: [
          baseAsset({
            responsiveVariants: [
              { path: "public/hero-480.png", width: 480, height: 270, format: "png", purpose: "responsive-width", verificationStatus: "GENERATED" },
            ],
          }),
        ],
      },
      { projectDir: dir },
    );

    assert.equal(report.summary.ok, false);
    assert.ok(report.summary.mandatoryFailureCodes.includes("VARIANT_FILE_MISSING"));
  });

  it("3. fails on wrong declared variant dimensions (width and height mismatches)", async (t) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ff-resp-dims-"));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    fs.mkdirSync(path.join(dir, "public"), { recursive: true });
    fs.writeFileSync(path.join(dir, "public/hero-1600.png"), makePngBuffer(1600, 900));
    fs.writeFileSync(path.join(dir, "public/hero-640.png"), makePngBuffer(640, 360));

    const report = await auditVisualManifest(
      {
        schemaVersion: "1.0.0",
        projectId: "resp-dims",
        assets: [
          baseAsset({
            responsiveVariants: [
              { path: "public/hero-640.png", width: 800, height: 450, format: "png", purpose: "responsive-width", verificationStatus: "GENERATED" },
            ],
          }),
        ],
      },
      { projectDir: dir },
    );

    assert.equal(report.summary.ok, false);
    assert.ok(report.summary.mandatoryFailureCodes.includes("VARIANT_WIDTH_MISMATCH"));
    assert.ok(report.summary.mandatoryFailureCodes.includes("VARIANT_HEIGHT_MISMATCH"));
  });

  it("4. flags duplicate responsive variant widths as a warning", async (t) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ff-resp-dup-"));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    fs.mkdirSync(path.join(dir, "public"), { recursive: true });
    fs.writeFileSync(path.join(dir, "public/hero-1600.png"), makePngBuffer(1600, 900));
    fs.writeFileSync(path.join(dir, "public/hero-800-a.png"), makePngBuffer(800, 450, 10));
    fs.writeFileSync(path.join(dir, "public/hero-800-b.png"), makePngBuffer(800, 450, 20));

    const report = await auditVisualManifest(
      {
        schemaVersion: "1.0.0",
        projectId: "resp-dup",
        assets: [
          baseAsset({
            responsiveVariants: [
              { path: "public/hero-800-a.png", width: 800, height: 450, format: "png", purpose: "responsive-width", verificationStatus: "GENERATED" },
              { path: "public/hero-800-b.png", width: 800, height: 450, format: "png", purpose: "responsive-width", verificationStatus: "GENERATED" },
            ],
          }),
        ],
      },
      { projectDir: dir },
    );

    assert.equal(report.summary.ok, true);
    assert.ok(report.warnings.some((w) => /Duplicate responsive variant width/i.test(w)));
  });

  it("5. distinguishes intentional art-directed crops from declared metadata errors", async (t) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ff-resp-artdir-"));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    fs.mkdirSync(path.join(dir, "public"), { recursive: true });
    // Landscape desktop source (16:9) + deliberate portrait mobile art-direction crop (3:4)
    fs.writeFileSync(path.join(dir, "public/hero-1600.png"), makePngBuffer(1600, 900));
    fs.writeFileSync(path.join(dir, "public/hero-mobile-portrait.png"), makePngBuffer(600, 800));

    const validArtDir = await auditVisualManifest(
      {
        schemaVersion: "1.0.0",
        projectId: "resp-artdir",
        assets: [
          baseAsset({
            cropIntentions: {
              desktop: { targetAspectRatio: 1.778 },
              mobile: { targetAspectRatio: 0.75 },
            },
            responsiveVariants: [
              { path: "public/hero-mobile-portrait.png", width: 600, height: 800, format: "png", purpose: "art-direction", verificationStatus: "GENERATED" },
            ],
          }),
        ],
      },
      { projectDir: dir },
    );
    assert.equal(validArtDir.summary.ok, true);
    assert.equal(validArtDir.responsiveVariantChecks[0].status, "PASS");
    // Crop intention divergence (>2x) emits advisory warning without falsely failing valid art-direction variant
    assert.ok(validArtDir.warnings.some((w) => /diverges >2x/i.test(w)));

    // Contrast with actual declared metadata error on the source asset
    const badMetadata = await auditVisualManifest(
      {
        schemaVersion: "1.0.0",
        projectId: "resp-meta-err",
        assets: [
          baseAsset({
            declaredMetadata: { format: "png", width: 2000, height: 900 },
          }),
        ],
      },
      { projectDir: dir },
    );
    assert.equal(badMetadata.summary.ok, false);
    assert.ok(badMetadata.summary.mandatoryFailureCodes.some((c) => /DIMENSION_MISMATCH|WIDTH_MISMATCH/i.test(c)));
  });

  it("6. flags oversized hero assets (advisory by default, mandatory when configured in mandatoryLimits)", async (t) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ff-resp-hero-"));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    fs.mkdirSync(path.join(dir, "public"), { recursive: true });
    // 25 KB hero file with a 10 KB maxHeroImageKb limit
    fs.writeFileSync(path.join(dir, "public/hero-1600.png"), makePngBuffer(1600, 900, 25000));

    const advisory = await auditVisualManifest(
      {
        schemaVersion: "1.0.0",
        projectId: "resp-hero-warn",
        budgets: { maxHeroImageKb: 10 },
        assets: [baseAsset()],
      },
      { projectDir: dir },
    );
    assert.equal(advisory.summary.ok, true);
    assert.ok(advisory.sizeBudgetChecks.some((c) => c.budgetKey === "maxHeroImageKb" && c.status === "WARN"));

    const mandatory = await auditVisualManifest(
      {
        schemaVersion: "1.0.0",
        projectId: "resp-hero-fail",
        budgets: { maxHeroImageKb: 10, mandatoryLimits: ["maxHeroImageKb"] },
        assets: [baseAsset()],
      },
      { projectDir: dir },
    );
    assert.equal(mandatory.summary.ok, false);
    assert.ok(mandatory.sizeBudgetChecks.some((c) => c.budgetKey === "maxHeroImageKb" && c.status === "FAIL"));
  });

  it("7. detects insufficient source resolution when declared desktop target exceeds actual source pixels", async (t) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ff-resp-lowres-"));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    fs.mkdirSync(path.join(dir, "public"), { recursive: true });
    // Tiny 320x180 source image claiming 1920x1080 hero metadata
    fs.writeFileSync(path.join(dir, "public/hero-1600.png"), makePngBuffer(320, 180));

    const report = await auditVisualManifest(
      {
        schemaVersion: "1.0.0",
        projectId: "resp-lowres",
        assets: [
          baseAsset({
            declaredMetadata: { format: "png", width: 1920, height: 1080 },
          }),
        ],
      },
      { projectDir: dir },
    );

    assert.equal(report.summary.ok, false);
    assert.ok(report.dimensionChecks.some((d) => d.status === "FAIL" && d.measuredWidth === 320 && d.declaredWidth === 1920));
  });
});
