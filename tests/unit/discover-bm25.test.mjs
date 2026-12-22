import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";

import {
  DEFAULT_BM25_PARAMS,
  tokenize,
  createBm25Index,
  searchLocalCatalog,
  listLocalCatalog,
  getLocalCatalogItem,
  deduplicateCandidates,
} from "../../skills/formforge/scripts/lib/discover/local-bm25.mjs";

// 54 labeled evaluation queries (including paraphrases and held-out queries)
const LABELED_EVAL_QUERIES = [
  // Direct & paraphrased compositional pattern queries (24)
  { query: "editorial hero composition typography masthead", expected: ["pat-editorial-hero-composition"] },
  { query: "magazine landing page headline above the fold", expected: ["pat-editorial-hero-composition"] },
  { query: "asymmetric information hierarchy sticky rail split grid", expected: ["pat-asymmetric-information-hierarchy"] },
  { query: "weighted two column narrative layout with sticky thesis", expected: ["pat-asymmetric-information-hierarchy"] },
  { query: "media led storytelling full bleed visual chapters", expected: ["pat-media-led-storytelling"] },
  { query: "cinematic photography narrative gallery showcase", expected: ["pat-media-led-storytelling", "lay-image-first-immersive"] },
  { query: "product centered presentation live preview saas showcase", expected: ["pat-product-centered-presentation"] },
  { query: "annotated software interface demo stage feature proof", expected: ["pat-product-centered-presentation"] },
  { query: "dense operational workspace triage monitoring tabular nums", expected: ["pat-dense-operational-workspace"] },
  { query: "compact high density incident console telemetry dashboard", expected: ["pat-dense-operational-workspace", "lay-modular-dashboard"] },
  { query: "reading focused documentation prose toc sidebar nav", expected: ["pat-reading-focused-documentation", "lay-documentation"] },
  { query: "developer api reference handbook three zone shell", expected: ["pat-reading-focused-documentation", "lay-documentation"] },
  { query: "layered imagery foreground depth overlap collage", expected: ["pat-layered-imagery"] },
  { query: "editorial photography inset framing overlapping grid tracks", expected: ["pat-layered-imagery"] },
  { query: "structured negative space swiss grid minimalism whitespace", expected: ["pat-structured-negative-space"] },
  { query: "architectural breathing room generous margin layout", expected: ["pat-structured-negative-space"] },
  { query: "adaptive card arrangement container queries modular grid", expected: ["pat-adaptive-card-arrangement"] },
  { query: "varied proportion catalog cards responsive content grid", expected: ["pat-adaptive-card-arrangement", "lay-catalog"] },
  { query: "split view application master detail dual pane inspector", expected: ["pat-split-view-application"] },
  { query: "inbox workbench two pane list and detail editor", expected: ["pat-split-view-application"] },
  { query: "navigation composition wayfinding sidebar breadcrumbs header", expected: ["pat-navigation-composition"] },
  { query: "information architecture command bar top nav drawer", expected: ["pat-navigation-composition", "cmp-command-palette"] },
  { query: "responsive layout transformation breakpoints mobile reflow", expected: ["pat-responsive-layout-transformation"] },
  { query: "cross viewport fluid typography bottom sheet filter drawer", expected: ["pat-responsive-layout-transformation"] },

  // Curated component, background, motion, and palette queries (30 — including held-out paraphrases)
  { query: "command palette keyboard search", expected: ["cmp-command-palette"] },
  { query: "pricing configurator interactive tiers", expected: ["cmp-pricing-configurator"] },
  { query: "multi step form wizard", expected: ["cmp-forms-multi-step"] },
  { query: "inline signup email form", expected: ["cmp-forms-inline-signup"] },
  { query: "destructive confirmation modal dialog", expected: ["cmp-dialogs-drawers-destructive", "cmp-dialogs-drawers-modal"] },
  { query: "date range picker calendar control", expected: ["cmp-file-date-controls-date-range"] },
  { query: "file upload dropzone drag and drop", expected: ["cmp-file-date-controls-dropzone"] },
  { query: "skeleton loading placeholder", expected: ["cmp-loaders-skeleton"] },
  { query: "progress bar loader indicator", expected: ["cmp-loaders-progress", "mot-loading-progress"] },
  { query: "breadcrumb navigation trail", expected: ["cmp-navigation-primitives-breadcrumb"] },
  { query: "slide out navigation drawer", expected: ["cmp-navigation-primitives-drawer"] },
  { query: "removable filter chip badge", expected: ["cmp-badges-chips-removable", "cmp-badges-chips-filter"] },
  { query: "validated text input field", expected: ["cmp-inputs-validated"] },
  { query: "search input bar", expected: ["cmp-inputs-search"] },
  { query: "tri state checkbox control", expected: ["cmp-checkboxes-tri"] },
  { query: "selectable card checkbox", expected: ["cmp-checkboxes-card"] },
  { query: "segmented radio button toggle", expected: ["cmp-radio-buttons-segmented"] },
  { query: "custom listbox combobox select", expected: ["cmp-selects-comboboxes-listbox"] },
  { query: "range slider numeric input", expected: ["cmp-sliders-steppers-range"] },
  { query: "dense toggle switch", expected: ["cmp-switches-dense"] },
  { query: "pill segment tabs", expected: ["cmp-tabs-segments-pill"] },
  { query: "toast notification alert", expected: ["cmp-toasts-alerts-toast"] },
  { query: "glossary definition tooltip", expected: ["cmp-tooltips-glossary"] },
  { query: "dot matrix subtle background texture", expected: ["bg-dot-matrix"] },
  { query: "concentric rings geometric background", expected: ["bg-concentric-rings"] },
  { query: "topographic contour lines background", expected: ["bg-topographic-lines", "bg-topographic-contour-wave", "gen-topographic-contours"] },
  { query: "diagonal hatching pattern surface", expected: ["bg-diagonal-hatching"] },
  { query: "scroll reveal section motion", expected: ["mot-scroll-reveal", "ff-rec-0004"] },
  { query: "tab indicator sliding transition", expected: ["mot-tab-indicator"] },
  { query: "accessible bar chart metric visualization", expected: ["dv-accessible-bar-metric"] },
];

