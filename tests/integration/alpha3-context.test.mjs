import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";
import { estimateTokens, routeTask } from "../../skills/formforge/scripts/lib/route/classifier.mjs";
import { runDiscoverCommand } from "../../skills/formforge/scripts/lib/discover/live-fetch.mjs";
import { runTokensCommand } from "../../skills/formforge/scripts/lib/tokens/dtcg.mjs";

const TEST_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(TEST_DIR, "../..");
const SKILL_ROOT = path.join(REPO_ROOT, "skills/formforge");
const EVIDENCE_DIR =
  process.env.FORMFORGE_WRITE_EVIDENCE === "1"
    ? path.join(REPO_ROOT, ".alpha3-evidence/context")
    : path.join(os.tmpdir(), "ff-alpha3-evidence-test");
const MEASUREMENTS_PATH = path.join(EVIDENCE_DIR, "measurements.json");

const BENCHMARK_TASKS = [
  { id: "T01-greenfield-saas-landing", intent: "Build a brand new SaaS product landing page with pricing and waitlist signup" },
  { id: "T02-greenfield-ops-dashboard", intent: "Create a high-density telemetry and analytics admin dashboard from scratch" },
  { id: "T03-greenfield-docs-portal", intent: "Build an API documentation site and developer handbook from scratch" },
  { id: "T04-greenfield-studio-showcase", intent: "Design and build an art-directed creative studio portfolio showcase" },
  { id: "T05-greenfield-storefront", intent: "Build an e-commerce storefront with product detail pages and shopping cart checkout" },
  { id: "T06-major-redesign-dashboard", intent: "Full visual overhaul of our existing CRM dashboard while preserving application logic" },
  { id: "T07-section-redesign-hero", intent: "Redesign only the hero section of our marketing site without changing brand colors" },
  { id: "T08-refine-bugfix-a11y", intent: "Fix the broken mobile navbar overflow and harden keyboard accessibility without redesigning" },
  { id: "T09-component-combobox", intent: "Build a reusable accessible combobox component for our design system" },
  { id: "T10-readonly-audit", intent: "Audit our existing checkout flow for WCAG 2.2 AA accessibility issues without modifying source files" },
];

describe("Formforge v6.0.0-alpha.3 context budget, offloading, and latency measurements", () => {
  it("verifies L0/L1/L2 token budgets, discovery output size/offloading, and writes .alpha3-evidence/context/measurements.json", async (t) => {
    const tmpProject = fs.mkdtempSync(path.join(os.tmpdir(), "ff-alpha3-ctx-"));
    t.after(() => {
      fs.rmSync(tmpProject, { recursive: true, force: true });
      if (process.env.FORMFORGE_WRITE_EVIDENCE !== "1") {
        fs.rmSync(EVIDENCE_DIR, { recursive: true, force: true });
      }
    });

    const skillText = fs.readFileSync(path.join(SKILL_ROOT, "SKILL.md"), "utf8");
    const frontmatterMatch = skillText.match(/^---\n([\s\S]*?)\n---/);
    assert.ok(frontmatterMatch, "SKILL.md must contain valid YAML frontmatter");

    const l0Tokens = estimateTokens(frontmatterMatch[0]).estimatedTokens;
    const l1Tokens = estimateTokens(skillText).estimatedTokens;
    const l1Lines = skillText.trimEnd().split(/\r?\n/).length;

    assert.ok(l1Lines <= 60, `SKILL.md lines (${l1Lines}) must be <= 60`);
    assert.ok(l1Tokens <= 650, `SKILL.md tokens (${l1Tokens}) must be <= 650`);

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

    // Measure discover search (compact) and discover list (offloaded > 6144 bytes)
    const tDisc0 = performance.now();
    const compactDisc = await runDiscoverCommand(["search", "--query", "editorial hero", "--limit", "5", "--project", tmpProject]);
    const discoverSearchMs = Number((performance.now() - tDisc0).toFixed(2));
    const compactDiscBytes = Buffer.byteLength(JSON.stringify(compactDisc.envelope), "utf8");

    const tOff0 = performance.now();
    const largeDisc = await runDiscoverCommand(["list", "--limit", "200", "--project", tmpProject]);
    const discoverListOffloadMs = Number((performance.now() - tOff0).toFixed(2));
    const largeDiscEnvelopeBytes = Buffer.byteLength(JSON.stringify(largeDisc.envelope), "utf8");
    assert.equal(largeDisc.envelope.offloaded, true);
    assert.ok(largeDiscEnvelopeBytes <= 6144, `Offloaded envelope (${largeDiscEnvelopeBytes} bytes) must stay compact`);

    // Measure tokens generate latency
    const tTok0 = performance.now();
    const tokRes = await runTokensCommand(["generate", "--seed", "#1d4ed8", "--project", tmpProject]);
    const tokensGenerateMs = Number((performance.now() - tTok0).toFixed(2));
    assert.equal(tokRes.exitCode, 0);

    const avgL2Tokens = Number((sumL2Tokens / taskResults.length).toFixed(1));

    const measurements = {
      schemaVersion: "6.0.0-alpha.3",
      milestone: "v6.0.0-alpha.3",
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
      discoveryAndOffloading: {
        offloadThresholdBytes: 6144,
        compactSearchEnvelopeBytes: compactDiscBytes,
        compactSearchOffloaded: compactDisc.envelope.offloaded,
        largeListEnvelopeBytes: largeDiscEnvelopeBytes,
        largeListOffloaded: largeDisc.envelope.offloaded,
        largeListArtifactPath: largeDisc.envelope.artifactPath,
      },
      latenciesMs: {
        discoverSearchMs,
        discoverListOffloadMs,
        tokensGenerateMs,
      },
      tasks: taskResults,
    };

    fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
    fs.writeFileSync(MEASUREMENTS_PATH, `${JSON.stringify(measurements, null, 2)}\n`, "utf8");

    assert.equal(measurements.budgets.allTasksWithinBudget, true);
    assert.equal(fs.existsSync(MEASUREMENTS_PATH), true);
  });
});
