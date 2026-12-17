import test from "node:test";
import assert from "node:assert/strict";
import {
  DIVERGENCE_DISCLAIMER,
  NON_COLOR_DIVERGENCE_THRESHOLD,
  STRUCTURAL_FEATURE_GROUPS,
  evaluateDivergence,
  evaluateScopeExploration,
  normalizeStructuralDescriptor,
} from "../../skills/formforge/scripts/lib/direction/diverger.mjs";

function makeBaseStructure(overrides = {}) {
  return {
    primaryLayoutStrategy: "asymmetric editorial grid with wide sticky margin column",
    sectionSequencing: "manifesto hero -> case study index -> studio process -> inquiry footer",
    informationHierarchy: "monumental headline with quiet metadata captions",
    navigationStrategy: "top header navigation with minimal index drawer",
    mediaPlacement: "framed imagery plates interleaved with narrow prose",
    typographicHierarchy: "high-contrast serif display paired with neo-grotesque body",
    componentComposition: "hairline ruled rows and borderless caption cards",
    responsiveBehavior: "collapses to single column vertical stack on mobile",
    interactionArchitecture: "direct links with hover plate previews",
    motionPhilosophy: "subtle micro-interactions on hover and focus",
    ...overrides,
  };
}

function makeDistinctConceptSet() {
  return [
    {
      id: "editorial-monograph",
      name: "Editorial Monograph",
      structuralProfile: makeBaseStructure(),
    },
    {
      id: "workspace-workbench",
      name: "Operational Workbench",
      structuralProfile: {
        primaryLayoutStrategy: "multi-pane app shell with resizable inspector panel",
        sectionSequencing: "kpi summary strip -> filter toolbar -> live ledger table -> detail drawer",
        informationHierarchy: "compact tabular numerals with status badges and inline metrics",
        navigationStrategy: "left sidebar navigation with command palette quick switcher",
        mediaPlacement: "data visualization sparklines and compact inline charts",
        typographicHierarchy: "geometric sans headers with monospace data tables",
        componentComposition: "dense tabular rows, split toolbar, and slide-over drawers",
        responsiveBehavior: "collapsible panels and drawer on mobile with priority-plus table",
        interactionArchitecture: "keyboard shortcuts, multi-select bulk actions, inline editing",
        motionPhilosophy: "zero motion instant state changes for rapid scanning",
      },
    },
    {
      id: "immersive-pavilion",
      name: "Immersive Spatial Pavilion",
      structuralProfile: {
        primaryLayoutStrategy: "full-bleed horizontal scroll filmstrip with chapter markers",
        sectionSequencing: "ambient opening -> interactive chapter chapters -> spatial archive -> credits",
        informationHierarchy: "visual-first full viewport scenes with floating chapter numbers",
        navigationStrategy: "minimal floating pill nav with chapter scrubber",
        mediaPlacement: "immersive hero media and edge-to-edge ambient video",
        typographicHierarchy: "oversized display numerals paired with wide-tracked captions",
        componentComposition: "floating translucent HUD pills and full-viewport slides",
        responsiveBehavior: "touch swipe chapters with bottom tab bar on mobile",
        interactionArchitecture: "scroll-linked chapter scrubbing and drag-to-explore gallery",
        motionPhilosophy: "scroll-driven choreographed reveals with parallax depth",
      },
    },
  ];
}

test("diverger exports exact threshold and 10 structural feature groups", () => {
  assert.equal(NON_COLOR_DIVERGENCE_THRESHOLD, 0.35);
  assert.equal(STRUCTURAL_FEATURE_GROUPS.length, 10);
  assert.deepEqual([...STRUCTURAL_FEATURE_GROUPS], [
    "primaryLayoutStrategy",
    "sectionSequencing",
    "informationHierarchy",
    "navigationStrategy",
    "mediaPlacement",
    "typographicHierarchy",
    "componentComposition",
    "responsiveBehavior",
    "interactionArchitecture",
    "motionPhilosophy",
  ]);
});

