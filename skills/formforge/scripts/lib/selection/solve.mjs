import { getThresholds } from "../core/config.mjs";
import { sha256 } from "../core/hash.mjs";
import { assertSchema } from "../core/schema.mjs";
import { loadAllCatalogItems } from "../catalog/load.mjs";
import { buildInventory } from "../planning/inventory.mjs";
import { fuseStyles } from "../intelligence/fusion.mjs";
import { checkCandidateEligibility } from "./eligibility.mjs";
import { scoreCandidate, getNormalizedWeights } from "./score.mjs";
import { checkSiblingCompatibility } from "./compatibility.mjs";
import { loadRecentSelectionHistory, historyPenaltyFor } from "./history.mjs";

function seededTieValue(seed, id) {
  return sha256(`${seed}:${id}`).slice(0, 8);
}

export function buildStructuralConcepts(brief, dna, items) {
  const thresholds = getThresholds();
  const fusion = fuseStyles(dna, brief, items);
  const styles = fusion.ranked.map((r) => r.style);
  const seenLayouts = new Set();
  const concepts = [];

  for (const st of styles) {
    const spec = st.spec || {};
    const layoutId = spec.recommended_layout || st.id;
    if (seenLayouts.has(layoutId) && concepts.length < thresholds.minimumExpressiveConcepts) {
      continue;
    }
    seenLayouts.add(layoutId);
    concepts.push({
      id: `concept-${spec.slug || st.id}`,
      styleId: st.id,
      visualThesis: `${st.summary}: ${dna.visualThesis}`,
      layoutSkeleton: layoutId,
      narrative: [
        { step: 1, role: "opening", intent: brief.primaryUserTask },
        { step: 2, role: "proof", intent: brief.contentFacts[0] || brief.rawBrief },
        { step: 3, role: "action", intent: "Primary interactive state" },
      ],
      motif: dna.motif.primary,
      materialSystem: {
        paletteId: spec.recommended_palette || "pal-technical-blue",
        typographyId: spec.recommended_typography || "type-neo-grotesk",
        backgroundId: spec.recommended_background || "bg-fine-grid",
      },
      motionApproach: dna.motionPersonality,
      tradeoffs: [
        `Prioritizes ${spec.density || "balanced"} density with ${layoutId} layout skeleton.`,
      ],
      prototypePath: null,
      selectionRationale: concepts.length === 0
        ? `Highest DNA alignment (${fusion.ranked[0]?.fit}) for domain '${brief.domain}'.`
        : `Alternative structural skeleton '${layoutId}' for comparison.`,
    });
    if (concepts.length >= Math.max(thresholds.minimumExpressiveConcepts, 3)) break;
  }

  return assertSchema(
    "concepts",
    {
      schemaVersion: "5.0.0",
      runId: brief.runId,
      producer: "formforge/selection/concepts",
      inputDigest: sha256(brief),
      createdAt: new Date().toISOString(),
      selectedConceptId: concepts[0]?.id || "concept-default",
      concepts,
    },
    "plan/concepts.json",
  );
}

