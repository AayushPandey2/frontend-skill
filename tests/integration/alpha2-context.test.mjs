import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { estimateTokens, routeTask } from "../../skills/formforge/scripts/lib/route/classifier.mjs";

const TEST_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(TEST_DIR, "../..");
const SKILL_ROOT = path.join(REPO_ROOT, "skills/formforge");
const EVIDENCE_DIR =
  process.env.FORMFORGE_WRITE_EVIDENCE === "1"
    ? path.join(REPO_ROOT, ".alpha2-evidence")
    : path.join(os.tmpdir(), "ff-alpha2-evidence-test");
const REPORT_PATH = path.join(EVIDENCE_DIR, "context-budget-report.json");
const MIGRATION_MANIFEST_PATH = path.join(REPO_ROOT, ".alpha2-evidence", "reference-migration-manifest.json");

const SECTION_67_TASKS = [
  {
    id: "T01-greenfield-saas-landing",
    intent: "Build a brand new SaaS product landing page with pricing and waitlist signup",
  },
  {
    id: "T02-greenfield-ops-dashboard",
    intent: "Create a high-density telemetry and analytics admin dashboard from scratch",
  },
  {
    id: "T03-greenfield-docs-portal",
    intent: "Build an API documentation site and developer handbook from scratch",
  },
  {
    id: "T04-greenfield-studio-showcase",
    intent: "Design and build an art-directed creative studio portfolio showcase",
  },
  {
    id: "T05-greenfield-storefront",
    intent: "Build an e-commerce storefront with product detail pages and shopping cart checkout",
  },
  {
    id: "T06-major-redesign-dashboard",
    intent: "Full visual overhaul of our existing CRM dashboard while preserving application logic",
  },
  {
    id: "T07-section-redesign-hero",
    intent: "Redesign only the hero section of our marketing site without changing brand colors",
  },
  {
    id: "T08-refine-bugfix-a11y",
    intent: "Fix the broken mobile navbar overflow and harden keyboard accessibility without redesigning",
  },
  {
    id: "T09-component-combobox",
    intent: "Build a reusable accessible combobox component for our design system",
  },
  {
    id: "T10-readonly-audit",
    intent: "Audit our existing checkout flow for WCAG 2.2 AA accessibility issues without modifying source files",
  },
];

