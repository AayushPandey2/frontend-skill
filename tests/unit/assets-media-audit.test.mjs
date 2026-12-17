import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { validateEnvelope } from "../../skills/formforge/scripts/lib/core/schema.mjs";
import { runAssetsCommand } from "../../skills/formforge/scripts/lib/assets/media-audit.mjs";

function makePng(width, height) {
  const buf = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(buf, 0);
  buf.writeUInt32BE(13, 8);
  buf.write("IHDR", 12, "ascii");
  buf.writeUInt32BE(width, 16);
  buf.writeUInt32BE(height, 20);
  buf[24] = 8;
  buf[25] = 6;
  return buf;
}

function makeWoff2(totalBytes = 128) {
  const buf = Buffer.alloc(totalBytes);
  buf.write("wOF2", 0, "ascii");
  buf.writeUInt32BE(0x00010000, 4);
  buf.writeUInt32BE(totalBytes, 8);
  buf.writeUInt16BE(10, 12);
  buf.writeUInt32BE(4096, 16);
  return buf;
}

test("media-audit CLI: exit 0 on valid manifest with valid PNG, bundled WOFF2 font, responsive variants, zero remote fetches, zero mutations", async () => {
  const projectDir = fs.mkdtempSync(path.join(os.tmpdir(), "ff-audit-pass-"));
  try {
    fs.mkdirSync(path.join(projectDir, "public/images"), { recursive: true });
    fs.mkdirSync(path.join(projectDir, "public/fonts"), { recursive: true });

    const heroPath = path.join(projectDir, "public/images/hero.png");
    const hero640Path = path.join(projectDir, "public/images/hero-640.png");
    const fontPath = path.join(projectDir, "public/fonts/body.woff2");

    fs.writeFileSync(heroPath, makePng(1280, 720));
    fs.writeFileSync(hero640Path, makePng(640, 360));
    fs.writeFileSync(fontPath, makeWoff2(256));

    const manifest = {
      schemaVersion: "1.0.0",
      projectId: "audit-pass-demo",
      assets: [
        {
          id: "hero-photo",
          category: "background",
          role: "hero-background",
          localPath: "public/images/hero.png",
          source: { type: "user-owned", sourceId: null, sourceUrl: null },
          license: { identifier: null, status: "VERIFIED", attributionRequired: false, attributionText: null },
          declaredMetadata: { format: "png", width: 1280, height: 720 },
          usage: { routes: ["/"], sections: ["hero"], decorative: true, altText: null },
          responsiveVariants: [
            {
              path: "public/images/hero-640.png",
              width: 640,
              height: 360,
              format: "png",
              purpose: "responsive-width",
              verificationStatus: "GENERATED",
            },
            {
              path: "public/images/hero-1920.webp",
              width: 1920,
              format: "webp",
              purpose: "responsive-width",
              verificationStatus: "PLANNED",
            },
          ],
          visualInspectionStatus: "METADATA_ONLY",
        },
        {
          id: "body-font",
          category: "font",
          role: "body-font",
          localPath: "public/fonts/body.woff2",
          source: { type: "bundled", sourceId: "fontsource-api", sourceUrl: "https://api.fontsource.org/v1/fonts" },
          license: { identifier: "SIL OFL-1.1", status: "VERIFIED", attributionRequired: false, attributionText: null, intendedUsage: "BUNDLE_IN_FORMFORGE" },
          declaredMetadata: { format: "woff2", subset: "latin" },
          visualInspectionStatus: "METADATA_ONLY",
        },
      ],
      budgets: {
        unitConvention: "decimal-kb-1000-bytes",
        maxHeroImageKb: 500,
        maxBundledFontsKb: 400,
        mandatoryLimits: ["maxBundledFontsKb"],
      },
    };

    const manifestPath = path.join(projectDir, "visual-manifest.json");
    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));

    const heroBefore = fs.readFileSync(heroPath);
    const res = await runAssetsCommand(["audit", "--manifest", manifestPath, "--project", projectDir, "--json"]);

    assert.equal(res.exitCode, 0);
    assert.equal(res.envelope.ok, true);
    assert.equal(validateEnvelope(res.envelope).valid, true);
    assert.equal(res.data.summary.mandatoryFailureCount, 0);
    assert.equal(res.data.coverage.remoteFetchesPerformed, 0);
    assert.equal(res.data.coverage.sourceFilesMutated, 0);
    assert.equal(res.data.fontBundle.ok, true);
    assert.deepEqual(fs.readFileSync(heroPath), heroBefore);
  } finally {
    fs.rmSync(projectDir, { recursive: true, force: true });
  }
});

