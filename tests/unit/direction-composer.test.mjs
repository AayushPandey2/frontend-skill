import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  DESIGN_DIMENSIONS,
  EXPLORATION_SCOPES,
  composeDirection,
  normalizeRouterDimensionDefaults,
  resolveEffectiveDimensions,
  runDirectionCommand,
  validateDirection,
} from "../../skills/formforge/scripts/lib/direction/composer.mjs";
import { loadSchema, validateEnvelope, validateSchema } from "../../skills/formforge/scripts/lib/core/schema.mjs";
import { SKILL_ROOT } from "../../skills/formforge/scripts/lib/core/paths.mjs";

function makeTempProject(prefix = "ff-dir-test-") {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function makeBrandSpine(overrides = {}) {
  return {
    identity: "Northstar Atelier — Precision digital craft",
    audience: "Technical buyers, founders, and design-literate operators",
    attributes: ["authoritative", "crisp", "measured"],
    creativeConcept: "Swiss architectural clarity with tactile surface separation",
    visualPrinciples: [
      "Hierarchy through typographic scale and alignment before color",
      "Strict spatial rhythm on an 8px baseline",
    ],
    typography: {
      display: "Instrument Serif",
      body: "Inter",
      mono: "JetBrains Mono",
    },
    color: {
      strategy: "Warm neutral canvas with deep ink and restrained cobalt signal",
      primary: "#1d4ed8",
      neutral: "#f8f7f4",
      preserveExisting: false,
      existingBrandColors: [],
    },
    geometry: "crisp 4px corners with 1px hairline borders",
    imagery: "high-contrast architectural photography and crisp product screenshots",
    motion: "restrained micro-interactions under 180ms",
    ...overrides,
  };
}

function makeThreeDistinctConcepts() {
  return [
    {
      id: "concept-editorial",
      name: "Editorial Folio",
      summary: "Asymmetric editorial grid with generous whitespace and framed plates",
      creativeRationale: "Elevates narrative authority and long-form comprehension.",
      structuralProfile: {
        primaryLayoutStrategy: "asymmetric editorial grid with sticky left rail",
        sectionSequencing: "manifesto hero -> narrative chapters -> proof ledger -> cta",
        informationHierarchy: "monumental serif headlines with understated captions",
        navigationStrategy: "top header navigation with minimal index drawer",
        mediaPlacement: "framed imagery plates interleaved with text",
        typographicHierarchy: "high-contrast serif display paired with neo-grotesque body",
        componentComposition: "hairline ruled bands and borderless editorial cards",
        responsiveBehavior: "collapses to single column vertical stack on mobile",
        interactionArchitecture: "direct links with hover plate reveals",
        motionPhilosophy: "subtle micro-interactions on hover and focus",
      },
    },
    {
      id: "concept-workbench",
      name: "Operational Workbench",
      summary: "Multi-pane workspace shell optimized for rapid scanning and keyboard control",
      creativeRationale: "Maximizes throughput for dense operational workflows.",
      structuralProfile: {
        primaryLayoutStrategy: "multi-pane app shell with resizable inspector panel",
        sectionSequencing: "kpi strip -> filter bar -> live data table -> detail drawer",
        informationHierarchy: "compact tabular numerals with status pills and metrics",
        navigationStrategy: "left sidebar navigation with command palette quick switcher",
        mediaPlacement: "data visualization sparklines and compact inline charts",
        typographicHierarchy: "geometric sans headers with monospace data tables",
        componentComposition: "dense tabular rows, split toolbar, and slide-over drawers",
        responsiveBehavior: "collapsible panels and drawer on mobile with priority-plus table",
        interactionArchitecture: "keyboard shortcuts, multi-select bulk actions, inline editing",
        motionPhilosophy: "zero motion instant state changes",
      },
    },
    {
      id: "concept-pavilion",
      name: "Immersive Pavilion",
      summary: "Full-bleed visual showcase with scroll-linked chapter progression",
      creativeRationale: "Creates memorable atmospheric impact for brand storytelling.",
      structuralProfile: {
        primaryLayoutStrategy: "full-bleed horizontal scroll filmstrip with chapter markers",
        sectionSequencing: "ambient opening -> spatial chapters -> visual archive -> credits",
        informationHierarchy: "visual-first full viewport scenes with floating chapter numbers",
        navigationStrategy: "minimal floating pill nav with chapter scrubber",
        mediaPlacement: "immersive hero media and edge-to-edge photography",
        typographicHierarchy: "oversized display numerals paired with wide-tracked captions",
        componentComposition: "floating translucent HUD pills and full-viewport slides",
        responsiveBehavior: "touch swipe chapters with bottom tab bar on mobile",
        interactionArchitecture: "scroll-linked chapter scrubbing and drag gallery",
        motionPhilosophy: "scroll-driven choreographed reveals with parallax depth",
      },
    },
  ];
}

function makeValidManifest(overrides = {}) {
  const concepts = overrides.candidateConcepts ?? makeThreeDistinctConcepts();
  const base = {
    schemaVersion: "1.0.0",
    projectIdentity: {
      name: "Northstar Cloud",
      domain: "b2b-saas",
      productType: "SaaS Platform",
      primaryRegister: "product-led",
    },
    explorationScope: "greenfield",
    budgetMode: "standard",
    brandSpine: makeBrandSpine(),
    baseDimensions: {
      density: "balanced",
      editorialCharacter: "medium",
      immersion: "functional",
      expressiveness: "restrained",
      operationalEfficiency: "standard",
      geometryRegime: "crisp",
      mediaProminence: "balanced",
      motionIntensity: "tier-1",
    },
    candidateConcepts: concepts,
    selectedConceptId: "concept-editorial",
    selectionRationale: "Best balances narrative persuasion with structured product clarity.",
    rejectedDirections: [
      { conceptId: "concept-workbench", reason: "Too dense for top-of-funnel acquisition." },
      { conceptId: "concept-pavilion", reason: "Over-indexes on atmospheric motion for B2B buyers." },
    ],
    selectedReferences: [
      {
        id: "ref-01",
        title: "Swiss Grid Editorial Reference",
        purpose: "DESIGN_PRINCIPLE",
        status: "ADAPTATION_PLANNED",
      },
    ],
    preservationConstraints: [],
    verificationIntentions: ["Verify contrast >= 4.5:1 across all surfaces"],
  };
  return { ...base, ...overrides };
}

test("design-direction.schema.json loads cleanly under constrained core/schema.mjs validator", () => {
  const schema = loadSchema("design-direction");
  assert.equal(schema.type, "object");
  const check = validateSchema("design-direction", makeValidManifest());
  assert.equal(check.valid, true, JSON.stringify(check.errors));
  assert.equal(Object.keys(DESIGN_DIMENSIONS).length, 8);
  assert.equal(EXPLORATION_SCOPES.length, 7);
});

test("all 12 Section 75 creative direction scenarios compose and validate cleanly", () => {
  const scenarios = [
    {
      name: "1. SaaS",
      projectIdentity: { name: "PulseOps SaaS", productType: "B2B SaaS", primaryRegister: "product-led" },
      baseDimensions: {
        density: "balanced", editorialCharacter: "medium", immersion: "functional",
        expressiveness: "restrained", operationalEfficiency: "standard", geometryRegime: "crisp",
        mediaProminence: "balanced", motionIntensity: "tier-1",
      },
    },
    {
      name: "2. Luxury Ecommerce",
      projectIdentity: { name: "Maison Verre", productType: "Luxury Ecommerce", primaryRegister: "editorial" },
      baseDimensions: {
        density: "airy", editorialCharacter: "high", immersion: "atmospheric",
        expressiveness: "editorial", operationalEfficiency: "standard", geometryRegime: "sharp",
        mediaProminence: "media-first", motionIntensity: "tier-2",
      },
    },
    {
      name: "3. Financial Dashboard",
      projectIdentity: { name: "Meridian Desk", productType: "Financial Terminal", primaryRegister: "operational" },
      baseDimensions: {
        density: "dense", editorialCharacter: "low", immersion: "functional",
        expressiveness: "restrained", operationalEfficiency: "mission-critical", geometryRegime: "sharp",
        mediaProminence: "text-first", motionIntensity: "tier-0",
      },
    },
    {
      name: "4. Creative Studio",
      projectIdentity: { name: "Kinetik Studio", productType: "Creative Agency", primaryRegister: "immersive" },
      baseDimensions: {
        density: "airy", editorialCharacter: "high", immersion: "cinematic",
        expressiveness: "experimental", operationalEfficiency: "low", geometryRegime: "organic",
        mediaProminence: "media-first", motionIntensity: "tier-3",
      },
    },
    {
      name: "5. Architecture Portfolio",
      projectIdentity: { name: "Sato Architects", productType: "Architecture Portfolio", primaryRegister: "editorial" },
      baseDimensions: {
        density: "airy", editorialCharacter: "high", immersion: "atmospheric",
        expressiveness: "editorial", operationalEfficiency: "low", geometryRegime: "sharp",
        mediaProminence: "media-first", motionIntensity: "tier-1",
      },
    },
    {
      name: "6. Photography Portfolio",
      projectIdentity: { name: "Lumen Frames", productType: "Photography Portfolio", primaryRegister: "immersive" },
      baseDimensions: {
        density: "airy", editorialCharacter: "medium", immersion: "cinematic",
        expressiveness: "editorial", operationalEfficiency: "low", geometryRegime: "sharp",
        mediaProminence: "media-first", motionIntensity: "tier-2",
      },
    },
    {
      name: "7. Editorial Magazine",
      projectIdentity: { name: "The Dispatch", productType: "Digital Magazine", primaryRegister: "editorial" },
      baseDimensions: {
        density: "balanced", editorialCharacter: "high", immersion: "functional",
        expressiveness: "editorial", operationalEfficiency: "standard", geometryRegime: "sharp",
        mediaProminence: "balanced", motionIntensity: "tier-1",
      },
    },
    {
      name: "8. Developer Docs",
      projectIdentity: { name: "Helios SDK Docs", productType: "Developer Documentation", primaryRegister: "documentation" },
      baseDimensions: {
        density: "dense", editorialCharacter: "low", immersion: "functional",
        expressiveness: "restrained", operationalEfficiency: "mission-critical", geometryRegime: "crisp",
        mediaProminence: "text-first", motionIntensity: "tier-0",
      },
    },
    {
      name: "9. Educational Platform",
      projectIdentity: { name: "Foundry Academy", productType: "Learning Platform", primaryRegister: "product-led" },
      baseDimensions: {
        density: "balanced", editorialCharacter: "medium", immersion: "functional",
        expressiveness: "restrained", operationalEfficiency: "standard", geometryRegime: "soft",
        mediaProminence: "balanced", motionIntensity: "tier-1",
      },
    },
    {
      name: "10. Hospitality",
      projectIdentity: { name: "Casa Solis Hotel", productType: "Boutique Hospitality", primaryRegister: "immersive" },
      baseDimensions: {
        density: "airy", editorialCharacter: "high", immersion: "atmospheric",
        expressiveness: "editorial", operationalEfficiency: "standard", geometryRegime: "soft",
        mediaProminence: "media-first", motionIntensity: "tier-2",
      },
    },
    {
      name: "11. Hybrid Marketing + App",
      projectIdentity: { name: "Stratos Suite", productType: "Hybrid Marketing + Web App", primaryRegister: "product-led" },
      baseDimensions: {
        density: "balanced", editorialCharacter: "medium", immersion: "functional",
        expressiveness: "restrained", operationalEfficiency: "standard", geometryRegime: "crisp",
        mediaProminence: "balanced", motionIntensity: "tier-1",
      },
      routeOverrides: {
        "/": {
          register: "editorial",
          dimensions: { density: "airy", immersion: "atmospheric", motionIntensity: "tier-2" },
        },
        "/dashboard": {
          register: "operational",
          dimensions: { density: "dense", operationalEfficiency: "mission-critical", motionIntensity: "tier-0" },
        },
      },
      sectionOverrides: {
        "/#hero": { dimensions: { mediaProminence: "media-first", expressiveness: "editorial" } },
        "/dashboard#transactions": { dimensions: { mediaProminence: "text-first" } },
      },
    },
    {
      name: "12. Incremental Refinement",
      projectIdentity: { name: "Legacy Portal", productType: "Existing Web App", primaryRegister: "operational" },
      explorationScope: "incremental",
      candidateConcepts: [],
      selectedConceptId: null,
      rejectedDirections: [],
      baseDimensions: {
        density: "balanced", editorialCharacter: "low", immersion: "functional",
        expressiveness: "restrained", operationalEfficiency: "standard", geometryRegime: "crisp",
        mediaProminence: "text-first", motionIntensity: "tier-0",
      },
    },
  ];

  for (const sc of scenarios) {
    const input = makeValidManifest({
      projectIdentity: sc.projectIdentity,
      baseDimensions: sc.baseDimensions,
      ...(sc.explorationScope ? { explorationScope: sc.explorationScope } : {}),
      ...(sc.candidateConcepts !== undefined ? { candidateConcepts: sc.candidateConcepts } : {}),
      ...(sc.selectedConceptId !== undefined ? { selectedConceptId: sc.selectedConceptId } : {}),
      ...(sc.rejectedDirections !== undefined ? { rejectedDirections: sc.rejectedDirections } : {}),
      ...(sc.routeOverrides ? { routeOverrides: sc.routeOverrides } : {}),
      ...(sc.sectionOverrides ? { sectionOverrides: sc.sectionOverrides } : {}),
    });

    const composed = composeDirection(input);
    assert.equal(composed.valid, true, `Scenario "${sc.name}" failed: ${JSON.stringify(composed.errors)}`);
    assert.equal(composed.warnings.length, 0, `Scenario "${sc.name}" had unexpected warnings: ${JSON.stringify(composed.warnings)}`);
  }
});

test("6-level inheritance precedence resolves accurately and preserves provenance", () => {
  const manifest = makeValidManifest({
    routerDefaults: {
      density: "balanced",
      motionIntensity: "tier-2",
      geometryRegime: "soft",
    },
    baseDimensions: {
      density: "airy",
      editorialCharacter: "medium",
      immersion: "functional",
      expressiveness: "restrained",
      operationalEfficiency: "standard",
      geometryRegime: "crisp",
      mediaProminence: "balanced",
      motionIntensity: "tier-1",
    },
    routeOverrides: {
      "/dashboard": {
        dimensions: {
          density: "dense",
          operationalEfficiency: "mission-critical",
        },
        accessibilityDimensions: {
          motionIntensity: "tier-0",
        },
      },
    },
    sectionOverrides: {
      "/dashboard#transactions": {
        dimensions: {
          mediaProminence: "text-first",
          motionIntensity: "tier-2", // Overridden by level 2 accessibilityDimensions!
        },
      },
    },
    userConstraints: {
      requiredDimensions: {
        geometryRegime: "sharp", // Level 1 user constraint beats everything!
      },
    },
  });

  const resolved = resolveEffectiveDimensions(manifest, "/dashboard#transactions");
  assert.equal(resolved.effective.geometryRegime, "sharp");
  assert.equal(resolved.provenance.geometryRegime.source, "user-constraint");
  assert.equal(resolved.provenance.geometryRegime.priority, 1);

  assert.equal(resolved.effective.motionIntensity, "tier-0");
  assert.equal(resolved.provenance.motionIntensity.source, "accessibility-functional");
  assert.equal(resolved.provenance.motionIntensity.priority, 2);

  assert.equal(resolved.effective.mediaProminence, "text-first");
  assert.equal(resolved.provenance.mediaProminence.source, "section-override");
  assert.equal(resolved.provenance.mediaProminence.priority, 3);

  assert.equal(resolved.effective.density, "dense");
  assert.equal(resolved.provenance.density.source, "route-override");
  assert.equal(resolved.provenance.density.priority, 4);

  assert.equal(resolved.effective.editorialCharacter, "medium");
  assert.equal(resolved.provenance.editorialCharacter.source, "base-dimension");
  assert.equal(resolved.provenance.editorialCharacter.priority, 5);
});

test("Section 76 failure modes: unknown dimension, invalid value, missing Brand Spine", () => {
  // Unknown dimension + invalid value
  const badDims = makeValidManifest({
    baseDimensions: {
      ...makeValidManifest().baseDimensions,
      density: "ultra-dense",
      unknownVibe: "vaporwave",
    },
  });
  const res1 = validateDirection(badDims);
  assert.equal(res1.valid, false);
  assert.ok(res1.errors.some((e) => e.code === "INVALID_DIMENSION_VALUE"));
  assert.ok(res1.errors.some((e) => e.code === "UNKNOWN_DIMENSION"));

  // Missing Brand Spine fields
  const noSpine = makeValidManifest({ brandSpine: { identity: "Only Identity" } });
  const res2 = validateDirection(noSpine);
  assert.equal(res2.valid, false);
  assert.ok(res2.errors.some((e) => e.code === "MISSING_BRAND_SPINE_FIELD"));
});

test("Section 76 failure modes: missing/invalid selectedConceptId, duplicate IDs, missing rejection rationale", () => {
  // Missing selectedConceptId
  const missingSel = makeValidManifest({ selectedConceptId: null });
  const r1 = validateDirection(missingSel);
  assert.equal(r1.valid, false);
  assert.ok(r1.errors.some((e) => e.code === "MISSING_SELECTED_CONCEPT"));

  // Invalid selectedConceptId
  const invalidSel = makeValidManifest({ selectedConceptId: "non-existent" });
  const r2 = validateDirection(invalidSel);
  assert.equal(r2.valid, false);
  assert.ok(r2.errors.some((e) => e.code === "INVALID_SELECTED_CONCEPT_ID"));

  // Duplicate concept IDs
  const concepts = makeThreeDistinctConcepts();
  concepts[1].id = concepts[0].id;
  const dupIds = makeValidManifest({ candidateConcepts: concepts });
  const r3 = validateDirection(dupIds);
  assert.equal(r3.valid, false);
  assert.ok(r3.errors.some((e) => e.code === "DUPLICATE_CONCEPT_ID"));

  // Missing rejection rationale on greenfield
  const missingRej = makeValidManifest({
    rejectedDirections: [{ conceptId: "concept-workbench", reason: "Too dense" }],
  });
  const r4 = validateDirection(missingRej);
  assert.equal(r4.valid, false);
  assert.ok(r4.errors.some((e) => e.code === "MISSING_REJECTION_RATIONALE" && e.conceptId === "concept-pavilion"));
});

test("Section 76 failure modes: contradictory motion prohibition & protected brand color violations", () => {
  // Motion prohibition conflict on section override
  const motionConflict = makeValidManifest({
    userConstraints: { prohibitMotion: true },
    baseDimensions: { ...makeValidManifest().baseDimensions, motionIntensity: "tier-0" },
    sectionOverrides: {
      "/#hero": { dimensions: { motionIntensity: "tier-2" } },
    },
  });
  const r1 = validateDirection(motionConflict);
  assert.equal(r1.valid, false);
  assert.ok(r1.errors.some((e) => e.code === "MOTION_PROHIBITION_CONFLICT"));

  // Protected brand color violation (preserveExisting=true without redesign authorization)
  const brandConflict = makeValidManifest({
    brandSpine: makeBrandSpine({
      color: {
        strategy: "Replace existing brand entirely",
        primary: "#9333ea",
        existingBrandColors: ["#0f4c81", "#e63946"],
        preserveExisting: true,
      },
    }),
  });
  const r2 = validateDirection(brandConflict);
  assert.equal(r2.valid, false);
  assert.ok(r2.errors.some((e) => e.code === "PROTECTED_BRAND_COLOR_VIOLATION"));

  // Authorized redesign clears the violation
  const brandAuthorized = makeValidManifest({
    userConstraints: { allowBrandRedesign: true },
    brandSpine: makeBrandSpine({
      color: {
        strategy: "Authorized rebrand",
        primary: "#9333ea",
        existingBrandColors: ["#0f4c81"],
        preserveExisting: true,
      },
    }),
  });
  const r3 = validateDirection(brandAuthorized);
  assert.equal(r3.valid, true, JSON.stringify(r3.errors));
});

test("Section 76 failure modes: invalid routes, duplicate normalized routes, invalid sections", () => {
  const badRoutes = makeValidManifest({
    routeOverrides: {
      "dashboard": { dimensions: { density: "dense" } }, // missing leading /
      "/bad route": { dimensions: { density: "dense" } }, // whitespace
      "/settings": { dimensions: { density: "dense" } },
      "/settings/": { dimensions: { density: "airy" } }, // duplicate normalized
    },
    sectionOverrides: {
      "no-route-hash": { dimensions: { density: "airy" } },
      "/#bad section": { dimensions: { density: "airy" } },
    },
  });

  const res = validateDirection(badRoutes);
  assert.equal(res.valid, false);
  assert.ok(res.errors.some((e) => e.code === "INVALID_ROUTE_IDENTITY"));
  assert.ok(res.errors.some((e) => e.code === "DUPLICATE_ROUTE_OVERRIDE"));
  assert.ok(res.errors.some((e) => e.code === "INVALID_SECTION_IDENTITY"));
});

test("contextual coherence warnings emit DIRECTION_COHERENCE_WARNING without failing validation", () => {
  const warningManifest = makeValidManifest({
    projectIdentity: {
      name: "Docs & Ops",
      primaryRegister: "documentation",
    },
    baseDimensions: {
      density: "dense",
      editorialCharacter: "low",
      immersion: "cinematic", // docs + cinematic -> warning
      expressiveness: "experimental", // mission-critical + experimental -> warning
      operationalEfficiency: "mission-critical",
      geometryRegime: "crisp",
      mediaProminence: "media-first", // dense + media-first -> warning
      motionIntensity: "tier-3",
    },
  });

  const res = validateDirection(warningManifest);
  assert.equal(res.valid, true, JSON.stringify(res.errors));
  assert.equal(res.warnings.length, 3);
  for (const w of res.warnings) {
    assert.equal(w.code, "DIRECTION_COHERENCE_WARNING");
    assert.equal(w.severity, "WARNING");
  }
});

test("existing-brand preservation attaches extractedDesign provenance without mutating observed facts", () => {
  const extractedDesign = Object.freeze({
    extractedAt: "2026-12-17T00:00:00.000Z",
    projectRoot: "/tmp/acme",
    observedColors: Object.freeze(["#0f4c81", "#f4f1ea"]),
    observedFonts: Object.freeze(["IBM Plex Sans", "IBM Plex Mono"]),
  });

  const input = makeValidManifest({
    explorationScope: "incremental",
    candidateConcepts: [],
    selectedConceptId: null,
    rejectedDirections: [],
    brandSpine: makeBrandSpine({
      color: {
        strategy: "Preserve Acme navy",
        primary: "#0f4c81",
        preserveExisting: true,
        existingBrandColors: [],
      },
    }),
  });

  const composed = composeDirection(input, { extractedDesign });
  assert.equal(composed.valid, true, JSON.stringify(composed.errors));
  assert.equal(composed.manifest.existingDesignProvenance.preservedObservedFacts, true);
  assert.deepEqual(composed.manifest.existingDesignProvenance.observedColors, ["#0f4c81", "#f4f1ea"]);
  assert.deepEqual(composed.manifest.existingDesignProvenance.observedFonts, ["IBM Plex Sans", "IBM Plex Mono"]);
  assert.deepEqual(composed.manifest.brandSpine.color.existingBrandColors, ["#0f4c81", "#f4f1ea"]);
});

test("CLI runDirectionCommand supports --help, compose, validate (zero writes), diverge, and boundary protection", async () => {
  const projectDir = makeTempProject();
  try {
    // 1. --help
    const helpRes = await runDirectionCommand(["--help"]);
    assert.equal(helpRes.exitCode, 0);
    assert.equal(validateEnvelope(helpRes.envelope).valid, true);
    assert.deepEqual(helpRes.envelope.data.subcommands, ["compose", "validate", "diverge"]);

    // 2. Unknown subcommand -> BAD_ARGS (2)
    const badSub = await runDirectionCommand(["unknown-sub"]);
    assert.equal(badSub.exitCode, 2);
    assert.equal(validateEnvelope(badSub.envelope).valid, true);

    // Prepare valid input file inside project
    const inputPath = path.join(projectDir, "direction-input.json");
    fs.writeFileSync(inputPath, JSON.stringify(makeValidManifest(), null, 2));

    // 3. validate performs ZERO writes
    const beforeFiles = fs.readdirSync(projectDir).sort();
    const valRes = await runDirectionCommand(["validate", "--input", inputPath, "--project", projectDir, "--json"]);
    const afterFiles = fs.readdirSync(projectDir).sort();
    assert.equal(valRes.exitCode, 0);
    assert.equal(valRes.envelope.ok, true);
    assert.equal(valRes.envelope.offloaded, false);
    assert.equal(validateEnvelope(valRes.envelope).valid, true);
    assert.deepEqual(afterFiles, beforeFiles);
    assert.equal(fs.existsSync(path.join(projectDir, ".formforge")), false);

    // 4. compose writes atomically to <project>/.formforge/design-direction.json
    const compRes = await runDirectionCommand(["compose", "--input", inputPath, "--project", projectDir, "--json"]);
    assert.equal(compRes.exitCode, 0);
    assert.equal(compRes.envelope.ok, true);
    assert.equal(validateEnvelope(compRes.envelope).valid, true);
    const writtenPath = path.join(projectDir, ".formforge", "design-direction.json");
    assert.equal(fs.existsSync(writtenPath), true);
    const persisted = JSON.parse(fs.readFileSync(writtenPath, "utf8"));
    assert.equal(persisted.selectedConceptId, "concept-editorial");

    // 5. compose refuses writing inside SKILL_ROOT (exitCode 3)
    const badOut = path.join(SKILL_ROOT, "illegal-direction.json");
    const skillBlock = await runDirectionCommand([
      "compose",
      "--input",
      inputPath,
      "--project",
      projectDir,
      "--out",
      badOut,
    ]);
    assert.equal(skillBlock.exitCode, 3);
    assert.equal(skillBlock.envelope.ok, false);
    assert.equal(fs.existsSync(badOut), false);

    // 6. diverge PASS (exitCode 0)
    const divPass = await runDirectionCommand(["diverge", "--input", inputPath, "--project", projectDir]);
    assert.equal(divPass.exitCode, 0);
    assert.equal(divPass.envelope.data.status, "PASS");
    assert.equal(validateEnvelope(divPass.envelope).valid, true);

    // 7. diverge SHALLOW_COLOR_CLONE (exitCode 1)
    const cloneInputPath = path.join(projectDir, "clone-input.json");
    const baseStruct = makeThreeDistinctConcepts()[0].structuralProfile;
    fs.writeFileSync(
      cloneInputPath,
      JSON.stringify({
        scope: "greenfield",
        budgetMode: "standard",
        candidates: [
          { id: "a", name: "A", palette: { primary: "#111" }, structuralProfile: baseStruct },
          { id: "b", name: "B", palette: { primary: "#222" }, structuralProfile: baseStruct },
          { id: "c", name: "C", palette: { primary: "#333" }, structuralProfile: baseStruct },
        ],
      }),
    );
    const divFail = await runDirectionCommand(["diverge", "--input", cloneInputPath, "--project", projectDir]);
    assert.equal(divFail.exitCode, 1);
    assert.equal(divFail.envelope.ok, false);
    assert.equal(divFail.envelope.data.status, "SHALLOW_COLOR_CLONE");
    assert.equal(divFail.envelope.data.code, "SHALLOW_COLOR_CLONE");
    assert.equal(validateEnvelope(divFail.envelope).valid, true);
  } finally {
    fs.rmSync(projectDir, { recursive: true, force: true });
  }
});

test("ALPHA3-V1-001 regression: alpha.2 routing.json routerDefaults normalize cleanly into alpha.3 dimensions", () => {
  const alpha2Priors = {
    density: "compact",
    editorialCharacter: "literary",
    immersion: "full-bleed",
    expressiveness: "avant-garde",
    operationalEfficiency: "high",
    geometryRegime: "sharp",
    mediaProminence: "hero-dominant",
    motionIntensity: "choreographed",
  };
  const normalized = normalizeRouterDimensionDefaults(alpha2Priors);
  assert.deepEqual(normalized, {
    density: "dense",
    editorialCharacter: "high",
    immersion: "cinematic",
    expressiveness: "experimental",
    operationalEfficiency: "mission-critical",
    geometryRegime: "sharp",
    mediaProminence: "media-first",
    motionIntensity: "tier-3",
  });

  // Also works when routerDefaults are passed into composeDirection and validateDirection
  const baseManifest = {
    schemaVersion: "1.0.0",
    projectIdentity: { name: "Router Compat App", domain: "B2B SaaS" },
    explorationScope: "feature-addition",
    budgetMode: "standard",
    brandSpine: makeBrandSpine(),
    routerDefaults: {
      density: "compact",
      editorialCharacter: "utilitarian",
      immersion: "low",
      expressiveness: "measured",
      operationalEfficiency: "moderate",
      geometryRegime: "crisp",
      mediaProminence: "minimal",
      motionIntensity: "subtle",
    },
    baseDimensions: {
      density: "balanced",
      editorialCharacter: "medium",
      immersion: "functional",
      expressiveness: "restrained",
      operationalEfficiency: "standard",
      geometryRegime: "crisp",
      mediaProminence: "balanced",
      motionIntensity: "tier-1",
    },
    candidateConcepts: [makeThreeDistinctConcepts()[0]],
    selectedConceptId: makeThreeDistinctConcepts()[0].id,
    selectionRationale: "Preserves existing architectural rhythm for feature addition.",
  };

  const val = validateDirection(baseManifest);
  assert.equal(val.valid, true, JSON.stringify(val.errors));

  const composed = composeDirection(baseManifest, { write: false });
  assert.equal(composed.valid, true, JSON.stringify(composed.errors));
  assert.equal(composed.manifest.routerDefaults.density, "dense");
  assert.equal(composed.manifest.routerDefaults.editorialCharacter, "low");
  assert.equal(composed.manifest.routerDefaults.immersion, "functional");
  assert.equal(composed.manifest.routerDefaults.expressiveness, "editorial");
  assert.equal(composed.manifest.routerDefaults.operationalEfficiency, "standard");
  assert.equal(composed.manifest.routerDefaults.mediaProminence, "text-first");
  assert.equal(composed.manifest.routerDefaults.motionIntensity, "tier-1");

  // Unknown invalid values are still rejected
  const invalidVal = validateDirection({
    ...baseManifest,
    routerDefaults: { ...baseManifest.routerDefaults, motionIntensity: "hyper-turbo" },
  });
  assert.equal(invalidVal.valid, false);
  assert.ok(invalidVal.errors.some((e) => e.code === "INVALID_DIMENSION_VALUE"));
});