describe("Formforge v6.0.0-alpha.2 context budget benchmark (10 Section 67 tasks)", () => {
  it("measures L0/L1/L2 context budgets against 36-guide legacy baseline and writes context-budget-report.json", (t) => {
    if (process.env.FORMFORGE_WRITE_EVIDENCE !== "1") {
      t.after(() => fs.rmSync(EVIDENCE_DIR, { recursive: true, force: true }));
    }
    const manifest = fs.existsSync(MIGRATION_MANIFEST_PATH)
      ? JSON.parse(fs.readFileSync(MIGRATION_MANIFEST_PATH, "utf8"))
      : { baseline: { totalLegacyGuides: 36, totalEstimatedTokens: 28000, legacySkillMdEstimatedTokens: 1600 } };
    const legacyGuidesTotalTokens = manifest.baseline.totalEstimatedTokens;
    const legacySkillTokens = manifest.baseline.legacySkillMdEstimatedTokens;
    const legacyFullCorpusTokens = legacyGuidesTotalTokens + legacySkillTokens;

    const skillText = fs.readFileSync(path.join(SKILL_ROOT, "SKILL.md"), "utf8");
    const frontmatterMatch = skillText.match(/^---\n([\s\S]*?)\n---/);
    assert.ok(frontmatterMatch, "SKILL.md must contain valid YAML frontmatter");

    const l0Tokens = estimateTokens(frontmatterMatch[0]).estimatedTokens;
    const l1Tokens = estimateTokens(skillText).estimatedTokens;
    assert.ok(l1Tokens <= 650, `L1 SKILL.md tokens (${l1Tokens}) must be <= 650`);

    const taskResults = [];
    let maxL2Tokens = 0;
    let sumL2Tokens = 0;
    let sumL1PlusL2Tokens = 0;

    for (const task of SECTION_67_TASKS) {
      const routed = routeTask({ intent: task.intent, projectDir: REPO_ROOT });
      const { initialReads, conditionalReads, estimatedInitialTokens } = routed.contextPlan;

      // Independently recompute from actual files on disk
      let measuredInitialTokens = 0;
      for (const rel of initialReads) {
        const text = fs.readFileSync(path.join(SKILL_ROOT, rel), "utf8");
        measuredInitialTokens += estimateTokens(text).estimatedTokens;
      }
      assert.equal(measuredInitialTokens, estimatedInitialTokens);
      assert.ok(
        measuredInitialTokens <= 2500,
        `Task ${task.id} L2 initialReads (${measuredInitialTokens}) exceeded 2,500 tokens`,
      );

      const totalLoadedTokens = l1Tokens + measuredInitialTokens;
      const reductionVsFullCorpusPct = Number(
        (((legacyFullCorpusTokens - totalLoadedTokens) / legacyFullCorpusTokens) * 100).toFixed(2),
      );

      maxL2Tokens = Math.max(maxL2Tokens, measuredInitialTokens);
      sumL2Tokens += measuredInitialTokens;
      sumL1PlusL2Tokens += totalLoadedTokens;

      taskResults.push({
        id: task.id,
        intent: task.intent,
        primaryIntent: routed.primaryIntent,
        scope: routed.scope.id,
        primaryRegister: routed.registers.primary,
        readOnly: routed.readOnly,
        initialReads,
        conditionalReads,
        l0EstimatedTokens: l0Tokens,
        l1EstimatedTokens: l1Tokens,
        l2InitialEstimatedTokens: measuredInitialTokens,
        l1PlusL2EstimatedTokens: totalLoadedTokens,
        reductionVsLegacyFullCorpusPct: reductionVsFullCorpusPct,
      });
    }

    const avgL2Tokens = Number((sumL2Tokens / taskResults.length).toFixed(1));
    const avgL1PlusL2Tokens = Number((sumL1PlusL2Tokens / taskResults.length).toFixed(1));
    const avgReductionPct = Number(
      (((legacyFullCorpusTokens - avgL1PlusL2Tokens) / legacyFullCorpusTokens) * 100).toFixed(2),
    );

    const report = {
      schemaVersion: "6.0.0-alpha.2",
      milestone: "v6.0.0-alpha.2",
      estimationMethod: "documented-runtime-estimator",
      generatedAt: new Date().toISOString(),
      legacyBaseline: {
        totalGuides: manifest.baseline.totalLegacyGuides,
        totalGuideEstimatedTokens: legacyGuidesTotalTokens,
        skillMdEstimatedTokens: legacySkillTokens,
        fullCorpusEstimatedTokens: legacyFullCorpusTokens,
      },
      alpha2Budgets: {
        canonicalGuides: 15,
        l0FrontmatterEstimatedTokens: l0Tokens,
        l1SkillMdLines: skillText.trimEnd().split(/\r?\n/).length,
        l1SkillMdEstimatedTokens: l1Tokens,
        l1BudgetLimit: 650,
        l2InitialReadBudgetLimit: 2500,
        maxL2InitialReadTokens: maxL2Tokens,
        avgL2InitialReadTokens: avgL2Tokens,
        avgL1PlusL2EstimatedTokens: avgL1PlusL2Tokens,
        avgReductionVsLegacyFullCorpusPct: avgReductionPct,
      },
      allTasksWithinBudget: maxL2Tokens <= 2500 && l1Tokens <= 650,
      tasks: taskResults,
    };

    fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
    fs.writeFileSync(REPORT_PATH, `${JSON.stringify(report, null, 2)}\n`, "utf8");

    assert.equal(report.allTasksWithinBudget, true);
    assert.equal(report.tasks.length, 10);
    assert.ok(avgReductionPct > 70, `Expected >70% reduction vs legacy full corpus, got ${avgReductionPct}%`);
  });
});
