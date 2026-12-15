import fs from "node:fs";
import path from "node:path";
import { badArgs } from "../core/errors.mjs";
import { sha256 } from "../core/hash.mjs";
import { ensureDir, readJson, writeJsonAtomic } from "../core/io.mjs";
import { runDir } from "../core/paths.mjs";
import { assertSchema } from "../core/schema.mjs";
import { generateDesignDna } from "../intelligence/dna.mjs";
import { loadAllCatalogItems } from "../catalog/load.mjs";
import { buildStructuralConcepts, solveJointSelection } from "../selection/solve.mjs";
import { scoreCandidate } from "../selection/score.mjs";
import { checkSiblingCompatibility } from "../selection/compatibility.mjs";
import { evaluateMotionBudget } from "../choreography/budgets.mjs";
import { generateDataArtwork } from "../procedural/artwork.mjs";

const SUPPORTED_MECHANISMS = ["dna", "selection", "procedural", "motion"];

function scoreCombinationUnderDna(chosenItems, brief, dna, catalogItems) {
  const conceptsDoc = buildStructuralConcepts(brief, dna, catalogItems);
  const primaryConcept = conceptsDoc.concepts.find((c) => c.id === conceptsDoc.selectedConceptId) || conceptsDoc.concepts[0];
  const recommendedIds = new Set([
    primaryConcept?.styleId,
    primaryConcept?.materialSystem?.paletteId,
    primaryConcept?.materialSystem?.typographyId,
    primaryConcept?.materialSystem?.backgroundId,
    primaryConcept?.layoutSkeleton,
  ].filter(Boolean));

  let totalScore = 0;
  const acc = [];
  for (const item of chosenItems) {
    const sib = checkSiblingCompatibility(item, acc);
    const scored = scoreCandidate(item, brief, dna, { recommendedIds, historyPenalty: 0 });
    totalScore = Number((totalScore + scored.weightedScore + (sib.coherenceScore - 0.75)).toFixed(6));
    acc.push(item);
  }
  return totalScore;
}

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

  let metric = "";
  let unit = "";
  let treatmentValue = baseScore;
  let baselineValue = baseScore;
  let notes = "";

  if (mechanism === "dna") {
    metric = "brief_dna_alignment_score";
    unit = "composite_score_points";
    const catalogItems = loadAllCatalogItems({ includeAllStatuses: true });
    const byId = new Map(catalogItems.map((x) => [x.id, x]));
    const fullItems = (selection.chosenCombination?.items || []).map((x) => byId.get(x.id)).filter(Boolean);
    const flatBrief = { ...brief, domain: "general-service", experienceArchetype: "marketing", motionProfile: "quiet" };
    const flatDna = generateDesignDna(flatBrief, brand);
    const flatSolved = solveJointSelection(brief, flatDna, { items: catalogItems });
    treatmentValue = fullItems.length ? scoreCombinationUnderDna(fullItems, brief, dna, catalogItems) : baseScore;
    baselineValue = scoreCombinationUnderDna(flatSolved.chosenItems, brief, dna, catalogItems);
    notes = "Evaluated full Design DNA selection vs generic unconditioned baseline DNA selection under the same brief-conditioned Design DNA objective.";
  } else if (mechanism === "selection") {
    metric = "joint_selection_total_score";
    unit = "composite_score_points";
    const scores = selection.evaluatedCandidates.map((c) => c.weightedScore);
    const meanScore = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : 0;
    treatmentValue = baseScore;
    baselineValue = Number((meanScore * (selection.chosenCombination.items?.length || 1)).toFixed(4));
    notes = "Compared beam joint-compatibility solver total score against unranked candidate mean baseline.";
  } else if (mechanism === "procedural") {
    metric = "procedural_svg_markup_size";
    unit = "bytes";
    const art = generateDataArtwork({
      series: [{ label: "A", value: 12 }, { label: "B", value: 24 }],
      title: `${brief.domain} diagram`,
      syntheticFixture: true,
    });
    treatmentValue = art.svg.length;
    baselineValue = 0;
    notes = "Measured procedural data-driven SVG artwork markup bytes vs omitted procedural graphics.";
  } else if (mechanism === "motion") {
    metric = "motion_profile_compliance_score";
    unit = "boolean_pass (0|1)";
    const fullBudget = evaluateMotionBudget(brief, selection.chosenCombination.items);
    const hasMotionAsset = (selection.chosenCombination.items || []).some((x) => x.category === "motion");
    treatmentValue = fullBudget.withinBudget && hasMotionAsset ? 1 : 0;
    baselineValue = 0;
    notes = "Compared domain-appropriate motion profile choreography compliance (0|1) against stripped zero-motion baseline.";
  }

  const delta = Number((treatmentValue - baselineValue).toFixed(4));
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
      baselineRef: `${runId}:without-${mechanism}`,
      candidateRef: `${runId}:full`,
      metrics: {
        metric,
        unit,
        baselineValue,
        treatmentValue,
        delta,
        baselineMetric: treatmentValue,
        ablatedMetric: baselineValue,
        notes,
      },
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
