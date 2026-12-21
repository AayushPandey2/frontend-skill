/**
 * Fair competitor comparison registry and Track A (equal-budget) / Track B (best-effort)
 * evaluation harness for Formforge v6.0.0-beta.1.
 *
 * - External SaaS/IDE competitors without local runtime access are reported honestly
 *   as UNAVAILABLE_IN_LOCAL_ENV — zero fabricated scores or speculation substituted for data.
 */
import fs from "node:fs";
import path from "node:path";
import { writeJsonAtomic } from "../../skills/formforge/scripts/lib/core/io.mjs";
import { CLI_VERSION } from "../../skills/formforge/scripts/ff.mjs";
import { generateContactSheet } from "../../skills/formforge/scripts/lib/verify/contact-sheet.mjs";
import { createBrowserBackend } from "../../skills/formforge/scripts/lib/verify/backend.mjs";
import { prepareIsolatedWorkspace } from "./isolation.mjs";
import { evaluateProjectInBrowser } from "./evaluators.mjs";
import { scoreTaskEvaluation } from "./scoring.mjs";

export const COMPETITOR_REGISTRY = Object.freeze([
  Object.freeze({
    id: "formforge-v6-adaptive",
    name: `Formforge v${CLI_VERSION} (adaptive verified)`,
    category: "skill-and-runtime",
    locallyExecutable: true,
    version: CLI_VERSION,
    notes: "Uses Formforge v6 controlled fixture / refined output evaluated under real Chromium.",
  }),
  Object.freeze({
    id: "baseline-generic-workflow",
    name: "Baseline Generic Single-Shot Template (no Formforge)",
    category: "baseline-workflow",
    locallyExecutable: true,
    version: "fixture-baseline-1.0",
    notes: "Unrefined generic SaaS baseline without contrast token discipline or responsive hardening.",
  }),
  Object.freeze({
    id: "v0-vercel",
    name: "v0 (Vercel)",
    category: "ai-website-builder",
    locallyExecutable: false,
    version: "external-saas",
    unavailableReason: "Proprietary hosted SaaS web app; requires user account, API/UI export, and external generation artifacts supplied via --comparator-dir.",
  }),
  Object.freeze({
    id: "lovable",
    name: "Lovable",
    category: "ai-website-builder",
    locallyExecutable: false,
    version: "external-saas",
    unavailableReason: "Proprietary hosted full-stack web builder; cannot be executed locally without exported build artifacts.",
  }),
  Object.freeze({
    id: "bolt-new",
    name: "Bolt.new (StackBlitz)",
    category: "ai-website-builder",
    locallyExecutable: false,
    version: "external-saas",
    unavailableReason: "Browser-sandbox IDE SaaS; cannot be executed headlessly in this offline CLI environment.",
  }),
  Object.freeze({
    id: "cursor-agent",
    name: "Cursor Agent",
    category: "ai-coding-agent",
    locallyExecutable: false,
    version: "external-ide",
    unavailableReason: "Desktop IDE agent; requires interactive IDE session and API credentials to generate comparison builds.",
  }),
  Object.freeze({
    id: "claude-code-frontend",
    name: "Claude Code (without Formforge)",
    category: "ai-coding-agent",
    locallyExecutable: false,
    version: "external-cli-agent",
    unavailableReason: "External LLM CLI agent not invoked with credentials during this deterministic local run; supply exported build directory via --comparator-dir for fair evaluation.",
  }),
  Object.freeze({
    id: "human-reference",
    name: "Human-Built Reference Implementation",
    category: "human-reference",
    locallyExecutable: false,
    version: "external-reference",
    unavailableReason: "No licensed human-built reference site supplied in local benchmark directory.",
  }),
]);

export function listCompetitors() {
  return COMPETITOR_REGISTRY.map((c) => ({ ...c }));
}

/**
 * Run Track A (equal-budget) or Track B (best-effort) comparison for a benchmark task.
 * Evaluates any locally provided directories in real Chromium and marks inaccessible
 * external tools honestly as `UNAVAILABLE_IN_LOCAL_ENV`.
 */
