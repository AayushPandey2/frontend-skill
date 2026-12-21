import test from "node:test";
import assert from "node:assert/strict";
import { FormforgeError, EXIT_CODES } from "../../skills/formforge/scripts/lib/core/errors.mjs";
import {
  SKIP_ROUTE_REASONS,
  discoverAndPrioritizeRoutes,
  validateMaxRoutes,
} from "../../skills/formforge/scripts/lib/verify/probe-v3.mjs";

test("validateMaxRoutes removes hard 4-route cap, defaults to 8, and rejects invalid values with BAD_ARGS (exit 2)", () => {
  assert.equal(validateMaxRoutes(undefined), 8);
  assert.equal(validateMaxRoutes(12), 12);
  assert.equal(validateMaxRoutes("64"), 64);

  for (const invalid of [0, -1, 65, 2.5, "abc"]) {
    assert.throws(
      () => validateMaxRoutes(invalid),
      (err) => err instanceof FormforgeError && err.code === "BAD_ARGS" && err.exitCode === EXIT_CODES.BAD_ARGS,
    );
  }
});

test("TC-03 covers 10-route Meridian Ops app completely when maxRoutes=12 and caps cleanly at default maxRoutes=8 with BUDGET_CAP", async () => {
  const meridianRoutes = [
    "/",
    "/dashboard",
    "/deployments",
    "/incidents",
    "/services",
    "/metrics",
    "/logs",
    "/settings",
    "/pricing",
    "/docs",
  ];

  // Default maxRoutes = 8 (no longer capped at 4!)
  const defaultPlan = await discoverAndPrioritizeRoutes(meridianRoutes);
  assert.equal(defaultPlan.maxRoutes, 8);
  assert.equal(defaultPlan.routesToTest.length, 8);
  assert.equal(defaultPlan.untestedRoutes.length, 2);
  assert.ok(defaultPlan.untestedRoutes.every((u) => u.reason === SKIP_ROUTE_REASONS.BUDGET_CAP));

  // Expanded maxRoutes = 12 covers all 10 routes
  const fullPlan = await discoverAndPrioritizeRoutes(meridianRoutes, { maxRoutes: 12 });
  assert.equal(fullPlan.routesToTest.length, 10);
  assert.equal(fullPlan.untestedRoutes.length, 0);
});

test("TC-03 enforces strict priority order: required journeys > explicit --routes > critical > / > transactional > template-distinct > duplicates", async () => {
  const discovered = [
    { href: "/blog/post-1" },
    { href: "/blog/post-2" },
    { href: "/blog/post-3" },
    { href: "/pricing" },
    { href: "/" },
    { href: "/dashboard" },
    { href: "/about" },
  ];

  const plan = await discoverAndPrioritizeRoutes(discovered, {
    maxRoutes: 6,
    explicitRoutes: ["/custom-flow"],
    requiredJourneys: [{ id: "onboarding-journey", route: "/onboarding" }],
  });

  // 1. /onboarding (required journey)
  // 2. /custom-flow (explicit --routes)
  // 3. /dashboard (critical functional)
  // 4. / (entry)
  // 5. /pricing (transactional)
  // 6. /blog/post-1 or /about (template-distinct, while /blog/post-2 & /blog/post-3 are duplicate templates)
  assert.equal(plan.routesToTest[0], "/onboarding");
  assert.equal(plan.routesToTest[1], "/custom-flow");
  assert.equal(plan.routesToTest[2], "/dashboard");
  assert.equal(plan.routesToTest[3], "/");
  assert.equal(plan.routesToTest[4], "/pricing");
  assert.equal(plan.routesToTest.length, 6);

  const dupSkips = plan.untestedRoutes.filter((u) => u.reason === SKIP_ROUTE_REASONS.TEMPLATE_DUPLICATE);
  assert.equal(dupSkips.length, 2);
  assert.deepEqual(
    dupSkips.map((d) => d.route).sort(),
    ["/blog/post-2", "/blog/post-3"],
  );
  assert.equal(plan.untestedCriticalRequirements.length, 0);
});

test("TC-03 tracks untestedCriticalRequirements when a required journey is skipped by budget cap", async () => {
  const plan = await discoverAndPrioritizeRoutes(["/", "/about"], {
    maxRoutes: 1,
    requiredJourneys: [
      { id: "auth-login", route: "/login" },
      { id: "checkout-submit", route: "/checkout" },
    ],
  });

  assert.deepEqual(plan.routesToTest, ["/login"]);
  assert.deepEqual(plan.untestedCriticalRequirements, ["checkout-submit"]);
  assert.ok(plan.untestedRoutes.some((u) => u.route === "/checkout" && u.reason === SKIP_ROUTE_REASONS.BUDGET_CAP));
});

test("TC-03 discovers same-origin links from a mock pageHandle and rejects invalid explicit --routes", async () => {
  const mockPage = {
    url: () => "http://127.0.0.1:4173/",
    async evaluate(_fn, arg) {
      assert.equal(arg.op, "discoverLinks");
      return [
        { href: "/", inNav: true },
        { href: "/features", inNav: true },
        { href: "/items/101", inNav: false },
        { href: "/items/102", inNav: false },
        { href: "https://external.example.org/out", inNav: false },
        { href: "mailto:hello@example.com", inNav: false },
      ];
    },
  };

  const plan = await discoverAndPrioritizeRoutes(mockPage, { maxRoutes: 3 });
  assert.equal(plan.routesDiscovered.includes("https://external.example.org/out"), false);
  assert.deepEqual(plan.routesToTest, ["/", "/features", "/items/101"]);
  assert.deepEqual(plan.untestedRoutes, [{ route: "/items/102", reason: SKIP_ROUTE_REASONS.TEMPLATE_DUPLICATE }]);

  await assert.rejects(
    () => discoverAndPrioritizeRoutes([], { explicitRoutes: ["https://other-origin.example.com/bad"] }),
    (err) => err instanceof FormforgeError && err.code === "BAD_ARGS" && err.exitCode === EXIT_CODES.BAD_ARGS,
  );
});