test("identical concepts fail with SHALLOW_COLOR_CLONE and score 0", () => {
  const base = makeBaseStructure();
  const res = evaluateDivergence({
    scope: "greenfield",
    budgetMode: "standard",
    candidates: [
      { id: "c1", name: "Concept A", structuralProfile: { ...base } },
      { id: "c2", name: "Concept B", structuralProfile: { ...base } },
      { id: "c3", name: "Concept C", structuralProfile: { ...base } },
    ],
  });

  assert.equal(res.status, "SHALLOW_COLOR_CLONE");
  assert.equal(res.code, "SHALLOW_COLOR_CLONE");
  assert.equal(res.aggregateScore, 0);
  assert.equal(res.threshold, 0.35);
  assert.equal(res.candidatePairs.length, 3);
  assert.equal(res.disclaimer, DIVERGENCE_DISCLAIMER);
});

test("palette-only clones (different hex/color adjectives, same structure) fail with SHALLOW_COLOR_CLONE", () => {
  const res = evaluateDivergence({
    scope: "greenfield",
    budgetMode: "standard",
    candidates: [
      {
        id: "emerald-clone",
        name: "Emerald Theme",
        palette: { primary: "#059669", background: "#f8fafc", accent: "#0d9488" },
        structuralProfile: makeBaseStructure({
          primaryLayoutStrategy: "emerald and slate asymmetric editorial grid with wide sticky margin column #059669",
          navigationStrategy: "dark navy top header navigation with minimal index drawer",
        }),
      },
      {
        id: "crimson-clone",
        name: "Crimson Theme",
        palette: { primary: "#dc2626", background: "#111827", accent: "#f59e0b" },
        structuralProfile: makeBaseStructure({
          primaryLayoutStrategy: "crimson and gold asymmetric editorial grid with wide sticky margin column oklch(0.6 0.2 25)",
          navigationStrategy: "warm ivory top header navigation with minimal index drawer",
        }),
      },
      {
        id: "cobalt-clone",
        name: "Cobalt Theme",
        palette: { primary: "#2563eb", background: "#ffffff", accent: "#7c3aed" },
        structuralProfile: makeBaseStructure({
          primaryLayoutStrategy: "cobalt blue asymmetric editorial grid with wide sticky margin column rgb(37, 99, 235)",
          navigationStrategy: "charcoal top header navigation with minimal index drawer",
        }),
      },
    ],
  });

  assert.equal(res.status, "SHALLOW_COLOR_CLONE");
  assert.equal(res.code, "SHALLOW_COLOR_CLONE");
  assert.equal(res.aggregateScore, 0);
});

test("typography-only variants fail the 0.35 structural divergence threshold", () => {
  const res = evaluateDivergence({
    scope: "greenfield",
    budgetMode: "standard",
    candidates: [
      {
        id: "type-serif",
        name: "Serif Variant",
        structuralProfile: makeBaseStructure({
          typographicHierarchy: "high-contrast serif display paired with neo-grotesque body",
        }),
      },
      {
        id: "type-mono",
        name: "Mono Variant",
        structuralProfile: makeBaseStructure({
          typographicHierarchy: "monospace technical headers with compact tabular numerals",
        }),
      },
      {
        id: "type-humanist",
        name: "Humanist Variant",
        structuralProfile: makeBaseStructure({
          typographicHierarchy: "humanist calligraphic headlines with bookish italic subheads",
        }),
      },
    ],
  });

  assert.equal(res.status, "SHALLOW_COLOR_CLONE");
  assert.equal(res.code, "SHALLOW_COLOR_CLONE");
  assert.ok(res.aggregateScore < 0.35, `Expected < 0.35, got ${res.aggregateScore}`);
  assert.ok(res.aggregateScore > 0, `Expected > 0, got ${res.aggregateScore}`);
});

