import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import {
  CANONICAL_BUDGET_PROFILES,
  CANONICAL_DESIGN_DIMENSIONS,
  CANONICAL_INTENTS,
  CANONICAL_REGISTERS,
  CANONICAL_SCOPES,
  ESTIMATION_METHOD,
  classifyIntent,
  estimateTokens,
  routeTask,
  runRouteCommand,
} from "../../skills/formforge/scripts/lib/route/classifier.mjs";
import { validateEnvelope } from "../../skills/formforge/scripts/lib/core/schema.mjs";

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

function assertCanonicalContextPlan(contextPlan) {
  assert.equal(contextPlan.estimationMethod, "documented-runtime-estimator");
  assert.ok(Array.isArray(contextPlan.initialReads) && contextPlan.initialReads.length >= 1);
  assert.ok(Array.isArray(contextPlan.conditionalReads));
  assert.ok(Number.isInteger(contextPlan.estimatedInitialTokens) && contextPlan.estimatedInitialTokens > 0);

  const initialSet = new Set(contextPlan.initialReads);
  for (const ref of contextPlan.initialReads) {
    assert.ok(CANONICAL_15_REFS.has(ref), `Non-canonical initialRead: ${ref}`);
  }
  for (const cond of contextPlan.conditionalReads) {
    assert.ok(CANONICAL_15_REFS.has(cond.path), `Non-canonical conditionalRead: ${cond.path}`);
    assert.ok(!initialSet.has(cond.path), `Duplicate path in conditionalReads and initialReads: ${cond.path}`);
    assert.ok(typeof cond.trigger === "string" && cond.trigger.length > 0);
  }
}

describe("classifier: estimateTokens", () => {
  test("computes conservative max(ceil(words*1.35), ceil(bytes/3.8)) with documented method", () => {
    assert.deepEqual(estimateTokens(""), { estimatedTokens: 0, method: ESTIMATION_METHOD });
    assert.deepEqual(estimateTokens("   \n\t "), { estimatedTokens: 0, method: ESTIMATION_METHOD });

    const sample = "Build a fast, accessible SaaS landing page with clear pricing tiers.";
    const res = estimateTokens(sample);
    assert.equal(res.method, "documented-runtime-estimator");
    const expected = Math.max(Math.ceil(11 * 1.35), Math.ceil(Buffer.byteLength(sample, "utf8") / 3.8));
    assert.equal(res.estimatedTokens, expected);
  });
});

describe("classifier: 5 canonical intents, negation, multi-intent, and ambiguity", () => {
  test("classifies all 5 canonical intents cleanly", () => {
    assert.deepEqual(CANONICAL_INTENTS, ["build", "redesign", "refine", "component", "audit"]);

    const b = classifyIntent("Build a brand new SaaS marketing landing page from scratch");
    assert.equal(b.primaryIntent, "build");
    assert.equal(b.confident, true);
    assert.equal(b.readOnly, false);

    const r = classifyIntent("Complete visual redesign of our outdated customer dashboard");
    assert.equal(r.primaryIntent, "redesign");
    assert.equal(r.confident, true);

    const f = classifyIntent("Polish the card spacing and improve contrast on the settings page");
    assert.equal(f.primaryIntent, "refine");
    assert.equal(f.confident, true);

    const c = classifyIntent("Create a reusable accessible date picker component with keyboard support");
    assert.equal(c.primaryIntent, "component");
    assert.equal(c.confident, true);

    const a = classifyIntent("Run a WCAG AA accessibility audit on our checkout flow");
    assert.equal(a.primaryIntent, "audit");
    assert.equal(a.readOnly, true);
    assert.equal(a.confident, true);
  });

  test("handles negation accurately: 'Do not redesign anything. Fix the mobile menu.'", () => {
    const res = classifyIntent("Do not redesign anything. Fix the mobile menu.");
    assert.equal(res.primaryIntent, "refine");
    assert.equal(res.scope.id, "bugfix");
    assert.ok(!res.secondaryIntents.includes("redesign"));
    assert.ok(res.suppressedIntents.includes("redesign"));
    assert.ok(res.preservationConstraints.some((c) => c.constraint === "no-redesign"));
    assert.ok(res.secondaryRequirements.includes("responsive"));
    assertCanonicalContextPlan(res.contextPlan);
  });

  test("enforces read-only constraint when prompt forbids modifying source files", () => {
    const res = classifyIntent("Inspect the storefront and suggest redesign improvements without modifying source files.");
    assert.equal(res.primaryIntent, "audit");
    assert.equal(res.readOnly, true);
    assert.ok(res.preservationConstraints.some((c) => c.constraint === "read-only-no-source-modifications"));
    assert.ok(res.secondaryRequirements.includes("read-only"));
    assert.equal(res.budgetProfile.id, "small-edit");
    assertCanonicalContextPlan(res.contextPlan);
  });

  test("extracts preservation constraints without distorting primary intent", () => {
    const res = classifyIntent(
      "Redesign the hero section without changing application logic and keep the existing colors.",
    );
    assert.equal(res.primaryIntent, "redesign");
    assert.equal(res.scope.id, "section-redesign");
    const constraints = res.preservationConstraints.map((c) => c.constraint);
    assert.ok(constraints.includes("preserve-application-logic"));
    assert.ok(constraints.includes("preserve-visual-tokens"));
  });

  test("retains secondary intents on genuine multi-intent prompts", () => {
    const res = classifyIntent(
      "Redesign the billing dashboard and run a full WCAG accessibility audit on every route.",
    );
    assert.equal(res.primaryIntent, "redesign");
    assert.ok(res.secondaryIntents.includes("audit"));
    assert.ok(res.secondaryRequirements.includes("accessibility"));
    assert.ok(res.contextPlan.conditionalReads.some((r) => r.path === "references/workflows/audit.md"));
  });

  test("flags underspecified or hedged prompts as ambiguous with safest reversible recommendation", () => {
    const vague = classifyIntent("Make it better");
    assert.equal(vague.confident, false);
    assert.ok(vague.candidates.length >= 2);
    assert.ok(vague.ambiguities.length >= 1);
    assert.ok(vague.safestRecommendation);
    assert.equal(vague.safestRecommendation.readOnly, true);
    assert.ok(vague.contextPlan.initialReads.includes("references/INDEX.md"));

    const hedged = classifyIntent("Not sure whether we should redesign the homepage or just polish the spacing");
    assert.equal(hedged.confident, false);
    assert.ok(hedged.ambiguities.length >= 1);
    assert.ok(hedged.safestRecommendation);
  });
});

