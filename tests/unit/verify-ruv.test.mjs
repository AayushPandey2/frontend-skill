import { test } from "node:test";
import assert from "node:assert/strict";

import { loadSchema, validateWithSchema } from "../../skills/formforge/scripts/lib/core/schema.mjs";
import { createPrincipleRecord } from "../../skills/formforge/scripts/lib/discover/principle-record.mjs";
import {
  RUV_CLASSIFICATIONS,
  comparePalettes,
  deltaE2000,
  deltaEOk,
  findConsecutiveWordOverlap,
  verifyReferenceUtilization,
} from "../../skills/formforge/scripts/lib/verify/ruv.mjs";

const issueSchema = loadSchema("issue");

function assertIssuesValid(issues) {
  for (const issue of issues) {
    const res = validateWithSchema(issueSchema, issue);
    assert.equal(res.valid, true, `Issue ${issue.id} failed schema validation: ${JSON.stringify(res.errors)}`);
  }
}

test("ruv: exports exact 5 canonical classifications", () => {
  assert.deepEqual(RUV_CLASSIFICATIONS, [
    "COLLECTED_ONLY",
    "DECISION_INFLUENCED",
    "MEANINGFULLY_ADAPTED",
    "MECHANICALLY_COPIED",
    "PRINCIPLE_IMPLEMENTED",
  ]);
});

test("ruv: small task with 0 external references passes cleanly", () => {
  const res = verifyReferenceUtilization({
    route: "/",
    direction: { selectedReferences: [] },
    visualManifest: { schemaVersion: "1.0.0", projectId: "demo", assets: [] },
    principleRecords: [],
  });

  assert.equal(res.ok, true);
  assert.equal(res.hardFailCount, 0);
  assert.equal(res.reviewSignalCount, 0);
  assert.equal(res.requiresMultimodalReview, false);
  assert.deepEqual(res.issues, []);
});

test("ruv: Delta-E_OK and Delta-E_2000 accurately measure color proximity", () => {
  // Identical colors -> 0
  assert.equal(deltaEOk("#2563eb", "#2563eb"), 0);
  assert.ok(deltaE2000("#2563eb", "#2563eb") < 1e-9);

  // Near-identical colors -> within calibrated thresholds
  const nearOk = deltaEOk("#2563eb", "#2664ec");
  const near2000 = deltaE2000("#2563eb", "#2664ec");
  assert.ok(nearOk < 0.03, `Expected Delta-E_OK < 0.03, got ${nearOk}`);
  assert.ok(near2000 < 3.0, `Expected Delta-E_2000 < 3.0, got ${near2000}`);

  // Distinct colors -> outside thresholds
  const farOk = deltaEOk("#2563eb", "#dc2626");
  const far2000 = deltaE2000("#2563eb", "#dc2626");
  assert.ok(farOk > 0.1, `Expected Delta-E_OK > 0.1, got ${farOk}`);
  assert.ok(far2000 > 20, `Expected Delta-E_2000 > 20, got ${far2000}`);

  // Neutral shared surface (#ffffff) must NOT trigger false positive when primary & accent differ
  const cmp = comparePalettes(
    { primary: "#2563eb", surface: "#ffffff", accent: "#f59e0b" },
    { primary: "#059669", surface: "#ffffff", accent: "#ec4899" },
  );
  assert.equal(cmp.similar, false);
});

test("ruv: Layer A hard fails on missing provenance, external hotlinks, and blocked-license sources", () => {
  const res = verifyReferenceUtilization({
    route: "/landing",
    viewport: { width: 1440, height: 900, label: "desktop-1440" },
    siteOrigin: "http://127.0.0.1:4321",
    visualManifest: {
      schemaVersion: "1.0.0",
      projectId: "bad-project",
      assets: [
        {
          id: "mystery-img",
          category: "image",
          role: "hero",
          localPath: "assets/mystery.png",
          source: { type: "external", sourceId: null, sourceUrl: null, assetUrl: null },
          license: { identifier: null, status: "UNVERIFIED", attributionRequired: false, attributionText: null },
        },
        {
          id: "undraw-hero",
          category: "illustration",
          role: "hero-art",
          localPath: "assets/undraw.svg",
          source: { type: "external", sourceId: "undraw", sourceUrl: "https://undraw.co/illustrations" },
          license: { identifier: "MIT", status: "VERIFIED", attributionRequired: false, attributionText: null },
        },
      ],
    },
    domImages: [
      { src: "https://cdn.example.com/hotlinked-photo.jpg", selector: "img.hero" },
      { src: "http://127.0.0.1:4321/assets/local.webp", selector: "img.local" },
    ],
    direction: {
      selectedReferences: [
        {
          id: "hover-dev",
          title: "Hover.dev Card",
          url: "https://www.hover.dev/components/cards",
          purpose: "CODE_REUSE",
          status: "SELECTED",
        },
      ],
    },
  });

  assert.equal(res.ok, false);
  assertIssuesValid(res.issues);
  const ruleIds = new Set(res.issues.map((i) => i.ruleId));
  assert.ok(ruleIds.has("RUV_MISSING_PROVENANCE"), "Expected RUV_MISSING_PROVENANCE");
  assert.ok(ruleIds.has("RUV_BLOCKED_LICENSE_SOURCE"), "Expected RUV_BLOCKED_LICENSE_SOURCE");
  assert.ok(ruleIds.has("RUV_EXTERNAL_HOTLINK"), "Expected RUV_EXTERNAL_HOTLINK");
});

