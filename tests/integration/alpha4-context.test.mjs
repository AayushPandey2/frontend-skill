import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";
import { estimateTokens, routeTask } from "../../skills/formforge/scripts/lib/route/classifier.mjs";
import { runAssetsCommand } from "../../skills/formforge/scripts/lib/assets/media-audit.mjs";
import { detectOptionalMediaProviders } from "../../skills/formforge/scripts/lib/doctor/env-check.mjs";

const TEST_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(TEST_DIR, "../..");
const SKILL_ROOT = path.join(REPO_ROOT, "skills/formforge");
const EVIDENCE_DIR =
  process.env.FORMFORGE_WRITE_EVIDENCE === "1"
    ? path.join(REPO_ROOT, ".alpha4-evidence/context")
    : path.join(os.tmpdir(), "ff-alpha4-evidence-test");
const MEASUREMENTS_PATH = path.join(EVIDENCE_DIR, "measurements.json");

const BENCHMARK_TASKS = [
  { id: "T01-greenfield-saas-landing", intent: "Build a brand new SaaS product landing page with pricing and waitlist signup" },
  { id: "T02-greenfield-ops-dashboard", intent: "Create a high-density telemetry and analytics admin dashboard from scratch" },
  { id: "T03-greenfield-docs-portal", intent: "Build an API documentation site and developer handbook from scratch" },
  { id: "T04-greenfield-photo-portfolio", intent: "Design and build an art-directed photography portfolio showcase with atmospheric hero wallpapers" },
  { id: "T05-greenfield-storefront", intent: "Build an e-commerce storefront with product detail pages and shopping cart checkout" },
  { id: "T06-major-redesign-ecommerce", intent: "Full visual overhaul of our existing luxury ecommerce storefront preserving brand colors" },
  { id: "T07-section-redesign-hero", intent: "Redesign only the hero section of our marketing site without changing brand colors" },
  { id: "T08-refine-bugfix-a11y", intent: "Fix the broken mobile navbar overflow and harden keyboard accessibility without redesigning" },
  { id: "T09-component-filter-panel", intent: "Build a reusable accessible faceted filter panel component for our design system" },
  { id: "T10-readonly-asset-audit", intent: "Audit our existing checkout flow for WCAG 2.2 AA accessibility and media asset issues without modifying source files" },
];

function makeMinimalPng() {
  return Buffer.from(
    "89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082",
    "hex",
  );
}