describe("classifier: 7 scopes, 4 budget profiles, 8 non-binding dimensions, 5 composable registers", () => {
  test("maps all 7 canonical exploration scopes with recommendedExploration text", () => {
    assert.equal(CANONICAL_SCOPES.length, 7);

    const cases = [
      ["Build a new SaaS landing page from scratch", "greenfield"],
      ["Complete redesign of the entire web application", "major-redesign"],
      ["Redesign just the pricing section on our homepage", "section-redesign"],
      ["Add a reusable command palette component to the app", "feature-addition"],
      ["Run an accessibility pass across the existing dashboard", "incremental"],
      ["Polish the typography and spacing on our article cards", "polish"],
      ["Fix the broken mobile dropdown menu that won't close", "bugfix"],
    ];

    for (const [prompt, expectedScope] of cases) {
      const res = classifyIntent(prompt);
      assert.equal(res.scope.id, expectedScope, `Prompt "${prompt}" expected scope ${expectedScope}, got ${res.scope.id}`);
      assert.ok(typeof res.scope.recommendedExploration === "string" && res.scope.recommendedExploration.length > 20);
    }
  });

  test("maps all 4 canonical budget profiles with exact limits", () => {
    assert.equal(CANONICAL_BUDGET_PROFILES.length, 4);

    const small = classifyIntent("Fix the misaligned submit button");
    assert.equal(small.budgetProfile.id, "small-edit");
    assert.equal(small.budgetProfile.maxSteps, 4);
    assert.equal(small.budgetProfile.maxFileEdits, 3);
    assert.equal(small.budgetProfile.maxDurationMs, 180000);

    const standard = classifyIntent("Build a landing page for an indie coffee roaster");
    assert.equal(standard.budgetProfile.id, "standard-site");
    assert.equal(standard.budgetProfile.maxSteps, 12);
    assert.equal(standard.budgetProfile.maxFileEdits, 8);
    assert.equal(standard.budgetProfile.maxDurationMs, 600000);

    const multiPage = classifyIntent("Build a multi-page ecommerce storefront with cart and checkout flow");
    assert.equal(multiPage.budgetProfile.id, "multi-page-app");
    assert.equal(multiPage.budgetProfile.maxSteps, 24);
    assert.equal(multiPage.budgetProfile.maxFileEdits, 14);
    assert.equal(multiPage.budgetProfile.maxDurationMs, 1200000);

    const complex = classifyIntent("Full visual overhaul and complete redesign of the entire SaaS platform");
    assert.equal(complex.budgetProfile.id, "complex-redesign");
    assert.equal(complex.budgetProfile.maxSteps, 30);
    assert.equal(complex.budgetProfile.maxFileEdits, 16);
    assert.equal(complex.budgetProfile.maxDurationMs, 1500000);
  });

  test("produces all 8 non-binding design dimensions with valid task-semantic priors", () => {
    assert.equal(CANONICAL_DESIGN_DIMENSIONS.length, 8);

    const ops = classifyIntent("Build a real-time telemetry and observability dashboard for incident monitoring");
    assert.equal(ops.designDimensions.nonBinding, true);
    for (const dim of CANONICAL_DESIGN_DIMENSIONS) {
      const entry = ops.designDimensions[dim];
      assert.ok(entry, `Missing dimension ${dim}`);
      assert.equal(entry.binding, false);
      assert.ok(entry.allowedValues.includes(entry.value));
    }
    assert.equal(ops.designDimensions.density.value, "dense");
    assert.equal(ops.designDimensions.operationalEfficiency.value, "mission-critical");
    assert.equal(ops.designDimensions.mediaProminence.value, "minimal");

    const showcase = classifyIntent("Create an immersive WebGL 3D exhibition showcase with choreographed scroll-driven motion");
    assert.equal(showcase.designDimensions.immersion.value, "full-bleed");
    assert.equal(showcase.designDimensions.motionIntensity.value, "choreographed");
  });

  test("composes 5 surface registers including primary + secondary combinations", () => {
    assert.equal(CANONICAL_REGISTERS.length, 5);

    const marketing = classifyIntent("Build a SaaS product launch landing page with waitlist signup");
    assert.equal(marketing.registers.primary, "persuasive-marketing");

    const ops = classifyIntent("Build an admin console and analytics dashboard for billing operations");
    assert.equal(ops.registers.primary, "operational-dense");

    const editorial = classifyIntent("Create a developer documentation site and technical API reference");
    assert.equal(editorial.registers.primary, "editorial-read");

    const showcase = classifyIntent("Build a creative studio portfolio and interactive exhibition showcase");
    assert.equal(showcase.registers.primary, "expressive-showcase");

    const commerce = classifyIntent("Build an online storefront with product pages, shopping cart, and checkout");
    assert.equal(commerce.registers.primary, "transactional-commerce");

    // Composable multi-register example
    const hybrid = classifyIntent("Build a luxury fashion editorial lookbook storefront with shopping cart and checkout");
    assert.equal(hybrid.registers.composable, true);
    assert.ok(hybrid.registers.primary !== null);
    assert.ok(hybrid.registers.secondary.length >= 1);
    assertCanonicalContextPlan(hybrid.contextPlan);
  });
});

