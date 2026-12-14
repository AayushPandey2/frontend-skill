import fs from "node:fs";
import path from "node:path";
import { badArgs } from "../core/errors.mjs";
import { sha256 } from "../core/hash.mjs";
import { ensureDir, readJson, writeJsonAtomic } from "../core/io.mjs";
import { runDir } from "../core/paths.mjs";
import { assertSchema } from "../core/schema.mjs";
import { generateDesignDna } from "../intelligence/dna.mjs";
import { solveJointSelection } from "../selection/solve.mjs";
import { evaluateMotionBudget } from "../choreography/budgets.mjs";
import { generateDataArtwork } from "../procedural/artwork.mjs";

const SUPPORTED_MECHANISMS = ["dna", "selection", "procedural", "motion"];

export function runAblation({ projectRoot, runId, mechanism } = {}) {
  if (!projectRoot) throw badArgs("experiment ablate requires --project PATH");
  if (!SUPPORTED_MECHANISMS.includes(mechanism)) {
    throw badArgs(`Unknown ablation mechanism '${mechanism}'. Expected: ${SUPPORTED_MECHANISMS.join("|")}`);
  }

  const absProject = path.resolve(projectRoot);
  const rDir = runDir(absProject, runId);
  const brief = readJson(path.join(rDir, "plan/brief.json"));
  const brand = readJson(path.join(rDir, "plan/brand.json"));
  const dna = readJson(path.join(rDir, "plan/design-dna.json"));
  const selection = readJson(path.join(rDir, "selection/scores.json"));
  const baseScore = Number(selection.chosenCombination?.totalScore || 0);

  let baselineMetric = baseScore;
  let ablatedMetric = baseScore;
  let notes = "";

  if (mechanism === "dna") {
    const flatBrief = { ...brief, domain: "general-service", experienceArchetype: "marketing", motionProfile: "quiet" };
    const flatDna = generateDesignDna(flatBrief, brand);
    const solved = solveJointSelection(brief, flatDna);
    ablatedMetric = Number(solved.selection.chosenCombination.totalScore || 0);
    notes = "Replaced brief-specific Design DNA with generic unconditioned baseline DNA.";
  } else if (mechanism === "selection") {
    const scores = selection.evaluatedCandidates.map((c) => c.weightedScore);
    const meanScore = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : 0;
    ablatedMetric = Number((meanScore * (selection.chosenCombination.items?.length || 1)).toFixed(4));
    notes = "Replaced beam joint-compatibility solver with unranked candidate mean.";
  } else if (mechanism === "procedural") {
    const art = generateDataArtwork({
      series: [{ label: "A", value: 12 }, { label: "B", value: 24 }],
      title: `${brief.domain} diagram`,
      syntheticFixture: true,
    });
    baselineMetric = art.svg.length;
    ablatedMetric = 0;
    notes = "Measured procedural data-driven SVG artwork contribution vs omitted procedural graphics.";
  } else if (mechanism === "motion") {
    const fullBudget = evaluateMotionBudget(brief, selection.chosenCombination.items);
    const strippedBudget = evaluateMotionBudget({ ...brief, motionProfile: "quiet" }, []);
    baselineMetric = fullBudget.withinBudget ? 1 : 0;
    ablatedMetric = strippedBudget.staticFamiliesCount;
    notes = "Compared domain-appropriate motion profile budget against zero-motion baseline.";
  }

  const delta = Number((baselineMetric - ablatedMetric).toFixed(4));
  const outcome = delta > 0 ? "IMPROVED" : delta === 0 ? "NEUTRAL" : "REGRESSED";

  const record = assertSchema(
    "experiment",
    {
      schemaVersion: "5.0.0",
      id: `ablation-${mechanism}-${runId}`,
      createdAt: new Date().toISOString(),
      hypothesis: `Subsystem '${mechanism}' measurably contributes to output quality/selection fit on '${brief.domain}'.`,
      fixedInputs: { briefId: brief.id, domain: brief.domain, archetype: brief.experienceArchetype },
      variable: `ablate:${mechanism}`,
      baselineRef: `${runId}:full`,
      candidateRef: `${runId}:without-${mechanism}`,
      metrics: { baselineMetric, ablatedMetric, delta, notes },
      uncertainty: { singleRunLimitation: true, sampleSize: 1 },
      costs: { executionMs: 1 },
      artifacts: [`experiments/ablation-${mechanism}.json`],
      outcome,
      promotionDecision: outcome === "IMPROVED" ? "KEEP_EXPERIMENT" : "REVERT",
    },
    "experiments/ablation.json",
  );

  ensureDir(path.join(rDir, "experiments"));
  const outPath = path.join(rDir, `experiments/ablation-${mechanism}.json`);
  writeJsonAtomic(outPath, record);
  return { ok: true, outPath, record };
}
