import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { validateEnvelope } from "../../skills/formforge/scripts/lib/core/schema.mjs";

const TEST_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(TEST_DIR, "../..");
const SKILL_ROOT = path.join(REPO_ROOT, "skills/formforge");
const FF_BIN = path.join(SKILL_ROOT, "scripts/ff.mjs");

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
  const padData = Buffer.alloc(extraPadBytes, 0x61);
  const padCrc = Buffer.alloc(4);
  return Buffer.concat([sig, ihdrLen, ihdrType, ihdrData, ihdrCrc, padLen, padType, padData, padCrc, iend]);
}

function hashFile(p) {
  return createHash("sha256").update(fs.readFileSync(p)).digest("hex");
}

function runFf(args, cwd) {
  const res = spawnSync(process.execPath, [FF_BIN, ...args], { cwd, encoding: "utf8" });
  const lines = (res.stdout || "").trim().split("\n").filter(Boolean);
  assert.equal(lines.length, 1, `Expected 1 JSON envelope line for ff ${args.join(" ")}, got ${lines.length}: ${res.stdout}\n${res.stderr}`);
  const env = JSON.parse(lines[0]);
  const check = validateEnvelope(env);
  assert.equal(check.valid, true, `Envelope invalid for ff ${args.join(" ")}: ${JSON.stringify(check.errors)}`);
  assert.equal(env.exitCode, res.status);
  const payload = env.offloaded && env.artifactPath
    ? JSON.parse(fs.readFileSync(path.resolve(cwd, env.artifactPath), "utf8"))
    : env.data;
  return { status: res.status, env, payload };
}

