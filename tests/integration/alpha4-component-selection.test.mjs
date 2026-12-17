import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";

import { searchLocalCatalog } from "../../skills/formforge/scripts/lib/discover/local-bm25.mjs";
import { inspectProject } from "../../skills/formforge/scripts/lib/route/project-inspector.mjs";

const TEST_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(TEST_DIR, "../..");
const TAXONOMY_PATH = path.join(REPO_ROOT, "skills/formforge/assets/catalog/component-taxonomy.json");
const TAXONOMY = JSON.parse(fs.readFileSync(TAXONOMY_PATH, "utf8"));

const CANONICAL_8_CATEGORIES = [
  "basic-controls",
  "navigation",
  "forms",
  "content-presentation",
  "feedback-and-state",
  "overlays",
  "data-and-operational",
  "advanced-interactive",
];

const HONEST_UNRENDERED_STATUSES = new Set(["METADATA_ONLY", "SOURCE_INSPECTED"]);
const FABRICATED_VISUAL_STATUSES = new Set([
  "VISUALLY_INSPECTED",
  "INTERACTION_OBSERVED",
  "RENDERED_VERIFIED",
]);

function createTempReactFixture(t, files, deps = { react: "^18.3.0" }) {
  const dir = mkdtempSync(path.join(tmpdir(), "ff-alpha4-comp-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(
    path.join(dir, "package.json"),
    JSON.stringify({ name: "fixture-react-app", dependencies: deps }, null, 2),
  );
  for (const [relPath, content] of Object.entries(files)) {
    const full = path.join(dir, relPath);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content, "utf8");
  }
  return dir;
}