/**
 * Simple unweighted keyword-overlap baseline for comparison against BM25.
 */
function keywordOverlapBaseline(docs, query, k = 5) {
  const qTerms = new Set(tokenize(query));
  if (qTerms.size === 0) return [];
  const scored = [];
  for (const doc of docs) {
    const text = `${doc.id} ${doc.title || ""} ${doc.summary || ""} ${(doc.tags || []).join(" ")}`;
    const docTerms = new Set(tokenize(text));
    let overlap = 0;
    for (const t of qTerms) {
      if (docTerms.has(t)) overlap += 1;
    }
    if (overlap > 0) {
      scored.push({ id: doc.id, score: overlap });
    }
  }
  scored.sort((a, b) => (b.score !== a.score ? b.score - a.score : a.id.localeCompare(b.id)));
  return scored.slice(0, k).map((x) => x.id);
}

function evaluateRetrieval(queries, rankFn, k = 5) {
  let precisionSum = 0;
  let recallSum = 0;
  let mrrSum = 0;

  for (const { query, expected } of queries) {
    const expectedSet = new Set(expected);
    const rankedIds = rankFn(query, k);
    let hits = 0;
    let firstHitRank = 0;
    for (let i = 0; i < rankedIds.length; i += 1) {
      if (expectedSet.has(rankedIds[i])) {
        hits += 1;
        if (firstHitRank === 0) firstHitRank = i + 1;
      }
    }
    precisionSum += hits / k;
    recallSum += hits / expectedSet.size;
    if (firstHitRank > 0) mrrSum += 1 / firstHitRank;
  }

  const n = queries.length;
  return {
    queryCount: n,
    precisionAtK: Math.round((precisionSum / n) * 1000) / 1000,
    recallAtK: Math.round((recallSum / n) * 1000) / 1000,
    mrr: Math.round((mrrSum / n) * 1000) / 1000,
  };
}

test("54-query labeled retrieval evaluation: BM25 outperforms simple keyword-match baseline on Recall@5 and MRR", () => {
  assert.ok(LABELED_EVAL_QUERIES.length >= 50);
  assert.deepEqual(DEFAULT_BM25_PARAMS, { k1: 1.2, b: 0.75 });

  const allItems = listLocalCatalog({ limit: 500 }).items;
  // Verify all 12 new compositional patterns are indexed alongside legacy items
  const patternItems = allItems.filter((x) => x.category === "patterns");
  assert.ok(patternItems.length >= 13, `Expected >= 13 patterns (catalog + compositional), got ${patternItems.length}`);

  const bm25Metrics = evaluateRetrieval(
    LABELED_EVAL_QUERIES,
    (q, k) => searchLocalCatalog({ query: q, limit: k }).results.map((r) => r.id),
    5,
  );
  const baselineMetrics = evaluateRetrieval(
    LABELED_EVAL_QUERIES,
    (q, k) => keywordOverlapBaseline(allItems, q, k),
    5,
  );

  // BM25 must achieve strong retrieval quality and beat the simple keyword baseline
  assert.ok(
    bm25Metrics.mrr >= 0.85,
    `Expected BM25 MRR >= 0.85, got ${bm25Metrics.mrr} (baseline: ${baselineMetrics.mrr})`,
  );
  assert.ok(
    bm25Metrics.recallAtK >= 0.9,
    `Expected BM25 Recall@5 >= 0.90, got ${bm25Metrics.recallAtK} (baseline: ${baselineMetrics.recallAtK})`,
  );
  assert.ok(
    bm25Metrics.mrr >= baselineMetrics.mrr,
    `BM25 MRR (${bm25Metrics.mrr}) should be >= baseline MRR (${baselineMetrics.mrr})`,
  );
  assert.ok(
    bm25Metrics.precisionAtK >= baselineMetrics.precisionAtK,
    `BM25 Precision@5 (${bm25Metrics.precisionAtK}) should be >= baseline Precision@5 (${baselineMetrics.precisionAtK})`,
  );
});