test("ruv: calibrated similarity signals emit REVIEW_SIGNAL_SIMILARITY without hard-failing", () => {
  const rec = createPrincipleRecord({
    id: "pat-editorial-grid",
    title: "Editorial Grid Rhythm",
    purpose: "DESIGN_PRINCIPLE",
    utilizationStatus: "ADAPTATION_PLANNED",
    visualInspectionPerformed: false,
    problemSolved: "Creates crisp asymmetric editorial pacing.",
    applicableRegisters: ["editorial"],
    whenAppropriate: ["Editorial articles"],
    whenInappropriate: ["Dense tables"],
    adaptationNotes: ["Adapted to 12-column workspace grid with Brand Spine palette."],
    provenanceSeparation: {
      directlyObserved: [],
      retrievedMetadata: ["Local catalog pattern"],
      agentInterpretation: ["Useful grid rhythm principle"],
    },
  });

  const res = verifyReferenceUtilization({
    route: "/",
    direction: {
      selectedReferences: [
        {
          id: "pat-editorial-grid",
          title: "Editorial Grid Rhythm",
          url: "https://github.com/AayushPandey2/frontend-skill#pat-editorial-grid",
          purpose: "DESIGN_PRINCIPLE",
          status: "ADAPTATION_PLANNED",
          adaptationNotes: "Adapted column ratios to match project brand tokens.",
        },
      ],
    },
    principleRecords: [rec],
    referencePalette: { primary: "#1d4ed8", surface: "#f8fafc", accent: "#0ea5e9" },
    projectPalette: { primary: "#1e4fd9", surface: "#f8fafd", accent: "#0fa6ea" },
    referenceCopy: "Precision telemetry built for distributed engineering teams shipping critical infrastructure every single day.",
    projectCopy: "Discover precision telemetry built for distributed engineering teams shipping reliable systems.",
  });

  assert.equal(res.ok, true, "Similarity thresholds alone must NEVER trigger automatic hard failure");
  assert.equal(res.hardFailCount, 0);
  assert.equal(res.reviewSignalCount, 2);
  assert.equal(res.requiresMultimodalReview, true);
  assert.equal(res.classifications[0].classification, "PRINCIPLE_IMPLEMENTED");
  assertIssuesValid(res.issues);

  for (const sig of res.signals) {
    assert.equal(sig.code, "REVIEW_SIGNAL_SIMILARITY");
    assert.equal(sig.status, "REVIEW_SIGNAL");
    assert.equal(sig.requiresMultimodalReview, true);
  }
  for (const issue of res.issues) {
    assert.equal(issue.ruleId, "REVIEW_SIGNAL_SIMILARITY");
    assert.equal(issue.status, "REVIEW_SIGNAL");
    assert.equal(issue.target.requiresMultimodalReview, true);
  }
});

test("ruv: verbatim overlap requires >= 8 consecutive words and confirmed MECHANICALLY_COPIED fails", () => {
  const shortOverlap = findConsecutiveWordOverlap(
    "Build fast modern web applications with zero friction",
    "Build fast modern web apps with zero friction today",
    8,
  );
  assert.equal(shortOverlap.matched, false);

  const exact8 = findConsecutiveWordOverlap(
    "One two three four five six seven eight nine",
    "Zero one two three four five six seven eight ten",
    8,
  );
  assert.equal(exact8.matched, true);
  assert.equal(exact8.consecutiveWordCount, 8);

  const copiedRes = verifyReferenceUtilization({
    direction: {
      selectedReferences: [
        {
          id: "ref-copied",
          title: "Copied Site",
          url: "https://example.com/ref",
          purpose: "INSPIRATION",
          status: "SELECTED",
          classification: "MECHANICALLY_COPIED",
        },
      ],
    },
  });
  assert.equal(copiedRes.ok, false);
  assertIssuesValid(copiedRes.issues);
  assert.equal(copiedRes.issues[0].ruleId, "RUV_MECHANICALLY_COPIED");
});