const SCENARIOS_20 = [
  {
    id: "01-animated-nav-creative-portfolio",
    title: "Animated navigation for creative portfolio",
    query: "navigation composition header drawer animated portfolio",
    category: "navigation",
    subCategory: "animated-navigation",
    register: "expressive-showcase",
    framework: "react",
    purpose: "DESIGN_PRINCIPLE",
    expectedCatalogIds: ["pat-navigation-composition", "cmp-navigation-primitives-drawer"],
    expectedMotionStrategy: "register-dependent",
    requiredStates: ["default", "hover", "focus-visible", "mobile", "keyboard", "reduced-motion"],
  },
  {
    id: "02-accessible-dialog-existing-react",
    title: "Accessible dialog for existing React app",
    query: "accessible modal dialog confirm",
    category: "overlays",
    subCategory: "modal-dialogs",
    register: "product-led",
    framework: "react",
    purpose: "CODE_REUSE",
    expectedCatalogIds: ["cmp-dialogs-drawers-modal", "cmp-dialogs-drawers-destructive"],
    expectedMotionStrategy: "state-transition",
    requiredStates: ["default", "focus-visible", "expanded", "collapsed", "keyboard", "reduced-motion"],
    existingProjectFixture: {
      deps: { react: "^18.3.0", "@radix-ui/react-dialog": "^1.1.0" },
      files: {
        "src/components/ConfirmModalDialog.tsx":
          'import * as Dialog from "@radix-ui/react-dialog";\nexport function ConfirmModalDialog() { return null; }\n',
      },
      expectedComponentName: "ConfirmModalDialog",
      expectedPrimitiveDep: "@radix-ui/react-dialog",
    },
  },
  {
    id: "03-dense-table-financial-dashboard",
    title: "Dense table for financial dashboard",
    query: "dense financial data table tabular nums sorting",
    category: "data-and-operational",
    subCategory: "dense-data-tables",
    register: "operational-dense",
    framework: "react",
    purpose: "CODE_REUSE",
    expectedCatalogIds: ["pat-dense-data-table", "pat-dense-operational-workspace"],
    expectedMotionStrategy: "static-first",
    requiredStates: ["default", "hover", "focus-visible", "selected", "loading", "empty", "error", "keyboard", "reduced-motion"],
  },
  {
    id: "04-checkout-form-ecommerce",
    title: "Checkout form for ecommerce",
    query: "multi step form validated input checkout",
    category: "forms",
    subCategory: "checkout-and-payment-forms",
    register: "transactional-commerce",
    framework: "react",
    purpose: "CODE_REUSE",
    expectedCatalogIds: ["cmp-forms-multi-step", "cmp-inputs-validated"],
    expectedMotionStrategy: "static-first",
    requiredStates: ["default", "focus-visible", "disabled", "loading", "error", "success", "mobile", "keyboard", "reduced-motion"],
  },
  {
    id: "05-mobile-nav-editorial-website",
    title: "Mobile navigation for editorial website",
    query: "mobile navigation drawer responsive layout transformation",
    category: "navigation",
    subCategory: "mobile-navigation-drawer",
    register: "editorial-read",
    framework: "astro",
    purpose: "DESIGN_PRINCIPLE",
    expectedCatalogIds: ["cmp-navigation-primitives-drawer", "pat-navigation-composition", "pat-responsive-layout-transformation"],
    expectedMotionStrategy: "register-dependent",
    requiredStates: ["default", "focus-visible", "expanded", "collapsed", "mobile", "keyboard", "reduced-motion"],
  },
  {
    id: "06-gallery-photography-portfolio",
    title: "Gallery for photography portfolio",
    query: "photography portfolio gallery media led storytelling layered imagery",
    category: "content-presentation",
    subCategory: "galleries-and-lightboxes",
    register: "expressive-showcase",
    framework: "vanilla",
    purpose: "DESIGN_PRINCIPLE",
    expectedCatalogIds: ["pat-media-led-storytelling", "pat-layered-imagery"],
    expectedMotionStrategy: "register-dependent",
    requiredStates: ["default", "hover", "focus-visible", "mobile", "keyboard", "reduced-motion"],
  },
  {
    id: "07-loading-experience-saas",
    title: "Loading experience for SaaS app",
    query: "skeleton loading placeholder progress bar indicator",
    category: "feedback-and-state",
    subCategory: "loading-skeletons-and-progress",
    register: "product-led",
    framework: "react",
    purpose: "CODE_REUSE",
    expectedCatalogIds: ["cmp-loaders-skeleton", "cmp-loaders-progress", "mot-loading-progress"],
    expectedMotionStrategy: "micro-feedback",
    requiredStates: ["default", "loading", "error", "reduced-motion"],
  },
  {
    id: "08-search-interface-documentation",
    title: "Search interface for documentation",
    query: "search input command palette documentation reading",
    category: "advanced-interactive",
    subCategory: "search-interfaces",
    register: "editorial-read",
    framework: "react",
    purpose: "CODE_REUSE",
    expectedCatalogIds: ["cmp-inputs-search", "cmp-command-palette", "pat-reading-focused-documentation"],
    expectedMotionStrategy: "register-dependent",
    requiredStates: ["default", "focus-visible", "loading", "empty", "keyboard", "reduced-motion"],
  },
  {
    id: "09-interactive-product-demo",
    title: "Interactive product demonstration",
    query: "product centered presentation live preview interactive demo",
    category: "advanced-interactive",
    subCategory: "interactive-product-demos",
    register: "product-led",
    framework: "react",
    purpose: "DESIGN_PRINCIPLE",
    expectedCatalogIds: ["pat-product-centered-presentation", "cmp-pricing-configurator"],
    expectedMotionStrategy: "register-dependent",
    requiredStates: ["default", "hover", "focus-visible", "active", "selected", "mobile", "keyboard", "reduced-motion"],
  },
  {
    id: "10-tooltip-high-density-app",
    title: "Tooltip for high-density app",
    query: "hover tooltip glossary definition dense",
    category: "overlays",
    subCategory: "tooltips",
    register: "operational-dense",
    framework: "react",
    purpose: "CODE_REUSE",
    expectedCatalogIds: ["cmp-tooltips-hover", "cmp-tooltips-glossary", "mot-tooltip-reveal"],
    expectedMotionStrategy: "state-transition",
    requiredStates: ["default", "hover", "focus-visible", "expanded", "collapsed", "keyboard", "reduced-motion"],
  },
  {
    id: "11-existing-toggle-switch-refinement",
    title: "Existing toggle-switch refinement",
    query: "dense toggle switch",
    category: "basic-controls",
    subCategory: "toggle-switches",
    register: "operational-dense",
    framework: "react",
    purpose: "CODE_REUSE",
    expectedCatalogIds: ["cmp-switches-dense", "cmp-switches-labeled", "mot-toggle-thumb"],
    expectedMotionStrategy: "micro-feedback",
    requiredStates: ["default", "hover", "focus-visible", "active", "selected", "disabled", "keyboard", "reduced-motion"],
    existingProjectFixture: {
      deps: { react: "^18.3.0" },
      files: {
        "src/components/DenseToggleSwitch.tsx":
          'export function DenseToggleSwitch({ checked, onChange }) { return <button role="switch" aria-checked={checked} onClick={onChange} />; }\n',
      },
      expectedComponentName: "DenseToggleSwitch",
      expectedPrimitiveDep: null,
    },
  },
  {
    id: "12-command-palette",
    title: "Command palette",
    query: "command palette keyboard search",
    category: "navigation",
    subCategory: "command-palette",
    register: "operational-dense",
    framework: "react",
    purpose: "CODE_REUSE",
    expectedCatalogIds: ["cmp-command-palette"],
    expectedMotionStrategy: "register-dependent",
    requiredStates: ["default", "hover", "focus-visible", "selected", "expanded", "collapsed", "keyboard", "reduced-motion"],
  },
  {
    id: "13-multi-step-form",
    title: "Multi-step form",
    query: "multi step form wizard",
    category: "forms",
    subCategory: "multi-step-wizard",
    register: "product-led",
    framework: "react",
    purpose: "CODE_REUSE",
    expectedCatalogIds: ["cmp-forms-multi-step"],
    expectedMotionStrategy: "static-first",
    requiredStates: ["default", "focus-visible", "disabled", "loading", "error", "success", "mobile", "keyboard", "reduced-motion"],
  },
  {
    id: "14-responsive-carousel",
    title: "Responsive carousel",
    query: "responsive carousel scroll snap media strip",
    category: "content-presentation",
    subCategory: "carousels-and-sliders",
    register: "editorial-read",
    framework: "vanilla",
    purpose: "CODE_REUSE",
    expectedCatalogIds: ["pat-responsive-carousel"],
    expectedMotionStrategy: "register-dependent",
    requiredStates: ["default", "hover", "focus-visible", "mobile", "keyboard", "reduced-motion"],
  },
  {
    id: "15-accessible-dropdown",
    title: "Accessible dropdown",
    query: "action menu popover dropdown listbox combobox",
    category: "overlays",
    subCategory: "dropdown-and-action-menus",
    register: "operational-dense",
    framework: "react",
    purpose: "CODE_REUSE",
    expectedCatalogIds: ["cmp-menus-popovers-action", "cmp-selects-comboboxes-listbox", "mot-menu-popover"],
    expectedMotionStrategy: "state-transition",
    requiredStates: ["default", "hover", "focus-visible", "disabled", "expanded", "collapsed", "keyboard", "reduced-motion"],
  },
  {
    id: "16-error-state-component",
    title: "Error-state component",
    query: "resilient error state recovery retry alert fallback",
    category: "feedback-and-state",
    subCategory: "error-states",
    register: "operational-dense",
    framework: "react",
    purpose: "CODE_REUSE",
    expectedCatalogIds: ["pat-resilient-error-state", "cmp-toasts-alerts-banner"],
    expectedMotionStrategy: "micro-feedback",
    requiredStates: ["default", "loading", "error", "mobile", "keyboard", "reduced-motion"],
  },
  {
    id: "17-notification",
    title: "Notification",
    query: "toast notification alert banner status",
    category: "feedback-and-state",
    subCategory: "toasts-and-notifications",
    register: "product-led",
    framework: "react",
    purpose: "CODE_REUSE",
    expectedCatalogIds: ["cmp-toasts-alerts-toast", "cmp-toasts-alerts-banner"],
    expectedMotionStrategy: "micro-feedback",
    requiredStates: ["default", "error", "success", "mobile", "keyboard", "reduced-motion"],
  },
  {
    id: "18-filter-panel",
    title: "Filter panel",
    query: "faceted filter panel chips drawer reset",
    category: "data-and-operational",
    subCategory: "filter-and-facet-panels",
    register: "operational-dense",
    framework: "react",
    purpose: "CODE_REUSE",
    expectedCatalogIds: ["pat-faceted-filter-panel", "cmp-badges-chips-filter"],
    expectedMotionStrategy: "static-first",
    requiredStates: ["default", "hover", "focus-visible", "selected", "empty", "mobile", "keyboard", "reduced-motion"],
  },
  {
    id: "19-data-visualization",
    title: "Data visualization",
    query: "accessible bar chart metric visualization",
    category: "data-and-operational",
    subCategory: "data-visualization-charts",
    register: "operational-dense",
    framework: "react",
    purpose: "CODE_REUSE",
    expectedCatalogIds: ["dv-accessible-bar-metric"],
    expectedMotionStrategy: "static-first",
    requiredStates: ["default", "hover", "focus-visible", "loading", "empty", "error", "mobile", "keyboard", "reduced-motion"],
  },
  {
    id: "20-reduced-motion-interaction",
    title: "Reduced-motion interaction",
    query: "reduced motion scroll reveal tab indicator transition",
    category: "advanced-interactive",
    subCategory: "reduced-motion-adaptive-interactions",
    register: "editorial-read",
    framework: "vanilla",
    purpose: "DESIGN_PRINCIPLE",
    expectedCatalogIds: ["pat-responsive-carousel", "mot-scroll-reveal", "mot-tab-indicator"],
    expectedMotionStrategy: "register-dependent",
    requiredStates: ["default", "focus-visible", "keyboard", "reduced-motion"],
  },
];

