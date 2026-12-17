/**
 * Design principle record creation, validation, and pre-implementation
 * reference utilization planning for Formforge v6.0.0-alpha.3.
 *
 * - Explicitly separates directly observed info vs retrieved source metadata
 *   vs agent-generated interpretation.
 * - Explicitly records `visualInspectionPerformed: false` and a limitation note
 *   whenever no rendered visual inspection occurred.
 */
import { loadSchema, validateWithSchema } from "../core/schema.mjs";
import { validationFailure } from "../core/errors.mjs";

export const UTILIZATION_STATUSES = Object.freeze([
  "DISCOVERED",
  "SELECTED",
  "ADAPTATION_PLANNED",
  "NOT_SELECTED",
]);

export const DISCOVERY_PURPOSES = Object.freeze([
  "INSPIRATION",
  "CODE_REUSE",
  "ASSET_REUSE",
  "TYPOGRAPHY_DISCOVERY",
  "DESIGN_PRINCIPLE",
]);

export const DEFAULT_VISUAL_LIMITATION_NOTE =
  "Metadata-only discovery: no rendered visual inspection was performed. Visual layout, spacing, color harmony, and contrast were not directly observed.";

function normalizeStringArray(value) {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => (typeof item === "string" ? item.trim() : ""))
    .filter((item) => item.length > 0);
}

function normalizeId(raw) {
  const cleaned = String(raw || "")
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^[^a-z0-9]+/, "")
    .replace(/-+$/, "");
  return cleaned || "principle-record";
}

/**
 * Cross-field invariants enforcing visual-inspection honesty and provenance clarity.
 * @param {unknown} data
 */
function validatePrincipleCrossFields(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) return [];
  const errors = [];

  if (data.visualInspectionPerformed === false) {
    if (
      typeof data.visualInspectionLimitation !== "string" ||
      data.visualInspectionLimitation.trim().length === 0
    ) {
      errors.push({
        instancePath: "/visualInspectionLimitation",
        keyword: "crossField",
        message:
          "visualInspectionLimitation must be a non-empty string when visualInspectionPerformed is false",
      });
    }
  }

  if (
    (data.utilizationStatus === "SELECTED" || data.utilizationStatus === "ADAPTATION_PLANNED") &&
    (!Array.isArray(data.adaptationNotes) || data.adaptationNotes.length === 0) &&
    (typeof data.selectionRationale !== "string" || data.selectionRationale.trim().length === 0)
  ) {
    // Advisory-safe: allow SELECTED without rationale only if adaptationNotes or selectionRationale exists
    // Keep strict only for ADAPTATION_PLANNED requiring at least one adaptation note
    if (data.utilizationStatus === "ADAPTATION_PLANNED") {
      errors.push({
        instancePath: "/adaptationNotes",
        keyword: "crossField",
        message: "ADAPTATION_PLANNED records must include at least one adaptation note",
      });
    }
  }

  return errors;
}

/**
 * Validate a design principle record against `design-principle.schema.json`
 * plus cross-field honesty invariants.
 *
 * @param {unknown} record
 * @returns {{ valid: boolean, errors: Array<{ instancePath: string, keyword: string, message: string }> }}
 */
export function validatePrincipleRecord(record) {
  const schema = loadSchema("design-principle");
  return validateWithSchema(schema, record, {
    crossFieldValidators: [validatePrincipleCrossFields],
  });
}

/**
 * Construct and validate a normalized Design Principle Record.
 *
 * @param {Record<string, any>} input
 * @returns {Record<string, any>}
 */