export async function runCompetitorComparison({
  task,
  track = "equal-budget",
  formforgeDir = null,
  baselineDir = null,
  extraDirs = {},
  outDir,
  viewports,
}) {
  if (!["equal-budget", "best-effort"].includes(track)) {
    throw new Error(`Invalid comparison track "${track}". Expected "equal-budget" or "best-effort".`);
  }
  fs.mkdirSync(outDir, { recursive: true });

  const localMap = {
    ...(formforgeDir ? { "formforge-v6-adaptive": formforgeDir } : {}),
    ...(baselineDir ? { "baseline-generic-workflow": baselineDir } : {}),
    ...extraDirs,
  };

  const results = [];
  const desktopCompareCells = [];

  for (const comp of COMPETITOR_REGISTRY) {
    const dir = localMap[comp.id];
    if (!dir || !fs.existsSync(dir)) {
      results.push({
        id: comp.id,
        name: comp.name,
        category: comp.category,
        track,
        status: "UNAVAILABLE_IN_LOCAL_ENV",
        reason: comp.unavailableReason || "No build directory supplied for this comparator.",
        version: comp.version,
        attempts: 0,
        overallScore: null,
        dimensions: null,
        limitations: ["External SaaS/agent output was not executed in this environment; no score fabricated."],
      });
      continue;
    }

    const ws = prepareIsolatedWorkspace({ sourceDir: dir, runDir: outDir, label: `cmp-${comp.id}` });
    const evalRes = await evaluateProjectInBrowser({
      projectDir: ws,
      task,
      viewports,
      outDir: path.join(outDir, comp.id),
    });
    const score = scoreTaskEvaluation(evalRes);
    const deskShot = evalRes.screenshots?.find((s) => s.viewport === "desktop") || evalRes.screenshots?.[0];
    if (deskShot) {
      desktopCompareCells.push({
        label: comp.id,
        imagePath: deskShot.path,
      });
    }

    results.push({
      id: comp.id,
      name: comp.name,
      category: comp.category,
      track,
      status: evalRes.executionMode === "REAL_BROWSER" ? "EVALUATED_REAL_BROWSER" : "STATIC_ONLY",
      version: comp.version,
      attempts: 1,
      evaluationMode: evalRes.executionMode,
      overallScore: score.overallScore,
      rawOverallScore: score.rawOverallScore,
      criticalFailureCapApplied: score.criticalFailureCapApplied,
      capReasons: score.capReasons,
      incompleteEvaluation: score.incompleteEvaluation,
      dimensions: score.dimensions,
      functionalChecks: evalRes.functionalReport?.checks || [],
      overflowCount: evalRes.responsiveReport?.overflowCount ?? null,
      wcagContrastFailures: evalRes.accessibilityReport?.wcagContrastFailures ?? null,
      contactSheetPath: evalRes.contactSheetPath,
      limitations: [
        comp.id === "baseline-generic-workflow"
          ? "Local controlled baseline fixture (not an external LLM run)."
          : "Controlled fixture evaluation; does not prove universal win-rate across open-ended prompts.",
      ],
    });
  }

  let sideBySideSheet = null;
  if (desktopCompareCells.length >= 2) {
    const backend = await createBrowserBackend({ backend: "auto", projectDir: outDir });
    try {
      if (backend.tier !== "static-only") {
        const page = await backend.openPage();
        try {
          const outSheet = path.join(outDir, "competitor-side-by-side.png");
          const cs = await generateContactSheet(
            page,
            {
              mode: "experiment",
              title: `${task.id} — Track ${track === "equal-budget" ? "A (Equal Budget)" : "B (Best Effort)"}`,
              rows: [
                {
                  id: "compare-desktop",
                  label: "desktop",
                  cells: desktopCompareCells.map((c) => ({
                    label: c.label,
                    viewportWidth: 1440,
                    imagePath: c.imagePath,
                    fullResolutionPath: c.imagePath,
                  })),
                },
              ],
            },
            { projectDir: outDir, outputPath: outSheet },
          );
          sideBySideSheet = cs.contactSheetPath || cs.outPath || (fs.existsSync(outSheet) ? outSheet : null);
        } finally {
          await page.close();
        }
      }
    } catch {
      sideBySideSheet = null;
    } finally {
      await backend.close();
    }
  }

  const comparison = {
    taskId: task.id,
    track,
    methodologyNote:
      track === "equal-budget"
        ? "Track A compares outputs under equivalent single-directory evaluation conditions with identical Chromium viewports and rubric."
        : "Track B allows each comparator's strongest reasonable workflow while explicitly documenting differences.",
    sideBySideSheet,
    comparators: results,
  };

  writeJsonAtomic(path.join(outDir, "competitor-comparison.json"), comparison);
  return comparison;
}