describe("Milestone 04 Component Intelligence & Taxonomy Integrity (Agent I1)", () => {
  it("defines the exact 8 canonical interaction-purpose categories and complete review classifications", () => {
    assert.equal(TAXONOMY.schemaVersion, "1.0.0");
    assert.equal(TAXONOMY.categories.length, 8);
    assert.deepEqual(
      TAXONOMY.categories.map((c) => c.id),
      CANONICAL_8_CATEGORIES,
    );

    const signalClasses = new Set(TAXONOMY.antiGenericReviewSignals.map((s) => s.classification));
    assert.deepEqual(
      [...signalClasses].sort(),
      ["CONTEXTUAL_WARNING", "CREATIVE_REVIEW", "HARD_REQUIREMENT"],
    );

    const contractFields = TAXONOMY.staticVsAnimatedPolicy.animationMetadataContract.requiredFields;
    for (const field of [
      "purpose",
      "trigger",
      "properties",
      "durationMs",
      "interruption",
      "reducedMotionFallback",
      "expectedFunctionalOutcome",
    ]) {
      assert.ok(contractFields.includes(field), `Missing animation metadata field: ${field}`);
    }
  });

  it("enforces honest visualInspectionStatus and strict license separation (INSPIRATION vs CODE_REUSE)", () => {
    assert.ok(TAXONOMY.candidates.length >= 16);

    const blockedHover = TAXONOMY.candidates.find((c) => c.sourceId === "hover-dev");
    assert.ok(blockedHover, "Expected hover-dev policy candidate in taxonomy");
    assert.equal(blockedHover.licenseStatus.tier, "BLOCKED");
    assert.equal(blockedHover.licenseStatus.eligibleForCodeReuse, false);
    assert.deepEqual(blockedHover.retrievalPurpose, ["INSPIRATION"]);

    const unverifiedReactBits = TAXONOMY.candidates.find((c) => c.sourceId === "react-bits");
    assert.ok(unverifiedReactBits, "Expected react-bits candidate in taxonomy");
    assert.equal(unverifiedReactBits.licenseStatus.tier, "LICENSE_UNVERIFIED");
    assert.equal(unverifiedReactBits.licenseStatus.eligibleForCodeReuse, false);
    assert.equal(unverifiedReactBits.retrievalPurpose.includes("CODE_REUSE"), false);

    for (const cand of TAXONOMY.candidates) {
      assert.ok(
        CANONICAL_8_CATEGORIES.includes(cand.category),
        `Candidate ${cand.id} has non-canonical category ${cand.category}`,
      );
      assert.ok(
        HONEST_UNRENDERED_STATUSES.has(cand.visualInspectionStatus),
        `Candidate ${cand.id} must be METADATA_ONLY or SOURCE_INSPECTED, got ${cand.visualInspectionStatus}`,
      );
      assert.equal(
        FABRICATED_VISUAL_STATUSES.has(cand.visualInspectionStatus),
        false,
        `Candidate ${cand.id} must not fabricate visual inspection status`,
      );
      if (cand.sourceId !== "formforge-local-catalog") {
        assert.equal(
          cand.visualInspectionStatus,
          "METADATA_ONLY",
          `External candidate ${cand.id} must be METADATA_ONLY`,
        );
      }
      if (cand.licenseStatus.eligibleForCodeReuse) {
        assert.equal(
          cand.licenseStatus.tier,
          "PERMISSIVE_OSS",
          `Only PERMISSIVE_OSS candidates may be eligibleForCodeReuse (${cand.id})`,
        );
      }
    }
  });

  it("evaluates all 20 Milestone 04 component-selection scenarios via local-bm25 + project-inspector + taxonomy", (t) => {
    assert.equal(SCENARIOS_20.length, 20);
    const categoryMap = new Map(TAXONOMY.categories.map((c) => [c.id, c]));

    for (const scenario of SCENARIOS_20) {
      const catEntry = categoryMap.get(scenario.category);
      assert.ok(catEntry, `Scenario ${scenario.id}: missing taxonomy category ${scenario.category}`);
      assert.ok(
        catEntry.subCategories.includes(scenario.subCategory),
        `Scenario ${scenario.id}: missing subCategory ${scenario.subCategory} in ${scenario.category}`,
      );
      assert.equal(
        catEntry.defaultMotionStrategy,
        scenario.expectedMotionStrategy,
        `Scenario ${scenario.id}: unexpected motion strategy`,
      );

      for (const reqState of scenario.requiredStates) {
        assert.ok(
          catEntry.requiredInteractionStates.includes(reqState),
          `Scenario ${scenario.id}: category ${scenario.category} missing required state "${reqState}"`,
        );
      }

      let projectDir = null;
      if (scenario.existingProjectFixture) {
        projectDir = createTempReactFixture(
          t,
          scenario.existingProjectFixture.files,
          scenario.existingProjectFixture.deps,
        );
        const inspection = inspectProject(projectDir);
        assert.equal(inspection.exists, true);
        assert.ok(
          inspection.components.some((c) => c.name === scenario.existingProjectFixture.expectedComponentName),
          `Scenario ${scenario.id}: project-inspector did not detect ${scenario.existingProjectFixture.expectedComponentName}`,
        );
      }

      const searchRes = searchLocalCatalog({
        query: scenario.query,
        projectDir,
        framework: scenario.framework,
        purpose: scenario.purpose,
        limit: 8,
      });

      assert.ok(
        searchRes.results.length > 0,
        `Scenario ${scenario.id}: expected local-bm25 matches for "${scenario.query}"`,
      );

      if (scenario.existingProjectFixture) {
        assert.equal(
          searchRes.results[0].sourceTier,
          "project",
          `Scenario ${scenario.id}: existing project component must rank first`,
        );
        assert.equal(
          searchRes.results[0].title,
          scenario.existingProjectFixture.expectedComponentName,
        );
        if (scenario.existingProjectFixture.expectedPrimitiveDep) {
          assert.ok(
            searchRes.results[0].capabilities.primitiveDeps.includes(
              scenario.existingProjectFixture.expectedPrimitiveDep,
            ),
            `Scenario ${scenario.id}: expected primitive dep ${scenario.existingProjectFixture.expectedPrimitiveDep}`,
          );
        }
      }

      const returnedIds = new Set(searchRes.results.map((r) => r.id));
      const matchedExpected = scenario.expectedCatalogIds.some((id) => returnedIds.has(id));
      assert.ok(
        matchedExpected,
        `Scenario ${scenario.id}: expected one of [${scenario.expectedCatalogIds.join(", ")}] in top results [${[...returnedIds].join(", ")}]`,
      );

      // Verify framework compatibility enforcement on CODE_REUSE
      if (scenario.purpose === "CODE_REUSE") {
        for (const item of searchRes.results) {
          if (item.sourceTier === "project") continue;
          const fw = item.frameworkSupport || [];
          assert.ok(
            fw.includes(scenario.framework) || (scenario.framework === "vanilla" && fw.includes("vanilla")),
            `Scenario ${scenario.id}: CODE_REUSE returned incompatible framework item ${item.id} (${fw.join(",")})`,
          );
        }
      }
    }
  });
});