describe("classifier: routeTask & runRouteCommand CLI envelope", () => {
  test("runRouteCommand returns a valid Envelope v1.1.0 and handles errors with exitCode 2", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ff-route-cli-"));
    fs.writeFileSync(path.join(tmpDir, "index.html"), "<html><body>Hello</body></html>", "utf8");
    try {
      const okRes = await runRouteCommand([
        "--intent",
        "Polish the typography and contrast without changing layout",
        "--project",
        tmpDir,
        "--json",
      ]);
      assert.equal(okRes.exitCode, 0);
      assert.equal(okRes.envelope.ok, true);
      assert.equal(okRes.envelope.command, "route");
      const check = validateEnvelope(okRes.envelope);
      assert.equal(check.valid, true, `Envelope validation errors: ${JSON.stringify(check.errors)}`);

      const badArgsRes = await runRouteCommand(["--project", tmpDir]);
      assert.equal(badArgsRes.exitCode, 2);
      assert.equal(badArgsRes.envelope.ok, false);
      assert.equal(validateEnvelope(badArgsRes.envelope).valid, true);

      const missingProjRes = await runRouteCommand([
        "--intent",
        "Audit accessibility",
        "--project",
        path.join(tmpDir, "does-not-exist"),
      ]);
      assert.equal(missingProjRes.exitCode, 2);
      assert.equal(missingProjRes.envelope.ok, false);
      assert.equal(validateEnvelope(missingProjRes.envelope).valid, true);

      // Direct routeTask check
      const direct = routeTask({ intent: "Audit the site without modifying files", projectDir: tmpDir });
      assert.equal(direct.primaryIntent, "audit");
      assert.equal(direct.readOnly, true);
      assert.equal(direct.projectInspection.exists, true);
      assertCanonicalContextPlan(direct.contextPlan);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