describe("Formforge v6.0.0-alpha.4 end-to-end asset workflows (Section 78 — 5 scenarios)", () => {
  it("Workflow 1: New photography portfolio (route -> discover -> assets audit with responsive hero)", (t) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ff-a4-wf1-"));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

    fs.mkdirSync(path.join(dir, "public/images"), { recursive: true });
    fs.writeFileSync(path.join(dir, "public/images/hero-1600.png"), makePngBuffer(1600, 1000, 4096));
    fs.writeFileSync(path.join(dir, "public/images/hero-800.png"), makePngBuffer(800, 500, 2048));
    const manifestPath = path.join(dir, ".formforge-manifest.json");
    fs.writeFileSync(
      manifestPath,
      JSON.stringify({
        schemaVersion: "1.0.0",
        projectId: "photo-portfolio",
        assets: [
          {
            id: "portfolio-hero",
            category: "background",
            role: "hero-background",
            localPath: "public/images/hero-1600.png",
            source: { type: "user-owned", sourceId: "studio-shoot", sourceUrl: null },
            license: {
              identifier: "CC0-1.0",
              tier: "PERMISSIVE_OSS",
              status: "VERIFIED",
              attributionRequired: false,
              attributionText: null,
              intendedUsage: "WEBSITE_ASSET",
            },
            declaredMetadata: { format: "png", width: 1600, height: 1000 },
            backgroundClass: "photographic-editorial",
            focalPoint: { x: 0.5, y: 0.35, method: "USER_DECLARED", confidence: "high" },
            responsiveVariants: [
              {
                path: "public/images/hero-800.png",
                width: 800,
                height: 500,
                format: "png",
                purpose: "responsive-width",
                verificationStatus: "GENERATED",
              },
            ],
            usage: { routes: ["/"], sections: ["hero"], decorative: false, altText: "Architectural canyon twilight" },
            visualInspectionStatus: "METADATA_ONLY",
            verificationIntentions: ["Verify focal point crop on mobile"],
          },
        ],
      }),
      "utf8",
    );

    const route = runFf(["route", "--intent", "Design and build a brand new photography portfolio showcase", "--project", dir], dir);
    assert.equal(route.status, 0);
    assert.equal(route.payload.primaryIntent, "build");
    assert.ok(route.payload.recommendedCommands.includes("ff assets audit"));

    const disc = runFf(["discover", "search", "--query", "media led storytelling", "--project", dir], dir);
    assert.equal(disc.status, 0);
    assert.ok(disc.payload.results.length > 0);

    const beforeHash = hashFile(path.join(dir, "public/images/hero-1600.png"));
    const audit = runFf(["assets", "audit", "--manifest", manifestPath, "--project", dir], dir);
    assert.equal(audit.status, 0);
    assert.equal(audit.payload.summary.ok, true);
    assert.equal(audit.payload.responsiveVariantChecks[0].status, "PASS");
    assert.equal(hashFile(path.join(dir, "public/images/hero-1600.png")), beforeHash);
  });

  it("Workflow 2: Existing luxury ecommerce redesign (route -> extract -> discover -> assets audit)", (t) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ff-a4-wf2-"));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

    fs.mkdirSync(path.join(dir, "src"), { recursive: true });
    fs.mkdirSync(path.join(dir, "public/media"), { recursive: true });
    fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({ name: "luxury-shop", version: "1.0.0", dependencies: { react: "^18.2.0" } }));
    const cssPath = path.join(dir, "src/theme.css");
    fs.writeFileSync(cssPath, `:root { --brand-gold: #8a6d3b; --surface: #faf8f5; }\n`, "utf8");
    fs.writeFileSync(path.join(dir, "public/media/watch.png"), makePngBuffer(1200, 1500, 3000));

    const manifestPath = path.join(dir, "visual-manifest.json");
    fs.writeFileSync(
      manifestPath,
      JSON.stringify({
        schemaVersion: "1.0.0",
        projectId: "luxury-shop",
        assets: [
          {
            id: "product-watch",
            category: "image",
            role: "product-photo",
            localPath: "public/media/watch.png",
            source: { type: "user-owned", sourceId: "catalog-2026", sourceUrl: null },
            license: {
              identifier: "MIT",
              tier: "PERMISSIVE_OSS",
              status: "VERIFIED",
              attributionRequired: false,
              attributionText: null,
              intendedUsage: "WEBSITE_ASSET",
            },
            declaredMetadata: { format: "png", width: 1200, height: 1500 },
            usage: { routes: ["/product/chronograph"], sections: ["gallery"], decorative: false, altText: "Gold chronograph watch" },
            visualInspectionStatus: "METADATA_ONLY",
            verificationIntentions: ["Verify product gallery zoom"],
          },
        ],
      }),
      "utf8",
    );

    const cssHashBefore = hashFile(cssPath);
    const route = runFf(["route", "--intent", "Full visual overhaul of our luxury ecommerce storefront preserving brand colors", "--project", dir], dir);
    assert.equal(route.status, 0);
    assert.equal(route.payload.primaryIntent, "redesign");
    assert.ok(route.payload.recommendedCommands.includes("ff assets audit"));

    const ext = runFf(["extract", "--project", dir], dir);
    assert.equal(ext.status, 0);

    const audit = runFf(["assets", "audit", "--manifest", manifestPath, "--project", dir], dir);
    assert.equal(audit.status, 0);
    assert.equal(audit.payload.summary.ok, true);
    assert.equal(hashFile(cssPath), cssHashBefore);
  });

  it("Workflow 3: Existing operational dashboard (route -> extract -> assets audit with SVG icon)", (t) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ff-a4-wf3-"));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

    fs.mkdirSync(path.join(dir, "src/icons"), { recursive: true });
    fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({ name: "ops-console", version: "1.0.0", dependencies: { react: "^18.2.0" } }));
    const svgPath = path.join(dir, "src/icons/status.svg");
    fs.writeFileSync(svgPath, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/></svg>\n`, "utf8");

    const manifestPath = path.join(dir, "visual-manifest.json");
    fs.writeFileSync(
      manifestPath,
      JSON.stringify({
        schemaVersion: "1.0.0",
        projectId: "ops-console",
        assets: [
          {
            id: "status-icon",
            category: "icon",
            role: "ui-icon",
            localPath: "src/icons/status.svg",
            source: { type: "agent-created", sourceId: "inline-svg", sourceUrl: null },
            license: {
              identifier: "MIT",
              tier: "PERMISSIVE_OSS",
              status: "VERIFIED",
              attributionRequired: false,
              attributionText: null,
              intendedUsage: "WEBSITE_ASSET",
            },
            declaredMetadata: { format: "svg" },
            usage: { routes: ["/ops"], sections: ["telemetry-table"], decorative: true, altText: null },
            visualInspectionStatus: "SOURCE_INSPECTED",
            verificationIntentions: ["Verify 16px crisp icon rendering"],
          },
        ],
      }),
      "utf8",
    );

    const svgHashBefore = hashFile(svgPath);
    const route = runFf(["route", "--intent", "Audit our operational telemetry dashboard for accessibility and asset bloat without modifying source files", "--project", dir], dir);
    assert.equal(route.status, 0);
    assert.equal(route.payload.readOnly, true);
    assert.ok(route.payload.recommendedCommands.includes("ff assets audit"));

    const audit = runFf(["assets", "audit", "--manifest", manifestPath, "--project", dir], dir);
    assert.equal(audit.status, 0);
    assert.equal(audit.payload.summary.ok, true);
    assert.equal(hashFile(svgPath), svgHashBefore);
  });

  it("Workflow 4: Editorial website (CC-BY attributed photography + bundled WOFF2 font)", (t) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ff-a4-wf4-"));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

    fs.mkdirSync(path.join(dir, "public/fonts"), { recursive: true });
    fs.mkdirSync(path.join(dir, "public/articles"), { recursive: true });
    const bundledFontSrc = path.join(SKILL_ROOT, "assets/fonts/fraunces-latin-400-normal.woff2");
    fs.copyFileSync(bundledFontSrc, path.join(dir, "public/fonts/fraunces.woff2"));
    fs.writeFileSync(path.join(dir, "public/articles/cover.png"), makePngBuffer(1280, 720, 2048));

    const manifestPath = path.join(dir, "visual-manifest.json");
    fs.writeFileSync(
      manifestPath,
      JSON.stringify({
        schemaVersion: "1.0.0",
        projectId: "editorial-journal",
        assets: [
          {
            id: "fraunces-display",
            category: "font",
            role: "display-font",
            localPath: "public/fonts/fraunces.woff2",
            source: { type: "bundled", sourceId: "formforge-bundled-fonts", sourceUrl: null },
            license: {
              identifier: "OFL-1.1",
              tier: "PERMISSIVE_OSS",
              status: "VERIFIED",
              attributionRequired: false,
              attributionText: "Fraunces SIL OFL-1.1",
              intendedUsage: "FONT_REDISTRIBUTION",
            },
            declaredMetadata: { format: "woff2", subset: "latin", weights: [400] },
            usage: { routes: ["/"], sections: ["article-header"], decorative: false, altText: null },
            visualInspectionStatus: "METADATA_ONLY",
            verificationIntentions: ["Verify serif display line-height"],
          },
          {
            id: "article-cover",
            category: "image",
            role: "editorial-photo",
            localPath: "public/articles/cover.png",
            source: { type: "external", sourceId: "wikimedia-commons", sourceUrl: "https://commons.wikimedia.org/wiki/File:Example.png" },
            license: {
              identifier: "CC-BY-4.0",
              tier: "ATTRIBUTION_REQUIRED",
              status: "VERIFIED",
              attributionRequired: true,
              attributionText: "Photo by Jane Doe, CC-BY-4.0 via Wikimedia Commons",
              intendedUsage: "WEBSITE_ASSET",
            },
            declaredMetadata: { format: "png", width: 1280, height: 720 },
            usage: { routes: ["/essays/typography"], sections: ["lead"], decorative: false, altText: "Lead essay cover" },
            visualInspectionStatus: "METADATA_ONLY",
            verificationIntentions: ["Verify attribution caption visibility"],
          },
        ],
      }),
      "utf8",
    );

    const route = runFf(["route", "--intent", "Build a long-form editorial magazine website from scratch", "--project", dir], dir);
    assert.equal(route.status, 0);
    assert.equal(route.payload.registers.primary, "editorial-read");

    const audit = runFf(["assets", "audit", "--manifest", manifestPath, "--project", dir], dir);
    assert.equal(audit.status, 0);
    assert.equal(audit.payload.summary.ok, true);
    assert.equal(audit.payload.summary.auditedLocalFiles, 2);
  });

  it("Workflow 5: Incremental component refinement (zero source mutations & skill immutability)", (t) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ff-a4-wf5-"));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

    fs.mkdirSync(path.join(dir, "src/components"), { recursive: true });
    const compPath = path.join(dir, "src/components/FilterPanel.jsx");
    fs.writeFileSync(compPath, `export function FilterPanel() { return <aside>Filters</aside>; }\n`, "utf8");
    const manifestPath = path.join(dir, "visual-manifest.json");
    fs.writeFileSync(
      manifestPath,
      JSON.stringify({
        schemaVersion: "1.0.0",
        projectId: "incremental-refine",
        assets: [],
      }),
      "utf8",
    );

    const compHashBefore = hashFile(compPath);
    const skillMtimeBefore = fs.statSync(SKILL_ROOT).mtimeMs;

    const route = runFf(["route", "--intent", "Do not redesign anything. Refine the faceted filter panel keyboard focus.", "--project", dir], dir);
    assert.equal(route.status, 0);
    assert.equal(route.payload.primaryIntent, "refine");

    const audit = runFf(["assets", "audit", "--manifest", manifestPath, "--project", dir], dir);
    assert.equal(audit.status, 0);
    assert.equal(audit.payload.summary.ok, true);
    assert.equal(hashFile(compPath), compHashBefore);
    assert.equal(fs.statSync(SKILL_ROOT).mtimeMs, skillMtimeBefore);
  });
});