test("genuinely distinct structural compositions pass with high divergence score", () => {
  const res = evaluateDivergence({
    scope: "greenfield",
    budgetMode: "standard",
    candidates: makeDistinctConceptSet(),
  });

  assert.equal(res.status, "PASS");
  assert.equal(res.code, null);
  assert.ok(res.aggregateScore >= 0.7, `Expected >= 0.7, got ${res.aggregateScore}`);
  assert.equal(res.candidatePairs.length, 3);
  for (const pair of res.candidatePairs) {
    assert.equal(pair.status, "PASS");
    assert.equal(pair.comparedFeatureGroups.length, 10);
    assert.equal(pair.missingFeatureGroups.length, 0);
  }
  assert.ok(res.disclaimer.includes("heuristic"));
});

test("navigation, layout, sequencing, and responsive differences achieve passing divergence", () => {
  const res = evaluateDivergence({
    scope: "section-redesign",
    budgetMode: "standard",
    candidates: [
      {
        id: "nav-top-stack",
        name: "Top Nav Stack",
        structuralProfile: {
          primaryLayoutStrategy: "single column linear flow",
          navigationStrategy: "top header navigation",
          responsiveBehavior: "collapses to single column vertical stack on mobile",
          sectionSequencing: "hero -> features -> pricing -> faq",
          componentComposition: "stacked narrative bands",
        },
      },
      {
        id: "nav-sidebar-workspace",
        name: "Sidebar Workspace",
        structuralProfile: {
          primaryLayoutStrategy: "multi-pane app shell",
          navigationStrategy: "left sidebar navigation with command palette",
          responsiveBehavior: "collapsible panels and drawer on mobile with priority-plus table",
          sectionSequencing: "kpi strip -> filter bar -> split ledger -> inspector drawer",
          componentComposition: "dense tabular rows and slide-over sheets",
        },
      },
    ],
  });

  assert.equal(res.status, "PASS");
  assert.equal(res.code, null);
  assert.ok(res.aggregateScore >= 0.35);
});

test("missing comparison fields (< 3 comparable groups) return INCOMPLETE_COMPARISON without fabricating a score", () => {
  const res = evaluateDivergence({
    scope: "greenfield",
    budgetMode: "standard",
    candidates: [
      {
        id: "sparse-1",
        name: "Sparse 1",
        structuralProfile: {
          primaryLayoutStrategy: "bento grid",
          navigationStrategy: "top nav",
        },
      },
      {
        id: "sparse-2",
        name: "Sparse 2",
        structuralProfile: {
          primaryLayoutStrategy: "split screen",
          navigationStrategy: "left sidebar",
        },
      },
      {
        id: "sparse-3",
        name: "Sparse 3",
        structuralProfile: {
          primaryLayoutStrategy: "masonry grid",
          navigationStrategy: "bottom bar",
        },
      },
    ],
  });

  assert.equal(res.status, "INCOMPLETE_COMPARISON");
  assert.equal(res.code, "INCOMPLETE_COMPARISON");
  assert.equal(res.aggregateScore, null);
  for (const pair of res.candidatePairs) {
    assert.equal(pair.score, null);
    assert.equal(pair.status, "INCOMPLETE_COMPARISON");
    assert.equal(pair.comparedFeatureGroups.length, 2);
  }
});

test("synonym non-inflation collapses equivalent structural phrasings to identical canonical tokens", () => {
  const navA = normalizeStructuralDescriptor("Top nav with sticky bar");
  const navB = normalizeStructuralDescriptor("Header navigation with navbar");
  assert.ok(navA.has("nav_top"));
  assert.ok(navB.has("nav_top"));

  const res = evaluateDivergence({
    scope: "section-redesign",
    budgetMode: "standard",
    candidates: [
      {
        id: "syn-1",
        name: "Synonym A",
        structuralProfile: {
          primaryLayoutStrategy: "asymmetric bento grid",
          navigationStrategy: "top nav",
          typographicHierarchy: "editorial serif with geometric sans",
          responsiveBehavior: "mobile-first stacks vertically",
          motionPhilosophy: "no motion",
        },
      },
      {
        id: "syn-2",
        name: "Synonym B",
        structuralProfile: {
          primaryLayoutStrategy: "asymmetrical tile grid",
          navigationStrategy: "header navigation",
          typographicHierarchy: "high-contrast serif with neo-grotesque",
          responsiveBehavior: "progressive enhancement linear stack",
          motionPhilosophy: "zero motion",
        },
      },
    ],
  });

  assert.equal(res.status, "SHALLOW_COLOR_CLONE");
  assert.equal(res.code, "SHALLOW_COLOR_CLONE");
  assert.equal(res.aggregateScore, 0);
});