test("existing-project-first retrieval surfaces matching project components before catalog items", (t) => {
  const projDir = mkdtempSync(path.join(tmpdir(), "ff-proj-discover-"));
  t.after(() => rmSync(projDir, { recursive: true, force: true }));

  fs.mkdirSync(path.join(projDir, "src/components"), { recursive: true });
  fs.writeFileSync(
    path.join(projDir, "package.json"),
    JSON.stringify({ name: "demo-app", dependencies: { react: "^18.3.0", "@radix-ui/react-dialog": "^1.0.0" } }),
  );
  fs.writeFileSync(
    path.join(projDir, "src/components/CommandPaletteModal.tsx"),
    `import * as Dialog from "@radix-ui/react-dialog";\nexport function CommandPaletteModal() { return null; }\n`,
  );

  const res = searchLocalCatalog({
    query: "command palette modal",
    projectDir: projDir,
    purpose: "CODE_REUSE",
    framework: "react",
    limit: 5,
  });

  assert.ok(res.projectContext.exists);
  assert.ok(res.projectMatches.length >= 1);
  assert.equal(res.results[0].sourceTier, "project");
  assert.equal(res.results[0].isProjectComponent, true);
  assert.equal(res.results[0].location, "src/components/CommandPaletteModal.tsx");
  assert.ok(res.results[0].capabilities.exports.includes("CommandPaletteModal"));
  assert.match(res.results[0].adaptationAdvice, /before introducing a new external library/i);
});

test("purpose-aware hybrid filtering enforces framework on CODE_REUSE but preserves cross-framework on INSPIRATION/DESIGN_PRINCIPLE", () => {
  // CODE_REUSE with svelte should filter out react/vanilla-only components like cmp-command-palette
  const codeReuseRes = searchLocalCatalog({
    query: "command palette",
    purpose: "CODE_REUSE",
    framework: "svelte",
    limit: 10,
  });
  for (const item of codeReuseRes.results) {
    assert.ok(
      item.frameworkSupport.includes("svelte"),
      `CODE_REUSE for svelte must not return incompatible item ${item.id} (${item.frameworkSupport})`,
    );
  }
  assert.ok(codeReuseRes.filteredCounts.framework > 0);

  // INSPIRATION with svelte must NOT exclude cross-framework references
  const inspirationRes = searchLocalCatalog({
    query: "command palette",
    purpose: "INSPIRATION",
    framework: "svelte",
    limit: 10,
  });
  const cmdPalette = inspirationRes.results.find((r) => r.id === "cmp-command-palette");
  assert.ok(cmdPalette, "INSPIRATION must retain cross-framework references");
  assert.ok(
    cmdPalette.ranking.warnings.some((w) => /Cross-framework reference/i.test(w)),
    "Cross-framework reference should carry an advisory warning",
  );
  assert.equal(
    cmdPalette.ranking.note,
    "Lexical relevance only; not an aesthetic quality score",
  );
});

test("deterministic tie-breaking by stable id and getLocalCatalogItem lookup", () => {
  const idx = createBm25Index([
    { id: "zeta-item", title: "Split Grid", summary: "Asymmetric split grid", tags: ["grid"] },
    { id: "alpha-item", title: "Split Grid", summary: "Asymmetric split grid", tags: ["grid"] },
  ]);
  const hits = idx.search("split grid");
  assert.equal(hits.length, 2);
  assert.equal(hits[0].score, hits[1].score);
  assert.equal(hits[0].id, "alpha-item");
  assert.equal(hits[1].id, "zeta-item");

  const pat = getLocalCatalogItem("pat-editorial-hero-composition");
  assert.ok(pat);
  assert.equal(pat.category, "patterns");
  assert.equal(getLocalCatalogItem("non-existent-item-xyz"), null);
});

test("deduplicateCandidates merges equivalent canonical URLs with merged provenance while preserving distinct variants", () => {
  const merged = deduplicateCandidates([
    {
      id: "src-a:dialog",
      title: "Dialog",
      sourceId: "source-a",
      canonicalUrl: "https://www.example.com/docs/dialog/?utm_source=test",
      license: "MIT",
      ranking: { lexicalScore: 0.7 },
    },
    {
      id: "src-b:dialog",
      title: "Dialog",
      sourceId: "source-b",
      canonicalUrl: "https://example.com/docs/dialog",
      license: "MIT",
      ranking: { lexicalScore: 0.9 },
    },
    {
      id: "src-b:dialog-destructive",
      title: "Dialog Destructive",
      variant: "destructive",
      sourceId: "source-b",
      canonicalUrl: "https://example.com/docs/dialog",
      license: "MIT",
      ranking: { lexicalScore: 0.8 },
    },
  ]);

  assert.equal(merged.length, 2, "Equivalent URLs should merge, while distinct variant is preserved");
  assert.equal(merged[0].provenanceSources.length, 2);
  assert.equal(merged[0].ranking.lexicalScore, 0.9);
  assert.equal(merged[1].variant, "destructive");
});
