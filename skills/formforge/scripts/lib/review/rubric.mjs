import { getRubric } from "../core/config.mjs";
import { validationFailure } from "../core/errors.mjs";

export function loadValidatedRubric() {
  const rubric = getRubric();
  const sumMax = (rubric.dimensions || []).reduce((acc, d) => acc + Number(d.max || 0), 0);
  if (sumMax !== rubric.totalPoints) {
    throw validationFailure(`Rubric dimension maximums sum to ${sumMax}, expected ${rubric.totalPoints}`);
  }
  return rubric;
}

export function selectReviewDimensions(mode = "full") {
  const rubric = loadValidatedRubric();
  const scopedIds = rubric.scopedModes?.[mode];
  if (!scopedIds) return rubric.dimensions;
  return rubric.dimensions.filter((d) => scopedIds.includes(d.id));
}

export function scoreDimensions(dimensionsObj = {}, mode = "full") {
  const active = selectReviewDimensions(mode);
  const errors = [];
  let earned = 0;
  let maxPossible = 0;

  for (const spec of active) {
    maxPossible += spec.max;
    const entry = dimensionsObj[spec.id];
    if (!entry) {
      errors.push(`Missing review dimension '${spec.id}'`);
      continue;
    }
    const s = Number(entry.score);
    if (!Number.isFinite(s) || s < 0 || s > spec.max) {
      errors.push(`Invalid score '${entry.score}' for '${spec.id}' (must be 0..${spec.max})`);
      continue;
    }
    if (s < spec.max && (!entry.rationale || entry.rationale.trim().length < 5)) {
      errors.push(`Deduction on '${spec.id}' requires rationale explaining defect`);
    }
    earned += s;
  }

  return {
    valid: errors.length === 0,
    errors,
    earned,
    maxPossible,
    normalized100: maxPossible > 0 ? Number(((earned / maxPossible) * 100).toFixed(2)) : 0,
  };
}
