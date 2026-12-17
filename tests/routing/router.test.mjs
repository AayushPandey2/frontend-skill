import { describe, test } from "node:test";
import assert from "node:assert/strict";

import { classifyIntent } from "../../skills/formforge/scripts/lib/route/classifier.mjs";

const CANONICAL_15_REFS = new Set([
  "references/INDEX.md",
  "references/registers/persuasive-marketing.md",
  "references/registers/operational-dense.md",
  "references/registers/editorial-read.md",
  "references/registers/expressive-showcase.md",
  "references/registers/transactional-commerce.md",
  "references/craft/visual-system.md",
  "references/craft/interaction-motion.md",
  "references/craft/engineering-quality.md",
  "references/workflows/build.md",
  "references/workflows/redesign.md",
  "references/workflows/refine-verbs.md",
  "references/workflows/audit.md",
  "references/runtime/runtime-contract.md",
  "references/runtime/builder-critic.md",
]);

/**
 * 60 labeled routing regression cases:
 * - 16 mandatory core cases (group: "section63")
 * - 22 paraphrases (group: "paraphrase")
 * - 22 held-out evaluation cases (group: "held-out")
 */
const LABELED_CASES = [
  // === 16 Mandatory Core (Section 63) Cases ===
  {
    id: "S63-01",
    group: "section63",
    prompt: "Build a brand new SaaS landing page for a developer analytics startup from scratch.",
    expectedPrimary: "build",
    expectedScope: "greenfield",
    expectedReadOnly: false,
    expectedRegister: "persuasive-marketing",
  },
  {
    id: "S63-02",
    group: "section63",
    prompt: "Create a multi-page ecommerce storefront with product pages, cart, and checkout flow.",
    expectedPrimary: "build",
    expectedScope: "greenfield",
    expectedReadOnly: false,
    expectedRegister: "transactional-commerce",
  },
  {
    id: "S63-03",
    group: "section63",
    prompt: "Full visual overhaul and complete redesign of our outdated B2B operations dashboard.",
    expectedPrimary: "redesign",
    expectedScope: "major-redesign",
    expectedReadOnly: false,
    expectedRegister: "operational-dense",
  },
  {
    id: "S63-04",
    group: "section63",
    prompt: "Redesign just the hero section on our marketing homepage while keeping the existing colors.",
    expectedPrimary: "redesign",
    expectedScope: "section-redesign",
    expectedReadOnly: false,
    expectedConstraints: ["preserve-visual-tokens"],
  },
  {
    id: "S63-05",
    group: "section63",
    prompt: "Do not redesign anything. Fix the mobile menu.",
    expectedPrimary: "refine",
    expectedScope: "bugfix",
    expectedReadOnly: false,
    forbiddenIntents: ["redesign"],
    expectedConstraints: ["no-redesign"],
    expectedSecondaryReqs: ["responsive"],
  },
  {
    id: "S63-06",
    group: "section63",
    prompt: "Polish the typography, card spacing, and button hover contrast without changing application logic.",
    expectedPrimary: "refine",
    expectedScope: "polish",
    expectedReadOnly: false,
    expectedConstraints: ["preserve-application-logic"],
  },
  {
    id: "S63-07",
    group: "section63",
    prompt: "Run an accessibility pass across our existing dashboard to improve keyboard navigation and focus rings.",
    expectedPrimary: "refine",
    expectedScope: "incremental",
    expectedReadOnly: false,
    expectedSecondaryReqs: ["accessibility"],
  },
  {
    id: "S63-08",
    group: "section63",
    prompt: "Add a dark mode theme toggle to the existing documentation site.",
    expectedPrimary: "refine",
    expectedScope: "feature-addition",
    expectedReadOnly: false,
    expectedSecondaryReqs: ["dark-mode"],
  },
  {
    id: "S63-09",
    group: "section63",
    prompt: "Build a reusable accessible modal dialog component with focus trap and escape-key dismissal.",
    expectedPrimary: "component",
    expectedScope: "feature-addition",
    expectedReadOnly: false,
    expectedSecondaryReqs: ["accessibility"],
  },
  {
    id: "S63-10",
    group: "section63",
    prompt: "Create a custom data table component with sorting, column filters, and keyboard shortcuts.",
    expectedPrimary: "component",
    expectedScope: "feature-addition",
    expectedReadOnly: false,
  },
  {
    id: "S63-11",
    group: "section63",
    prompt: "Run a WCAG AA accessibility audit and performance audit on our storefront without modifying source files.",
    expectedPrimary: "audit",
    expectedScope: "incremental",
    expectedReadOnly: true,
    expectedSecondaryReqs: ["accessibility", "performance", "read-only"],
  },
  {
    id: "S63-12",
    group: "section63",
    prompt: "Review our homepage design and suggest redesign ideas — read-only, do not edit any files.",
    expectedPrimary: "audit",
    expectedScope: "incremental",
    expectedReadOnly: true,
    expectedConstraints: ["read-only-no-source-modifications"],
  },
  {
    id: "S63-13",
    group: "section63",
    prompt: "Redesign the checkout flow and audit accessibility across every step.",
    expectedPrimary: "redesign",
    expectedScope: "section-redesign",
    expectedReadOnly: false,
    expectedSecondaryIntents: ["audit"],
    expectedSecondaryReqs: ["accessibility"],
  },
  {
    id: "S63-14",
    group: "section63",
    prompt: "Build a new SaaS marketing site and create a reusable pricing comparison table component.",
    expectedPrimary: "build",
    expectedScope: "greenfield",
    expectedReadOnly: false,
    expectedSecondaryIntents: ["component"],
  },
  {
    id: "S63-15",
    group: "section63",
    prompt: "Make it better.",
    expectedConfident: false,
    expectedReadOnly: false,
  },
  {
    id: "S63-16",
    group: "section63",
    prompt: "/formforge audit our production marketing site for contrast and Core Web Vitals",
    expectedPrimary: "audit",
    expectedScope: "incremental",
    expectedReadOnly: true,
    expectedSecondaryReqs: ["accessibility", "performance"],
  },

  // === 22 Paraphrase Cases ===
  {
    id: "PAR-01",
    group: "paraphrase",
    prompt: "Scaffold a fresh editorial magazine blog from scratch with refined serif typography.",
    expectedPrimary: "build",
    expectedScope: "greenfield",
    expectedReadOnly: false,
    expectedRegister: "editorial-read",
  },
  {
    id: "PAR-02",
    group: "paraphrase",
    prompt: "Design and build an interactive 3D WebGL portfolio showcase for an architecture studio.",
    expectedPrimary: "build",
    expectedScope: "greenfield",
    expectedReadOnly: false,
    expectedRegister: "expressive-showcase",
  },
  {
    id: "PAR-03",
    group: "paraphrase",
    prompt: "Launch a new waitlist landing page for an AI code review product.",
    expectedPrimary: "build",
    expectedScope: "greenfield",
    expectedReadOnly: false,
  },
  {
    id: "PAR-04",
    group: "paraphrase",
    prompt: "Spin up a brand new real-time observability and telemetry console.",
    expectedPrimary: "build",
    expectedScope: "greenfield",
    expectedReadOnly: false,
    expectedRegister: "operational-dense",
  },
  {
    id: "PAR-05",
    group: "paraphrase",
    prompt: "Revamp our entire corporate web app with a modern visual refresh.",
    expectedPrimary: "redesign",
    expectedScope: "major-redesign",
    expectedReadOnly: false,
  },
  {
    id: "PAR-06",
    group: "paraphrase",
    prompt: "Overhaul only the pricing section on our SaaS site.",
    expectedPrimary: "redesign",
    expectedScope: "section-redesign",
    expectedReadOnly: false,
  },
  {
    id: "PAR-07",
    group: "paraphrase",
    prompt: "Reimagine our login and onboarding page while preserving existing routing and API calls.",
    expectedPrimary: "redesign",
    expectedScope: "section-redesign",
    expectedReadOnly: false,
    expectedConstraints: ["preserve-application-logic"],
  },
  {
    id: "PAR-08",
    group: "paraphrase",
    prompt: "Modernize our entire legacy admin portal across all pages.",
    expectedPrimary: "redesign",
    expectedScope: "major-redesign",
    expectedReadOnly: false,
  },
  {
    id: "PAR-09",
    group: "paraphrase",
    prompt: "Don't overhaul the site — just repair the broken header dropdown on mobile viewports.",
    expectedPrimary: "refine",
    expectedScope: "bugfix",
    expectedReadOnly: false,
    forbiddenIntents: ["redesign"],
    expectedSecondaryReqs: ["responsive"],
  },
  {
    id: "PAR-10",
    group: "paraphrase",
    prompt: "Patch the overflowing pricing cards that get clipped on small screens.",
    expectedPrimary: "refine",
    expectedScope: "bugfix",
    expectedReadOnly: false,
    expectedSecondaryReqs: ["responsive"],
  },
  {
    id: "PAR-11",
    group: "paraphrase",
    prompt: "Tighten the spacing and clean up visual alignment on the user profile page.",
    expectedPrimary: "refine",
    expectedScope: "polish",
    expectedReadOnly: false,
  },
  {
    id: "PAR-12",
    group: "paraphrase",
    prompt: "Refine the typography hierarchy and make the hero quieter without adding new dependencies.",
    expectedPrimary: "refine",
    expectedScope: "polish",
    expectedReadOnly: false,
    expectedConstraints: ["no-new-dependencies"],
  },
  {
    id: "PAR-13",
    group: "paraphrase",
    prompt: "Add a filter and search bar to the existing orders table.",
    expectedPrimary: "refine",
    expectedScope: "feature-addition",
    expectedReadOnly: false,
  },
  {
    id: "PAR-14",
    group: "paraphrase",
    prompt: "Harden the checkout form for RTL localization and mobile touch targets.",
    expectedPrimary: "refine",
    expectedScope: "incremental",
    expectedReadOnly: false,
    expectedSecondaryReqs: ["i18n", "responsive"],
  },
  {
    id: "PAR-15",
    group: "paraphrase",
    prompt: "Design an accessible combobox component with ARIA attributes and keyboard navigation.",
    expectedPrimary: "component",
    expectedScope: "feature-addition",
    expectedReadOnly: false,
    expectedSecondaryReqs: ["accessibility"],
  },
  {
    id: "PAR-16",
    group: "paraphrase",
    prompt: "Build a reusable toast notification primitive for our design system.",
    expectedPrimary: "component",
    expectedScope: "feature-addition",
    expectedReadOnly: false,
  },
  {
    id: "PAR-17",
    group: "paraphrase",
    prompt: "Create a headless accordion component with smooth reduced-motion transitions.",
    expectedPrimary: "component",
    expectedScope: "feature-addition",
    expectedReadOnly: false,
    expectedSecondaryReqs: ["motion"],
  },
  {
    id: "PAR-18",
    group: "paraphrase",
    prompt: "Critique our documentation site UX and list all usability violations in a report.",
    expectedPrimary: "audit",
    expectedScope: "incremental",
    expectedReadOnly: true,
  },
  {
    id: "PAR-19",
    group: "paraphrase",
    prompt: "Diagnose Lighthouse LCP and CLS regressions on the landing page — report only.",
    expectedPrimary: "audit",
    expectedScope: "incremental",
    expectedReadOnly: true,
    expectedSecondaryReqs: ["performance", "read-only"],
  },
  {
    id: "PAR-20",
    group: "paraphrase",
    prompt: "Evaluate our storefront color contrast against WCAG 2.1 AA without touching any code.",
    expectedPrimary: "audit",
    expectedScope: "incremental",
    expectedReadOnly: true,
    expectedSecondaryReqs: ["accessibility", "read-only"],
  },
  {
    id: "PAR-21",
    group: "paraphrase",
    prompt: "Not sure whether to redesign the footer or just tweak its spacing.",
    expectedConfident: false,
    expectedReadOnly: false,
  },
  {
    id: "PAR-22",
    group: "paraphrase",
    prompt: "/formforge polish the dashboard table padding and hover states",
    expectedPrimary: "refine",
    expectedScope: "polish",
    expectedReadOnly: false,
  },

  // === 22 Held-Out Evaluation Cases ===
  {
    id: "HO-01",
    group: "held-out",
    prompt: "Develop a brand new boutique coffee roastery online shop with cart and checkout.",
    expectedPrimary: "build",
    expectedScope: "greenfield",
    expectedReadOnly: false,
    expectedRegister: "transactional-commerce",
  },
  {
    id: "HO-02",
    group: "held-out",
    prompt: "Create a new developer SDK documentation site and API handbook from scratch.",
    expectedPrimary: "build",
    expectedScope: "greenfield",
    expectedReadOnly: false,
    expectedRegister: "editorial-read",
  },
  {
    id: "HO-03",
    group: "held-out",
    prompt: "Bootstrap a new clinic appointment landing page with warm, approachable styling.",
    expectedPrimary: "build",
    expectedScope: "greenfield",
    expectedReadOnly: false,
    expectedRegister: "persuasive-marketing",
  },
  {
    id: "HO-04",
    group: "held-out",
    prompt: "Build a new interactive exhibition lookbook for a contemporary ceramics festival.",
    expectedPrimary: "build",
    expectedScope: "greenfield",
    expectedReadOnly: false,
    expectedRegister: "expressive-showcase",
  },
  {
    id: "HO-05",
    group: "held-out",
    prompt: "Rebrand and completely redesign our entire multi-page SaaS platform.",
    expectedPrimary: "redesign",
    expectedScope: "major-redesign",
    expectedReadOnly: false,
  },
  {
    id: "HO-06",
    group: "held-out",
    prompt: "Reskin the existing customer portal while keeping all existing business logic intact.",
    expectedPrimary: "redesign",
    expectedScope: "major-redesign",
    expectedReadOnly: false,
    expectedConstraints: ["preserve-application-logic"],
  },
  {
    id: "HO-07",
    group: "held-out",
    prompt: "Redesign only the sidebar navigation in our analytics workbench.",
    expectedPrimary: "redesign",
    expectedScope: "section-redesign",
    expectedReadOnly: false,
  },
  {
    id: "HO-08",
    group: "held-out",
    prompt: "Revamp just the checkout page to reduce form friction and improve conversion.",
    expectedPrimary: "redesign",
    expectedScope: "section-redesign",
    expectedReadOnly: false,
  },
  {
    id: "HO-09",
    group: "held-out",
    prompt: "Never rebuild from scratch or redesign the layout — just fix the flickering tooltip bug.",
    expectedPrimary: "refine",
    expectedScope: "bugfix",
    expectedReadOnly: false,
    forbiddenIntents: ["build", "redesign"],
    expectedConstraints: ["no-redesign", "no-greenfield-rebuild"],
  },
  {
    id: "HO-10",
    group: "held-out",
    prompt: "Resolve the misaligned submit button and overlapping footer on tablet screens.",
    expectedPrimary: "refine",
    expectedScope: "bugfix",
    expectedReadOnly: false,
    expectedSecondaryReqs: ["responsive"],
  },
  {
    id: "HO-11",
    group: "held-out",
    prompt: "Debug why the drawer won't close when pressing Escape on mobile.",
    expectedPrimary: "refine",
    expectedScope: "bugfix",
    expectedReadOnly: false,
    expectedSecondaryReqs: ["responsive"],
  },
  {
    id: "HO-12",
    group: "held-out",
    prompt: "Elevate the visual polish and micro-interactions on our pricing cards while keeping our existing palette.",
    expectedPrimary: "refine",
    expectedScope: "polish",
    expectedReadOnly: false,
    expectedConstraints: ["preserve-visual-tokens"],
    expectedSecondaryReqs: ["motion"],
  },
  {
    id: "HO-13",
    group: "held-out",
    prompt: "Optimize image lazy loading and bundle performance across the storefront.",
    expectedPrimary: "refine",
    expectedScope: "incremental",
    expectedReadOnly: false,
    expectedSecondaryReqs: ["performance"],
  },
  {
    id: "HO-14",
    group: "held-out",
    prompt: "Add pagination and empty states to the existing CRM contacts table.",
    expectedPrimary: "refine",
    expectedScope: "feature-addition",
    expectedReadOnly: false,
  },
  {
    id: "HO-15",
    group: "held-out",
    prompt: "Create a reusable command palette component with fuzzy search and keyboard navigation.",
    expectedPrimary: "component",
    expectedScope: "feature-addition",
    expectedReadOnly: false,
    expectedSecondaryReqs: ["accessibility"],
  },
  {
    id: "HO-16",
    group: "held-out",
    prompt: "Build an accessible popover widget for inline help hints.",
    expectedPrimary: "component",
    expectedScope: "feature-addition",
    expectedReadOnly: false,
  },
  {
    id: "HO-17",
    group: "held-out",
    prompt: "Implement a reusable accessible tabs primitive for our component kit.",
    expectedPrimary: "component",
    expectedScope: "feature-addition",
    expectedReadOnly: false,
  },
  {
    id: "HO-18",
    group: "held-out",
    prompt: "Perform a heuristic evaluation and design audit of our onboarding screens.",
    expectedPrimary: "audit",
    expectedScope: "incremental",
    expectedReadOnly: true,
  },
  {
    id: "HO-19",
    group: "held-out",
    prompt: "Inspect the admin console for accessibility issues without modifying any source files.",
    expectedPrimary: "audit",
    expectedScope: "incremental",
    expectedReadOnly: true,
    expectedSecondaryReqs: ["accessibility", "read-only"],
  },
  {
    id: "HO-20",
    group: "held-out",
    prompt: "Benchmark our homepage Core Web Vitals and list all defects — no code changes.",
    expectedPrimary: "audit",
    expectedScope: "incremental",
    expectedReadOnly: true,
    expectedSecondaryReqs: ["performance", "read-only"],
  },
  {
    id: "HO-21",
    group: "held-out",
    prompt: "Redesign the product detail page and run a full accessibility audit afterwards.",
    expectedPrimary: "redesign",
    expectedScope: "section-redesign",
    expectedReadOnly: false,
    expectedSecondaryIntents: ["audit"],
    expectedSecondaryReqs: ["accessibility"],
  },
  {
    id: "HO-22",
    group: "held-out",
    prompt: "Look at the UI.",
    expectedConfident: false,
    expectedReadOnly: false,
  },
];