export function createPrincipleRecord(input = {}) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw validationFailure("Principle record input must be a plain object");
  }

  const visualInspectionPerformed = Boolean(input.visualInspectionPerformed === true);
  const visualInspectionLimitation = visualInspectionPerformed
    ? typeof input.visualInspectionLimitation === "string" && input.visualInspectionLimitation.trim()
      ? input.visualInspectionLimitation.trim()
      : null
    : typeof input.visualInspectionLimitation === "string" && input.visualInspectionLimitation.trim()
      ? input.visualInspectionLimitation.trim()
      : DEFAULT_VISUAL_LIMITATION_NOTE;

  const rawSource = input.source && typeof input.source === "object" ? input.source : {};
  const rawProv =
    input.provenanceSeparation && typeof input.provenanceSeparation === "object"
      ? input.provenanceSeparation
      : {};

  const record = {
    schemaVersion: "1.0.0",
    id: normalizeId(input.id || input.title),
    title: typeof input.title === "string" ? input.title.trim() : "",
    purpose: input.purpose || "DESIGN_PRINCIPLE",
    utilizationStatus: input.utilizationStatus || "DISCOVERED",
    source: {
      sourceId: normalizeId(rawSource.sourceId || "formforge-local-catalog"),
      sourceName:
        typeof rawSource.sourceName === "string" && rawSource.sourceName.trim()
          ? rawSource.sourceName.trim()
          : "Formforge Local Curated Catalog",
      category:
        typeof rawSource.category === "string" && rawSource.category.trim()
          ? rawSource.category.trim()
          : "patterns",
      canonicalUrl:
        typeof rawSource.canonicalUrl === "string" && rawSource.canonicalUrl.trim()
          ? rawSource.canonicalUrl.trim()
          : null,
      license:
        typeof rawSource.license === "string" && rawSource.license.trim()
          ? rawSource.license.trim()
          : null,
      retrievedAt:
        typeof rawSource.retrievedAt === "string" && rawSource.retrievedAt.trim()
          ? rawSource.retrievedAt.trim()
          : null,
    },
    provenanceSeparation: {
      directlyObserved: normalizeStringArray(rawProv.directlyObserved),
      retrievedMetadata: normalizeStringArray(rawProv.retrievedMetadata),
      agentInterpretation: normalizeStringArray(rawProv.agentInterpretation),
    },
    visualInspectionPerformed,
    visualInspectionLimitation,
    problemSolved: typeof input.problemSolved === "string" ? input.problemSolved.trim() : "",
    applicableRegisters: normalizeStringArray(input.applicableRegisters),
    whenAppropriate: normalizeStringArray(input.whenAppropriate),
    whenInappropriate: normalizeStringArray(input.whenInappropriate),
    adaptationNotes: normalizeStringArray(input.adaptationNotes),
    selectionRationale:
      typeof input.selectionRationale === "string" && input.selectionRationale.trim()
        ? input.selectionRationale.trim()
        : null,
  };

  if (input.designDimensions && typeof input.designDimensions === "object" && !Array.isArray(input.designDimensions)) {
    record.designDimensions = { ...input.designDimensions };
  }

  const check = validatePrincipleRecord(record);
  if (!check.valid) {
    const formatted = check.errors.map((e) => `${e.instancePath || "/"} ${e.message}`);
    throw validationFailure(`Invalid design principle record: ${formatted.join("; ")}`, {
      errors: check.errors,
    });
  }

  return record;
}

/**
 * Build a pre-implementation Reference Utilization Plan from principle records.
 *
 * @param {Array<Record<string, any>>} records
 */
export function buildReferenceUtilizationPlan(records = []) {
  if (!Array.isArray(records)) {
    throw validationFailure("buildReferenceUtilizationPlan expects an array of principle records");
  }

  const validated = [];
  const invalid = [];

  for (let i = 0; i < records.length; i += 1) {
    const rec = records[i];
    const check = validatePrincipleRecord(rec);
    if (check.valid) {
      validated.push(rec);
    } else {
      invalid.push({
        index: i,
        id: rec && typeof rec === "object" ? rec.id || null : null,
        errors: check.errors,
      });
    }
  }

  const countsByStatus = {
    DISCOVERED: 0,
    SELECTED: 0,
    ADAPTATION_PLANNED: 0,
    NOT_SELECTED: 0,
  };

  const groupedByStatus = {
    DISCOVERED: [],
    SELECTED: [],
    ADAPTATION_PLANNED: [],
    NOT_SELECTED: [],
  };

  let visuallyInspectedCount = 0;
  let metadataOnlyCount = 0;

  for (const rec of validated) {
    countsByStatus[rec.utilizationStatus] += 1;
    groupedByStatus[rec.utilizationStatus].push(rec.id);
    if (rec.visualInspectionPerformed) {
      visuallyInspectedCount += 1;
    } else {
      metadataOnlyCount += 1;
    }
  }

  const limitationNote =
    metadataOnlyCount > 0
      ? `${metadataOnlyCount} of ${validated.length} reference(s) rely on metadata-only discovery without rendered visual inspection.`
      : validated.length > 0
        ? "All referenced records include direct visual inspection."
        : "No references recorded.";

  return {
    schemaVersion: "1.0.0",
    stage: "pre-implementation",
    totalRecords: validated.length,
    invalidCount: invalid.length,
    invalidRecords: invalid,
    countsByStatus,
    groupedByStatus,
    visualInspectionSummary: {
      visuallyInspectedCount,
      metadataOnlyCount,
      limitationNote,
    },
    records: validated,
  };
}