test("media-audit CLI: exit 1 on mandatory check failures (extension mismatch, blocked license, missing GENERATED variant, mandatory budget)", async () => {
  const projectDir = fs.mkdtempSync(path.join(os.tmpdir(), "ff-audit-fail-"));
  try {
    fs.mkdirSync(path.join(projectDir, "assets"), { recursive: true });
    // PNG bytes written with .jpg extension -> EXTENSION_MISMATCH
    fs.writeFileSync(path.join(projectDir, "assets/mismatched.jpg"), makePng(400, 300));

    const manifest = {
      schemaVersion: "1.0.0",
      projectId: "audit-fail-demo",
      assets: [
        {
          id: "bad-asset",
          category: "image",
          role: "feature-illustration",
          localPath: "assets/mismatched.jpg",
          source: { type: "external", sourceId: "undraw", sourceUrl: "https://undraw.co/illustrations" },
          license: { identifier: null, status: "UNVERIFIED", attributionRequired: false, attributionText: null },
          declaredMetadata: { format: "jpeg", width: 800, height: 600 },
          responsiveVariants: [
            {
              path: "assets/missing-400.webp",
              width: 400,
              format: "webp",
              purpose: "responsive-width",
              verificationStatus: "GENERATED",
            },
          ],
        },
      ],
    };

    const manifestPath = path.join(projectDir, "visual-manifest.json");
    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));

    const res = await runAssetsCommand(["audit", "--manifest", manifestPath, "--project", projectDir, "--json"]);
    assert.equal(res.exitCode, 1);
    assert.equal(res.envelope.ok, false);
    assert.equal(validateEnvelope(res.envelope).valid, true);
    const codes = res.data.summary.mandatoryFailureCodes;
    assert.ok(codes.includes("EXTENSION_MISMATCH"));
    assert.ok(codes.includes("DECLARED_WIDTH_MISMATCH"));
    assert.ok(codes.includes("VARIANT_FILE_MISSING"));
    assert.ok(codes.some((c) => c.includes("UNDRAW")));
  } finally {
    fs.rmSync(projectDir, { recursive: true, force: true });
  }
});

test("media-audit CLI: exit 2 on bad args and invalid manifest schema", async () => {
  const missingFlag = await runAssetsCommand(["audit"]);
  assert.equal(missingFlag.exitCode, 2);
  assert.equal(validateEnvelope(missingFlag.envelope).valid, true);

  const badSub = await runAssetsCommand(["unknown-sub"]);
  assert.equal(badSub.exitCode, 2);

  const projectDir = fs.mkdtempSync(path.join(os.tmpdir(), "ff-audit-badschema-"));
  try {
    const manifestPath = path.join(projectDir, "bad.json");
    fs.writeFileSync(manifestPath, JSON.stringify({ schemaVersion: "9.9.9", projectId: "bad", assets: [] }));
    const res = await runAssetsCommand(["audit", "--manifest", manifestPath, "--project", projectDir]);
    assert.equal(res.exitCode, 2);
    assert.equal(res.envelope.data.error.code, "INVALID_MANIFEST_SCHEMA");
  } finally {
    fs.rmSync(projectDir, { recursive: true, force: true });
  }
});

test("media-audit CLI: exit 3 on symlink escape outside project boundary", async () => {
  const projectDir = fs.mkdtempSync(path.join(os.tmpdir(), "ff-audit-bound-"));
  const outsideDir = fs.mkdtempSync(path.join(os.tmpdir(), "ff-audit-outside-"));
  try {
    const outsideImg = path.join(outsideDir, "secret.png");
    fs.writeFileSync(outsideImg, makePng(100, 100));
    fs.symlinkSync(outsideImg, path.join(projectDir, "linked.png"));

    const manifest = {
      schemaVersion: "1.0.0",
      projectId: "escape-test",
      assets: [
        {
          id: "escaped",
          category: "image",
          role: "logo",
          localPath: "linked.png",
          source: { type: "user-owned" },
          license: { identifier: null, status: "VERIFIED", attributionRequired: false, attributionText: null },
        },
      ],
    };
    const manifestPath = path.join(projectDir, "manifest.json");
    fs.writeFileSync(manifestPath, JSON.stringify(manifest));

    const res = await runAssetsCommand(["audit", "--manifest", manifestPath, "--project", projectDir]);
    assert.equal(res.exitCode, 3);
    assert.equal(res.envelope.data.error.code, "PATH_OUTSIDE_PROJECT");
    assert.equal(validateEnvelope(res.envelope).valid, true);
  } finally {
    fs.rmSync(projectDir, { recursive: true, force: true });
    fs.rmSync(outsideDir, { recursive: true, force: true });
  }
});

test("media-audit CLI: --help returns exit 0 with valid envelope", async () => {
  const helpTop = await runAssetsCommand(["--help"]);
  assert.equal(helpTop.exitCode, 0);
  assert.equal(validateEnvelope(helpTop.envelope).valid, true);

  const helpAudit = await runAssetsCommand(["audit", "--help"]);
  assert.equal(helpAudit.exitCode, 0);
  assert.equal(validateEnvelope(helpAudit.envelope).valid, true);
});