describe("routing regression suite (60 labeled cases: Section 63 + paraphrases + held-out)", () => {
  test("achieves high accuracy across primary, secondary, scope, read-only, held-out, and canonical 15-ref compliance", () => {
    assert.ok(LABELED_CASES.length >= 55, `Expected >= 55 labeled cases, got ${LABELED_CASES.length}`);

    let primaryTotal = 0;
    let primaryCorrect = 0;

    let scopeTotal = 0;
    let scopeCorrect = 0;

    let secondaryTotal = 0;
    let secondaryRetained = 0;

    let readOnlyTotal = 0;
    let readOnlyPreserved = 0;

    let heldOutTotal = 0;
    let heldOutCorrect = 0;

    const failures = [];

    for (const tc of LABELED_CASES) {
      const res = classifyIntent(tc.prompt);

      // Every case MUST emit only the exact 15 canonical reference paths
      for (const ref of res.contextPlan.initialReads) {
        assert.ok(CANONICAL_15_REFS.has(ref), `${tc.id}: non-canonical initialRead "${ref}"`);
      }
      for (const cond of res.contextPlan.conditionalReads) {
        assert.ok(CANONICAL_15_REFS.has(cond.path), `${tc.id}: non-canonical conditionalRead "${cond.path}"`);
      }
      assert.equal(res.contextPlan.estimationMethod, "documented-runtime-estimator");

      let caseOk = true;

      if (tc.expectedPrimary) {
        primaryTotal += 1;
        if (res.primaryIntent === tc.expectedPrimary) {
          primaryCorrect += 1;
        } else {
          caseOk = false;
          failures.push(`${tc.id} primary: expected ${tc.expectedPrimary}, got ${res.primaryIntent}`);
        }
      }

      if (tc.expectedConfident === false) {
        if (res.confident !== false) {
          caseOk = false;
          failures.push(`${tc.id} ambiguity: expected confident=false, got true (primary=${res.primaryIntent})`);
        }
      }

      if (tc.expectedScope) {
        scopeTotal += 1;
        if (res.scope.id === tc.expectedScope) {
          scopeCorrect += 1;
        } else {
          caseOk = false;
          failures.push(`${tc.id} scope: expected ${tc.expectedScope}, got ${res.scope.id}`);
        }
      }

      if (tc.expectedReadOnly !== undefined) {
        if (tc.expectedReadOnly === true) {
          readOnlyTotal += 1;
          if (res.readOnly === true && res.primaryIntent === "audit") {
            readOnlyPreserved += 1;
          } else {
            caseOk = false;
            failures.push(`${tc.id} readOnly: expected readOnly=true & audit, got readOnly=${res.readOnly}, primary=${res.primaryIntent}`);
          }
        }
      }

      if (tc.expectedSecondaryIntents) {
        for (const sec of tc.expectedSecondaryIntents) {
          secondaryTotal += 1;
          if (res.secondaryIntents.includes(sec)) {
            secondaryRetained += 1;
          } else {
            caseOk = false;
            failures.push(`${tc.id} secondaryIntent: expected "${sec}" in [${res.secondaryIntents.join(", ")}]`);
          }
        }
      }

      if (tc.expectedSecondaryReqs) {
        for (const req of tc.expectedSecondaryReqs) {
          secondaryTotal += 1;
          if (res.secondaryRequirements.includes(req)) {
            secondaryRetained += 1;
          } else {
            caseOk = false;
            failures.push(`${tc.id} secondaryReq: expected "${req}" in [${res.secondaryRequirements.join(", ")}]`);
          }
        }
      }

      if (tc.forbiddenIntents) {
        for (const forb of tc.forbiddenIntents) {
          if (res.primaryIntent === forb || res.secondaryIntents.includes(forb)) {
            caseOk = false;
            failures.push(`${tc.id} forbiddenIntent: "${forb}" was not suppressed`);
          }
        }
      }

      if (tc.expectedConstraints) {
        const gotConstraints = res.preservationConstraints.map((c) => c.constraint);
        for (const c of tc.expectedConstraints) {
          if (!gotConstraints.includes(c)) {
            caseOk = false;
            failures.push(`${tc.id} constraint: expected "${c}" in [${gotConstraints.join(", ")}]`);
          }
        }
      }

      if (tc.expectedRegister) {
        if (res.registers.primary !== tc.expectedRegister) {
          caseOk = false;
          failures.push(`${tc.id} register: expected ${tc.expectedRegister}, got ${res.registers.primary}`);
        }
      }

      if (tc.group === "held-out") {
        heldOutTotal += 1;
        if (caseOk) {
          heldOutCorrect += 1;
        }
      }
    }

    const metrics = {
      totalCases: LABELED_CASES.length,
      primaryAccuracy: Number((primaryCorrect / primaryTotal).toFixed(4)),
      secondaryRetention: Number((secondaryRetained / secondaryTotal).toFixed(4)),
      scopeAccuracy: Number((scopeCorrect / scopeTotal).toFixed(4)),
      readOnlyPreservation: Number((readOnlyPreserved / readOnlyTotal).toFixed(4)),
      heldOutAccuracy: Number((heldOutCorrect / heldOutTotal).toFixed(4)),
      counts: {
        primary: `${primaryCorrect}/${primaryTotal}`,
        secondary: `${secondaryRetained}/${secondaryTotal}`,
        scope: `${scopeCorrect}/${scopeTotal}`,
        readOnly: `${readOnlyPreserved}/${readOnlyTotal}`,
        heldOut: `${heldOutCorrect}/${heldOutTotal}`,
      },
    };

    // Report metrics cleanly for test logs and handoff verification
    console.log("ROUTING_REGRESSION_METRICS:", JSON.stringify(metrics));

    assert.deepEqual(failures, [], `Routing regression failures:\n${failures.join("\n")}`);
    assert.ok(metrics.primaryAccuracy >= 0.95, `Primary accuracy too low: ${metrics.primaryAccuracy}`);
    assert.ok(metrics.secondaryRetention >= 0.95, `Secondary retention too low: ${metrics.secondaryRetention}`);
    assert.ok(metrics.scopeAccuracy >= 0.95, `Scope accuracy too low: ${metrics.scopeAccuracy}`);
    assert.equal(metrics.readOnlyPreservation, 1, `Read-only preservation must be 100%: ${metrics.readOnlyPreservation}`);
    assert.ok(metrics.heldOutAccuracy >= 0.95, `Held-out accuracy too low: ${metrics.heldOutAccuracy}`);
  });
});
