import { test } from "node:test";
import assert from "node:assert/strict";

import { loadSchema, validateWithSchema } from "../../skills/formforge/scripts/lib/core/schema.mjs";
import {
  UTILIZATION_STATUSES,
  DEFAULT_VISUAL_LIMITATION_NOTE,
  createPrincipleRecord,
  validatePrincipleRecord,
  buildReferenceUtilizationPlan,
} from "../../skills/formforge/scripts/lib/discover/principle-record.mjs";

test("design-principle.schema.json uses only lib/core/schema.mjs supported keywords", () => {
  const schema = loadSchema("design-principle");
  assert.equal(schema.title, "FormforgeDesignPrincipleRecord");

  const valid = createPrincipleRecord({
    id: "pat-editorial-hero-composition",
    title: "Editorial Hero Composition",
    purpose: "DESIGN_PRINCIPLE",
    utilizationStatus: "SELECTED",
    source: {
      sourceId: "formforge-local-catalog",
      sourceName: "Formforge Local Curated Catalog",
      category: "patterns",
      canonicalUrl: "https://github.com/AayushPandey2/frontend-skill#pat-editorial-hero-composition",
      license: "MIT",
      retrievedAt: "2026-12-17T00:00:00Z",
    },
    provenanceSeparation: {
      directlyObserved: [],
      retrievedMetadata: ["Title and adaptation guidance loaded from local compositional pattern catalog."],
      agentInterpretation: ["Suitable for editorial launch hero with 16ch headline measure."],
    },
    visualInspectionPerformed: false,
    problemSolved: "Establishes immediate narrative authority without cluttered banners.",
    applicableRegisters: ["editorial", "immersive"],
    designDimensions: {
      density: "airy",
      editorialCharacter: "high",
      motionIntensity: "tier-1",
    },
    whenAppropriate: ["Editorial publications and narrative product launches."],
    whenInappropriate: ["Dense operational monitoring consoles."],
    adaptationNotes: ["Constrain headline measure to 16ch and stack cleanly below 768px."],
    selectionRationale: "Directly matches editorial launch direction.",
  });

  const schemaCheck = validateWithSchema(schema, valid);
  assert.equal(schemaCheck.valid, true, JSON.stringify(schemaCheck.errors));
  assert.equal(valid.visualInspectionPerformed, false);
  assert.equal(valid.visualInspectionLimitation, DEFAULT_VISUAL_LIMITATION_NOTE);
});

test("validatePrincipleRecord enforces visualInspectionLimitation when visualInspectionPerformed is false", () => {
  const rec = createPrincipleRecord({
    id: "ref-codrops-grid",
    title: "Codrops Editorial Grid",
    purpose: "INSPIRATION",
    utilizationStatus: "DISCOVERED",
    visualInspectionPerformed: false,
    problemSolved: "Demonstrates asymmetric magazine rhythm.",
    applicableRegisters: ["editorial"],
    whenAppropriate: ["Editorial landing pages"],
    whenInappropriate: ["Dense tables"],
    provenanceSeparation: {
      directlyObserved: [],
      retrievedMetadata: ["RSS title and link from Codrops feed."],
      agentInterpretation: ["Potential asymmetric grid inspiration."],
    },
  });

  // Clearing limitation while visualInspectionPerformed=false must fail validation
  const mutated = { ...rec, visualInspectionLimitation: null };
  const check = validatePrincipleRecord(mutated);
  assert.equal(check.valid, false);
  assert.ok(check.errors.some((e) => e.instancePath === "/visualInspectionLimitation"));

  // Marking visualInspectionPerformed=true allows null limitation
  const inspected = { ...rec, visualInspectionPerformed: true, visualInspectionLimitation: null };
  assert.equal(validatePrincipleRecord(inspected).valid, true);
});

test("UTILIZATION_STATUSES and buildReferenceUtilizationPlan track pre-implementation states accurately", () => {
  assert.deepEqual(UTILIZATION_STATUSES, [
    "DISCOVERED",
    "SELECTED",
    "ADAPTATION_PLANNED",
    "NOT_SELECTED",
  ]);

  const records = [
    createPrincipleRecord({
      id: "rec-1",
      title: "Dense Operational Workspace",
      utilizationStatus: "ADAPTATION_PLANNED",
      visualInspectionPerformed: false,
      problemSolved: "High-density triage ergonomics.",
      applicableRegisters: ["operational"],
      whenAppropriate: ["Ops consoles"],
      whenInappropriate: ["Marketing sites"],
      adaptationNotes: ["Apply tabular-nums and 1px hairline dividers."],
      provenanceSeparation: {
        directlyObserved: [],
        retrievedMetadata: ["Catalog pattern pat-dense-operational-workspace"],
        agentInterpretation: ["Fits incident triage queue."],
      },
    }),
    createPrincipleRecord({
      id: "rec-2",
      title: "Split-View Application",
      utilizationStatus: "SELECTED",
      visualInspectionPerformed: true,
      problemSolved: "Master-detail workflow without context loss.",
      applicableRegisters: ["operational"],
      whenAppropriate: ["Inbox and issue trackers"],
      whenInappropriate: ["Landing pages"],
      selectionRationale: "Directly inspected reference layout.",
      provenanceSeparation: {
        directlyObserved: ["Verified 320px list pane + fluid detail pane in rendered reference."],
        retrievedMetadata: ["Catalog pattern pat-split-view-application"],
        agentInterpretation: ["Good fit for ticket triage."],
      },
    }),
    createPrincipleRecord({
      id: "rec-3",
      title: "Media-Led Storytelling",
      utilizationStatus: "NOT_SELECTED",
      visualInspectionPerformed: false,
      problemSolved: "Full-bleed visual chapters.",
      applicableRegisters: ["immersive"],
      whenAppropriate: ["Portfolios"],
      whenInappropriate: ["Operational dashboards"],
      selectionRationale: "Wrong register for operational console.",
      provenanceSeparation: {
        directlyObserved: [],
        retrievedMetadata: ["Catalog pattern pat-media-led-storytelling"],
        agentInterpretation: ["Excluded due to register mismatch."],
      },
    }),
    createPrincipleRecord({
      id: "rec-4",
      title: "Navigation Composition",
      utilizationStatus: "DISCOVERED",
      visualInspectionPerformed: false,
      problemSolved: "Context-calibrated wayfinding.",
      applicableRegisters: ["operational", "documentation"],
      whenAppropriate: ["Multi-view apps"],
      whenInappropriate: ["Single-step checkout"],
      provenanceSeparation: {
        directlyObserved: [],
        retrievedMetadata: ["Catalog pattern pat-navigation-composition"],
        agentInterpretation: ["Candidate for sidebar rail."],
      },
    }),
  ];

  const plan = buildReferenceUtilizationPlan(records);
  assert.equal(plan.stage, "pre-implementation");
  assert.equal(plan.totalRecords, 4);
  assert.equal(plan.invalidCount, 0);
  assert.deepEqual(plan.countsByStatus, {
    DISCOVERED: 1,
    SELECTED: 1,
    ADAPTATION_PLANNED: 1,
    NOT_SELECTED: 1,
  });
  assert.equal(plan.visualInspectionSummary.visuallyInspectedCount, 1);
  assert.equal(plan.visualInspectionSummary.metadataOnlyCount, 3);
  assert.match(plan.visualInspectionSummary.limitationNote, /3 of 4/);
});