describe("Formforge v6.0.0-alpha.4 context budgets, asset offloading, font bundle & provider detection cost (Section 79)", () => {
  it("verifies all Section 79 budgets and writes .alpha4-evidence/context/measurements.json", async (t) => {
    const tmpProject = fs.mkdtempSync(path.join(os.tmpdir(), "ff-alpha4-ctx-"));
    t.after(() => {
      fs.rmSync(tmpProject, { recursive: true, force: true });
      if (process.env.FORMFORGE_WRITE_EVIDENCE !== "1") {
        fs.rmSync(EVIDENCE_DIR, { recursive: true, force: true });
      }
    });

    // 1. L0 / L1 SKILL.md budgets
    const skillText = fs.readFileSync(path.join(SKILL_ROOT, "SKILL.md"), "utf8");
    const frontmatterMatch = skillText.match(/^---\n([\s\S]*?)\n---/);
    assert.ok(frontmatterMatch, "SKILL.md must contain valid YAML frontmatter");

    const l0Tokens = estimateTokens(frontmatterMatch[0]).estimatedTokens;
    const l1Tokens = estimateTokens(skillText).estimatedTokens;
    const l1Lines = skillText.trimEnd().split(/\r?\n/).length;

    assert.ok(l1Lines <= 60, `SKILL.md lines (${l1Lines}) must be <= 60`);
    assert.ok(l1Tokens <= 650, `SKILL.md tokens (${l1Tokens}) must be <= 650`);

    // 2. L2 initial read budgets across 10 benchmark tasks
    const taskResults = [];
    let maxL2Tokens = 0;
    let sumL2Tokens = 0;

    for (const task of BENCHMARK_TASKS) {
      const t0 = performance.now();
      const routed = routeTask({ intent: task.intent, projectDir: REPO_ROOT });
      const routeMs = Number((performance.now() - t0).toFixed(2));
      const { initialReads, estimatedInitialTokens } = routed.contextPlan;

      let measuredTokens = 0;
      for (const rel of initialReads) {
        const text = fs.readFileSync(path.join(SKILL_ROOT, rel), "utf8");
        measuredTokens += estimateTokens(text).estimatedTokens;
      }
      assert.equal(measuredTokens, estimatedInitialTokens);
      assert.ok(measuredTokens <= 2500, `Task ${task.id} L2 initialReads (${measuredTokens}) exceeded 2,500 tokens`);

      maxL2Tokens = Math.max(maxL2Tokens, measuredTokens);
      sumL2Tokens += measuredTokens;

      taskResults.push({
        id: task.id,
        primaryIntent: routed.primaryIntent,
        scope: routed.scope.id,
        initialReads,
        l2InitialEstimatedTokens: measuredTokens,
        l1PlusL2EstimatedTokens: l1Tokens + measuredTokens,
        recommendedCommands: routed.recommendedCommands,
        routeLatencyMs: routeMs,
      });
    }

    // 3. Visual manifest & assets audit output size + offloading (> 4096 bytes)
    fs.mkdirSync(path.join(tmpProject, "public"), { recursive: true });
    const pngBytes = makeMinimalPng();
    const compactManifestPath = path.join(tmpProject, "compact-manifest.json");
    fs.writeFileSync(path.join(tmpProject, "public/a0.png"), pngBytes);
    fs.writeFileSync(
      compactManifestPath,
      JSON.stringify({
        schemaVersion: "1.0.0",
        projectId: "ctx-compact",
        assets: [
          {
            id: "asset-0",
            category: "image",
            role: "hero-background",
            localPath: "public/a0.png",
            source: { type: "user-owned", sourceId: "local", sourceUrl: null },
            license: { identifier: "MIT", tier: "PERMISSIVE_OSS", status: "VERIFIED", attributionRequired: false, attributionText: null, intendedUsage: "WEBSITE_ASSET" },
            declaredMetadata: { format: "png", width: 1, height: 1 },
            usage: { routes: ["/"], sections: ["hero"], decorative: false, altText: "Compact asset" },
            visualInspectionStatus: "METADATA_ONLY",
            verificationIntentions: ["Inspect"],
          },
        ],
      }),
      "utf8",
    );

    const tCompact0 = performance.now();
    const compactAudit = await runAssetsCommand(["audit", "--manifest", compactManifestPath, "--project", tmpProject]);
    const compactAuditMs = Number((performance.now() - tCompact0).toFixed(2));
    assert.equal(compactAudit.exitCode, 0);
    const compactEnvelopeBytes = Buffer.byteLength(JSON.stringify(compactAudit.envelope), "utf8");

    // Large manifest (12 assets) to exercise automatic >4096B offloading
    const largeAssets = [];
    for (let i = 0; i < 12; i += 1) {
      const rel = `public/large-${i}.png`;
      fs.writeFileSync(path.join(tmpProject, rel), pngBytes);
      largeAssets.push({
        id: `large-asset-${i}`,
        category: "image",
        role: "gallery-item",
        localPath: rel,
        source: { type: "user-owned", sourceId: "local", sourceUrl: null },
        license: { identifier: "MIT", tier: "PERMISSIVE_OSS", status: "VERIFIED", attributionRequired: false, attributionText: null, intendedUsage: "WEBSITE_ASSET" },
        declaredMetadata: { format: "png", width: 1, height: 1 },
        usage: { routes: ["/gallery"], sections: [`card-${i}`], decorative: false, altText: `Gallery item ${i}` },
        visualInspectionStatus: "METADATA_ONLY",
        verificationIntentions: [`Inspect item ${i}`],
      });
    }
    const largeManifestPath = path.join(tmpProject, "large-manifest.json");
    fs.writeFileSync(
      largeManifestPath,
      JSON.stringify({ schemaVersion: "1.0.0", projectId: "ctx-large", assets: largeAssets }),
      "utf8",
    );

    const tLarge0 = performance.now();
    const largeAudit = await runAssetsCommand(["audit", "--manifest", largeManifestPath, "--project", tmpProject]);
    const largeAuditMs = Number((performance.now() - tLarge0).toFixed(2));
    assert.equal(largeAudit.exitCode, 0);
    const largeEnvelopeBytes = Buffer.byteLength(JSON.stringify(largeAudit.envelope), "utf8");
    assert.equal(largeAudit.envelope.offloaded, true);
    assert.ok(largeEnvelopeBytes <= 4096, `Offloaded assets audit envelope (${largeEnvelopeBytes}B) must stay compact`);

    // 4. Bundled font bundle size (<= 400,000 bytes)
    const fontInventory = JSON.parse(fs.readFileSync(path.join(SKILL_ROOT, "assets/fonts/inventory.json"), "utf8"));
    const actualFontBytes = fontInventory.fonts.reduce(
      (sum, f) => sum + fs.statSync(path.join(SKILL_ROOT, "assets/fonts", f.file)).size,
      0,
    );
    assert.equal(actualFontBytes, fontInventory.totalBytes);
    assert.ok(actualFontBytes > 0 && actualFontBytes <= 400000);

    // 5. Optional media provider detection latency cost
    const tProv0 = performance.now();
    const providers = detectOptionalMediaProviders(tmpProject, { env: { PATH: "" }, platform: "linux" });
    const providerDetectionMs = Number((performance.now() - tProv0).toFixed(2));
    assert.equal(providers.length, 8);
    assert.ok(providerDetectionMs < 500, `Provider detection took ${providerDetectionMs}ms (expected <500ms)`);

    const avgL2Tokens = Number((sumL2Tokens / taskResults.length).toFixed(1));

    const measurements = {
      schemaVersion: "6.0.0-alpha.4",
      milestone: "v6.0.0-alpha.4",
      estimationMethod: "documented-runtime-estimator",
      generatedAt: new Date().toISOString(),
      budgets: {
        canonicalGuides: 15,
        l0FrontmatterEstimatedTokens: l0Tokens,
        l1SkillMdLines: l1Lines,
        l1SkillMdEstimatedTokens: l1Tokens,
        l1BudgetLimit: 650,
        l2InitialReadBudgetLimit: 2500,
        maxL2InitialReadTokens: maxL2Tokens,
        avgL2InitialReadTokens: avgL2Tokens,
        allTasksWithinBudget: maxL2Tokens <= 2500 && l1Tokens <= 650,
      },
      assetsAuditAndOffloading: {
        offloadThresholdBytes: 4096,
        compactAuditEnvelopeBytes: compactEnvelopeBytes,
        compactAuditOffloaded: compactAudit.envelope.offloaded,
        largeAuditEnvelopeBytes: largeEnvelopeBytes,
        largeAuditOffloaded: largeAudit.envelope.offloaded,
        largeAuditArtifactPath: largeAudit.envelope.artifactPath,
      },
      fontBundle: {
        fileCount: fontInventory.fonts.length,
        totalBytes: actualFontBytes,
        maxBytes: 400000,
        utilizationPercent: Number(((actualFontBytes / 400000) * 100).toFixed(2)),
      },
      latenciesMs: {
        compactAuditMs,
        largeAuditMs,
        providerDetectionMs,
      },
      tasks: taskResults,
    };

    fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
    fs.writeFileSync(MEASUREMENTS_PATH, `${JSON.stringify(measurements, null, 2)}\n`, "utf8");

    assert.equal(measurements.budgets.allTasksWithinBudget, true);
    assert.equal(fs.existsSync(MEASUREMENTS_PATH), true);
  });
});