export function solveJointSelection(brief, dna, opts = {}) {
  const thresholds = getThresholds();
  const items = opts.items || loadAllCatalogItems({ includeAllStatuses: true });
  const inventory = opts.inventory || buildInventory(brief);
  const conceptsDoc = opts.concepts || buildStructuralConcepts(brief, dna, items);
  const primaryConcept = conceptsDoc.concepts.find((c) => c.id === conceptsDoc.selectedConceptId) || conceptsDoc.concepts[0];
  const recentSet = loadRecentSelectionHistory(opts.projectRoot);
  const seed = String(opts.seed || sha256(brief.id).slice(0, 12));

  const recommendedIds = new Set([
    primaryConcept?.styleId,
    primaryConcept?.materialSystem?.paletteId,
    primaryConcept?.materialSystem?.typographyId,
    primaryConcept?.materialSystem?.backgroundId,
    primaryConcept?.layoutSkeleton,
  ].filter(Boolean));

  const slots = [
    { slotId: "palette", filter: (x) => x.category === "foundations" && x.family === "palettes", requiredStates: [] },
    { slotId: "typography", filter: (x) => x.category === "foundations" && x.family === "typography", requiredStates: [] },
    { slotId: "layout", filter: (x) => x.category === "compositions" && x.family === "pages", requiredStates: [] },
    { slotId: "backgrounds", filter: (x) => x.category === "backgrounds", requiredStates: [] },
    { slotId: "motion", filter: (x) => x.category === "motion", requiredStates: [] },
  ];

  // Add one slot per component family in inventory
  const invFamilies = [...new Set(inventory.instances.filter((i) => i.eligibleCategories.includes("components")).map((i) => i.semanticRole))];
  for (const fam of invFamilies) {
    slots.push({
      slotId: `component:${fam}`,
      filter: (x) => x.category === "components" && x.family === fam,
      requiredStates: ["default", "focus-visible"],
    });
  }

  const evaluatedCandidates = [];
  const compatibilityConflicts = [];
  const researchEscalations = [];
  const beamWidth = 8;
  let beam = [{ items: [], totalScore: 0 }];

  for (const slot of slots) {
    const pool = items.filter(slot.filter);
    const eligibleRows = [];

    for (const cand of pool) {
      const elig = checkCandidateEligibility(cand, brief, dna, { requiredStates: slot.requiredStates });
      const scored = scoreCandidate(cand, brief, dna, {
        recommendedIds,
        historyPenalty: historyPenaltyFor(cand.id, recentSet),
      });
      const evalRecord = {
        id: cand.id,
        category: cand.category,
        family: cand.family,
        slotId: slot.slotId,
        eligible: elig.eligible,
        ineligibleReasons: elig.reasons,
        scoreVector: scored.scoreVector,
        weightedScore: scored.weightedScore,
        confidence: scored.confidence,
        sourceHash: cand.contentHashes?.adaptedSha256 || sha256(cand.id),
        version: cand.version,
      };
      evaluatedCandidates.push(evalRecord);
      if (elig.eligible) {
        eligibleRows.push({ cand, evalRecord });
      }
    }

    if (eligibleRows.length === 0) {
      researchEscalations.push({ slotId: slot.slotId, reason: "Zero eligible candidates in local catalog", poolSize: pool.length });
      continue;
    }

    eligibleRows.sort((a, b) =>
      b.evalRecord.weightedScore - a.evalRecord.weightedScore ||
      seededTieValue(seed, a.cand.id).localeCompare(seededTieValue(seed, b.cand.id)) ||
      a.cand.id.localeCompare(b.cand.id),
    );

    const nextBeam = [];
    for (const branch of beam) {
      for (const row of eligibleRows.slice(0, beamWidth)) {
        const sib = checkSiblingCompatibility(row.cand, branch.items);
        if (!sib.compatible) {
          compatibilityConflicts.push(...sib.conflicts);
          continue;
        }
        nextBeam.push({
          items: [...branch.items, row.cand],
          totalScore: Number((branch.totalScore + row.evalRecord.weightedScore + (sib.coherenceScore - 0.75)).toFixed(6)),
        });
      }
    }

    if (nextBeam.length === 0) {
      researchEscalations.push({ slotId: slot.slotId, reason: "All eligible candidates conflicted with sibling beam" });
      continue;
    }

    beam = nextBeam
      .sort((a, b) => b.totalScore - a.totalScore || a.items.map((x) => x.id).join().localeCompare(b.items.map((x) => x.id).join()))
      .slice(0, beamWidth);
  }

  const winner = beam[0] || { items: [], totalScore: 0 };
  const runnerUp = beam[1];
  const chosenItemsSummary = winner.items.map((x) => ({
    id: x.id,
    category: x.category,
    family: x.family,
    version: x.version,
    adaptedSha256: x.contentHashes?.adaptedSha256,
    license: x.provenance?.license,
  }));

  const selection = assertSchema(
    "selection",
    {
      schemaVersion: "5.0.0",
      runId: brief.runId,
      producer: "formforge/selection/solve",
      inputDigest: sha256({ briefId: brief.id, dnaId: dna.id }),
      createdAt: new Date().toISOString(),
      seed,
      weights: getNormalizedWeights(brief.motionProfile),
      evaluatedCandidates,
      compatibilityConflicts: [...new Set(compatibilityConflicts)],
      chosenCombination: {
        items: chosenItemsSummary,
        totalScore: winner.totalScore,
        runnerUpRationale: runnerUp
          ? `Winner (${winner.totalScore}) outperformed runner-up (${runnerUp.totalScore}) on DNA fit and sibling coherence.`
          : "Single valid combination resolved across constraints.",
      },
      fallbacks: winner.items.map((x) => ({ id: x.id, fallback: x.fallback })),
      researchEscalations,
    },
    "selection/scores.json",
  );

  const selectedBg = winner.items.find((x) => x.category === "backgrounds") || null;
  const bgEvaluations = evaluatedCandidates.filter((c) => c.category === "backgrounds");
  const backgroundPlan = {
    schemaVersion: "5.0.0",
    runId: brief.runId,
    selectedBackgroundId: selectedBg?.id || null,
    intentionalPlainSurface: !selectedBg,
    rationale: selectedBg
      ? `Selected '${selectedBg.id}' (${selectedBg.summary}) after evaluating all ${bgEvaluations.length} background records.`
      : "Intentional plain surface selected because no patterned background passed eligibility.",
    evaluatedCount: bgEvaluations.length,
    candidates: bgEvaluations,
  };

  return {
    concepts: conceptsDoc,
    inventory,
    selection,
    backgroundPlan,
    chosenItems: winner.items,
    thresholds,
  };
}