test("tight-budget exceptions on greenfield/major-redesign require explicit tightBudgetReason", () => {
  const concepts = makeDistinctConceptSet().slice(0, 2);

  // Without tightBudgetReason -> fails scope exploration
  const withoutReason = evaluateScopeExploration({
    scope: "greenfield",
    budgetMode: "tight",
    candidateCount: 2,
    tightBudgetReason: null,
  });
  assert.equal(withoutReason.valid, false);
  assert.equal(withoutReason.status, "TIGHT_BUDGET_REASON_REQUIRED");

  const divWithoutReason = evaluateDivergence({
    scope: "greenfield",
    budgetMode: "tight",
    candidates: concepts,
  });
  assert.equal(divWithoutReason.status, "INCOMPLETE_COMPARISON");
  assert.equal(divWithoutReason.code, "INCOMPLETE_COMPARISON");

  // With explicit tightBudgetReason -> passes with 2 distinct concepts
  const withReason = evaluateDivergence({
    scope: "major-redesign",
    budgetMode: "tight",
    candidates: concepts,
    tightBudgetReason: "Strict 48-hour launch window approved by product lead.",
  });
  assert.equal(withReason.status, "PASS");
  assert.equal(withReason.code, null);
  assert.equal(withReason.scopeExploration.tightBudgetExceptionApplied, true);

  // With explicit tightBudgetReason and 1 concept -> BYPASSED
  const singleWithReason = evaluateDivergence({
    scope: "greenfield",
    budgetMode: "tight",
    candidates: [concepts[0]],
    tightBudgetReason: "Rapid prototype spike under strict token budget.",
  });
  assert.equal(singleWithReason.status, "BYPASSED");
  assert.equal(singleWithReason.code, null);
});

test("small-edit scopes (incremental, polish, bugfix) bypass 3-concept divergence requirement", () => {
  for (const scope of ["incremental", "polish", "bugfix"]) {
    const scopeEval = evaluateScopeExploration({
      scope,
      budgetMode: "standard",
      candidateCount: 0,
    });
    assert.equal(scopeEval.valid, true);
    assert.equal(scopeEval.bypassed, true);
    assert.equal(scopeEval.minRequired, 0);

    const divEval = evaluateDivergence({
      scope,
      budgetMode: "standard",
      candidates: [],
    });
    assert.equal(divEval.status, "BYPASSED");
    assert.equal(divEval.code, null);
    assert.equal(divEval.aggregateScore, null);
  }
});

test("responsive stacking phrase synonyms collapse cleanly before single-column layout rule", () => {
  const cA = {
    id: "a",
    name: "Concept A",
    structuralProfile: {
      primaryLayoutStrategy: "editorial grid",
      navigationStrategy: "top nav",
      responsiveBehavior: "collapses to single column on mobile",
      motionPhilosophy: "subtle micro-interactions",
    },
  };
  const cB = {
    id: "b",
    name: "Concept B",
    structuralProfile: {
      primaryLayoutStrategy: "magazine grid",
      navigationStrategy: "header navigation",
      responsiveBehavior: "vertical stacking on mobile",
      motionPhilosophy: "restrained motion",
    },
  };
  const res = evaluateDivergence({ scope: "section-redesign", candidates: [cA, cB] });
  assert.equal(res.candidatePairs[0].groupDifferences.responsiveBehavior.distance, 0);
  assert.equal(res.status, "SHALLOW_COLOR_CLONE");
});
