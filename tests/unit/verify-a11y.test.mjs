import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  A11Y_RULE_STATUS,
  evaluateDomContrastSamples,
  mapAxeResults,
  normalizeRuleOutcome,
  resolveAxeCore,
  resolveBackgroundLayers,
  runA11yVerification,
  summarizeRuleStatuses,
  verifyReducedMotion,
} from "../../skills/formforge/scripts/lib/verify/a11y.mjs";
import { APCA_VERSION, evaluateWcagPair, apcaContrast } from "../../skills/formforge/scripts/lib/tokens/contrast.mjs";
import { validateSchema } from "../../skills/formforge/scripts/lib/core/schema.mjs";

function assertValidIssues(issues) {
  assert.ok(Array.isArray(issues));
  for (const issue of issues) {
    const res = validateSchema("issue", issue);
    assert.equal(res.valid, true, `Invalid issue ${issue.id}: ${JSON.stringify(res.errors)}`);
  }
}

describe("verify/a11y — Accessibility, TC-06 Contrast & Reduced-Motion", () => {
  it("reports NOT_INSTALLED when axe-core is absent and AVAILABLE when resolvable", () => {
    const missing = resolveAxeCore({
      requireResolve: () => {
        const err = new Error("Cannot find module 'axe-core/axe.min.js'");
        err.code = "MODULE_NOT_FOUND";
        throw err;
      },
    });
    assert.equal(missing.installed, false);
    assert.equal(missing.status, "NOT_INSTALLED");
    assert.equal(missing.path, null);

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ff-axe-mock-"));
    try {
      const fakeAxePath = path.join(tmpDir, "axe.min.js");
      fs.writeFileSync(fakeAxePath, "window.axe = { run: async () => ({}) };");
      const found = resolveAxeCore({ requireResolve: () => fakeAxePath });
      assert.equal(found.installed, true);
      assert.equal(found.status, "AVAILABLE");
      assert.equal(found.path, fakeAxePath);
      assert.ok(found.source.includes("window.axe"));
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("maps all rule outcomes strictly and never counts INCOMPLETE as PASS", () => {
    assert.equal(normalizeRuleOutcome("passes"), A11Y_RULE_STATUS.PASS);
    assert.equal(normalizeRuleOutcome("violation"), A11Y_RULE_STATUS.VIOLATION);
    assert.equal(normalizeRuleOutcome("incomplete"), A11Y_RULE_STATUS.INCOMPLETE);
    assert.equal(normalizeRuleOutcome("inapplicable"), A11Y_RULE_STATUS.INAPPLICABLE);
    assert.equal(normalizeRuleOutcome("skipped"), A11Y_RULE_STATUS.NOT_TESTED);
    assert.equal(normalizeRuleOutcome("blocked"), A11Y_RULE_STATUS.BLOCKED);

    const mapped = mapAxeResults({
      passes: [{ id: "html-has-lang", description: "Has lang", help: "ok", nodes: [] }],
      violations: [
        {
          id: "image-alt",
          impact: "critical",
          description: "Images must have alt",
          help: "Add alt",
          nodes: [{ target: ["img.hero"], html: "<img class='hero'>", failureSummary: "Missing alt" }],
        },
      ],
      incomplete: [
        {
          id: "color-contrast",
          impact: "serious",
          description: "Contrast cannot be determined",
          help: "Check manually",
          nodes: [{ target: [".banner"], html: "<div class='banner'>", failureSummary: "Background image" }],
        },
      ],
      inapplicable: [{ id: "frame-title", description: "Frames", help: "ok", nodes: [] }],
    });

    const summary = summarizeRuleStatuses(mapped);
    assert.equal(summary.pass, 1);
    assert.equal(summary.violation, 1);
    assert.equal(summary.incomplete, 1);
    assert.equal(summary.inapplicable, 1);
    assert.equal(summary.totalRules, 4);
    assert.notEqual(summary.pass, 2, "INCOMPLETE must never count as PASS");
  });

  it("evaluates TC-06 contrast reusing contrast.mjs and marks gradient/image/unresolved surfaces as REQUIRES_RENDERED_EVIDENCE", () => {
    const result = evaluateDomContrastSamples(
      [
        {
          id: "body-solid",
          selector: "p.body",
          tagName: "p",
          textSample: "Hello world",
          fg: "rgb(17, 17, 17)",
          bg: "rgb(255, 255, 255)",
          backgroundImage: "none",
          fontSizePx: 16,
          fontWeight: "400",
        },
        {
          id: "near-boundary-fail",
          selector: "p.muted",
          tagName: "p",
          textSample: "Muted text",
          fg: "#777777",
          bg: "#ffffff",
          backgroundImage: "none",
          fontSizePx: 16,
          fontWeight: "400",
        },
        {
          id: "hero-gradient",
          selector: "h1.hero",
          tagName: "h1",
          textSample: "Hero Title",
          fg: "rgb(255, 255, 255)",
          bg: "rgba(0, 0, 0, 0)",
          backgroundImage: "linear-gradient(135deg, #111827, #312e81)",
          fontSizePx: 48,
          fontWeight: "700",
        },
        {
          id: "hero-image-bg",
          selector: "h2.banner",
          tagName: "h2",
          textSample: "Photo overlay",
          fg: "#ffffff",
          bg: "rgba(0, 0, 0, 0)",
          backgroundImage: "url(/hero.jpg)",
          fontSizePx: 32,
          fontWeight: "600",
        },
        {
          id: "translucent-unresolved",
          selector: ".glass-chip",
          tagName: "span",
          textSample: "Badge",
          fg: "#111111",
          bg: "rgba(255, 255, 255, 0.45)",
          backgroundImage: "none",
          fontSizePx: 14,
          fontWeight: "500",
        },
        {
          id: "composited-over-white",
          selector: ".scrim-card",
          tagName: "p",
          textSample: "Composited",
          fg: "#111111",
          backgroundImage: "none",
          backgroundLayers: [
            { backgroundColor: "rgba(0, 0, 0, 0)", backgroundImage: "none" },
            { backgroundColor: "rgba(0, 0, 0, 0.1)", backgroundImage: "none" },
            { backgroundColor: "rgb(255, 255, 255)", backgroundImage: "none" },
          ],
          fontSizePx: 16,
          fontWeight: "400",
        },
      ],
      { targetLevel: "AA" },
    );

    assert.equal(result.wcagNormative.normative, true);
    assert.equal(result.apcaAdvisory.normative, false);
    assert.equal(result.apcaAdvisory.advisoryOnly, true);
    assert.equal(result.apcaAdvisory.implementationVersion, APCA_VERSION);
    assert.equal(result.requiresPixelInspection, true);
    assert.equal(result.wcagNormative.passedCount, 2);
    assert.equal(result.wcagNormative.failedCount, 1);
    assert.equal(result.wcagNormative.requiresRenderedEvidenceCount, 3);

    // Exact parity with tokens/contrast.mjs
    const bodyItem = result.items.find((x) => x.id === "body-solid");
    const expectedWcag = evaluateWcagPair({ id: "body-solid", fg: "rgb(17, 17, 17)", bg: "rgb(255, 255, 255)", role: "normal-text" });
    const expectedApca = apcaContrast("rgb(17, 17, 17)", "rgb(255, 255, 255)");
    assert.equal(bodyItem.wcagNormative.ratio, expectedWcag.ratio);
    assert.equal(bodyItem.apcaAdvisory.lc, expectedApca.lc);
    assert.equal(bodyItem.apcaAdvisory.normative, false);
    assert.equal(bodyItem.apcaAdvisory.advisoryOnly, true);

    // Gradient, image, and unresolved translucent surfaces NEVER invent 0.0
    for (const id of ["hero-gradient", "hero-image-bg", "translucent-unresolved"]) {
      const item = result.items.find((x) => x.id === id);
      assert.equal(item.backgroundType, "gradient-or-image");
      assert.equal(item.wcagNormative.status, "REQUIRES_RENDERED_EVIDENCE");
      assert.equal(item.wcagNormative.normative, true);
      assert.equal(item.wcagNormative.ratio, null);
      assert.equal(item.apcaAdvisory.status, "REQUIRES_RENDERED_EVIDENCE");
      assert.equal(item.apcaAdvisory.normative, false);
      assert.equal(item.apcaAdvisory.advisoryOnly, true);
      assert.equal(item.apcaAdvisory.implementationVersion, "0.0.98G-4g");
      assert.equal(item.requiresPixelInspection, true);
    }

    // Ancestor gradient detection
    const ancestorGrad = resolveBackgroundLayers([
      { backgroundColor: "rgba(0, 0, 0, 0)", backgroundImage: "none" },
      { backgroundColor: "rgb(255, 255, 255)", backgroundImage: "radial-gradient(#fff, #000)" },
    ]);
    assert.equal(ancestorGrad.resolved, false);
    assert.equal(ancestorGrad.backgroundType, "gradient-or-image");
  });

  it("runs built-in zero-dependency checks when axe-core is NOT_INSTALLED and emits valid issue schema records", async () => {
    const reducedCalls = [];
    const mockPage = {
      url: () => "http://127.0.0.1:4173/",
      async setReducedMotion(enabled) {
        reducedCalls.push(enabled);
        return { supported: true };
      },
      async evaluate(fn, arg) {
        const src = fn.toString();
        if (src.includes("collectBuiltInDomA11yAndContrast") || src.includes("heading-order")) {
          return {
            checks: [
              { ruleId: "html-has-lang", status: "PASS", impact: "serious", description: "Has lang", nodes: [] },
              {
                ruleId: "image-alt",
                status: "VIOLATION",
                impact: "critical",
                description: "Images must have alt",
                nodes: [{ selector: "img.logo", html: "<img class='logo'>", failureSummary: "Missing alt" }],
              },
              {
                ruleId: "focus-visible-style",
                status: "INCOMPLETE",
                impact: "serious",
                description: "Focus styles",
                nodes: [],
              },
            ],
            contrastSamples: [
              {
                id: "hero-grad",
                selector: ".hero-title",
                tagName: "h1",
                textSample: "Welcome",
                fg: "#ffffff",
                bg: "rgba(0, 0, 0, 0)",
                backgroundImage: "linear-gradient(#000, #333)",
                fontSizePx: 40,
                fontWeight: "700",
              },
            ],
          };
        }
        // verifyReducedMotion evaluate
        return {
          mediaQueryMatched: true,
          longAnimations: [],
          stuckHiddenControls: [],
          essentialControlCount: 3,
          essentialControlsUsable: true,
        };
      },
    };

    const report = await runA11yVerification(mockPage, {
      route: "/",
      viewport: { width: 1440, height: 900, deviceScaleFactor: 1 },
      requireResolve: () => {
        throw new Error("not installed");
      },
    });

    assert.equal(report.axeStatus, "NOT_INSTALLED");
    assert.equal(report.ok, false);
    assert.equal(report.summary.pass, 1);
    assert.equal(report.summary.violation, 1);
    assert.equal(report.summary.incomplete, 1);
    assert.deepEqual(reducedCalls, [true, false]);
    assert.equal(report.reducedMotion.status, "PASS");
    assert.equal(report.contrast.requiresPixelInspection, true);
    assertValidIssues(report.issues);
  });

  it("integrates optional axe-core when available without counting incomplete as pass", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ff-axe-run-"));
    try {
      const fakeAxePath = path.join(tmpDir, "axe.min.js");
      fs.writeFileSync(fakeAxePath, "/* mock axe */");

      const mockPage = {
        async setReducedMotion() {
          return { supported: true };
        },
        async evaluate(fn) {
          const src = fn.toString();
          if (src.includes("window.axe.run")) {
            return {
              testEngine: { version: "4.9.1" },
              passes: [{ id: "landmark-one-main", description: "One main", help: "ok", nodes: [] }],
              violations: [],
              incomplete: [
                {
                  id: "color-contrast",
                  impact: "serious",
                  description: "Needs review",
                  help: "Verify background",
                  nodes: [{ target: [".pill"], html: "<span class='pill'>", failureSummary: "Gradient" }],
                },
              ],
              inapplicable: [],
            };
          }
          if (src.includes("heading-order")) {
            return {
              checks: [{ ruleId: "heading-order", status: "PASS", impact: "moderate", description: "ok", nodes: [] }],
              contrastSamples: [],
            };
          }
          return {
            mediaQueryMatched: true,
            longAnimations: [],
            stuckHiddenControls: [],
            essentialControlCount: 2,
            essentialControlsUsable: true,
          };
        },
      };

      const report = await runA11yVerification(mockPage, {
        route: "/pricing",
        requireResolve: () => fakeAxePath,
      });

      assert.equal(report.axeStatus, "AVAILABLE");
      assert.equal(report.axeVersion, "4.9.1");
      assert.equal(report.ok, true);
      assert.equal(report.summary.pass, 2);
      assert.equal(report.summary.incomplete, 1);
      assert.ok(report.issues.some((i) => i.status === "INCOMPLETE"));
      assertValidIssues(report.issues);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("verifies reduced-motion and catches unreduced animations and stuck hidden controls", async () => {
    const calls = [];
    const failingMotionPage = {
      async setReducedMotion(enabled) {
        calls.push(enabled);
        return { supported: true };
      },
      async evaluate() {
        return {
          mediaQueryMatched: true,
          longAnimations: [
            {
              tagName: "div",
              id: "hero-orb",
              animationName: "floatSlow",
              animationDurationMs: 4000,
              animationIterationCount: "infinite",
              transitionDurationMs: 0,
            },
          ],
          stuckHiddenControls: [
            {
              tagName: "button",
              id: "cta-start",
              text: "Get Started",
              opacity: "0",
              visibility: "visible",
              pointerEvents: "auto",
            },
          ],
          essentialControlCount: 4,
          essentialControlsUsable: false,
        };
      },
    };

    const res = await verifyReducedMotion(failingMotionPage, { route: "/landing" });
    assert.deepEqual(calls, [true, false]);
    assert.equal(res.status, A11Y_RULE_STATUS.VIOLATION);
    assert.equal(res.essentialControlsUsable, false);
    assert.equal(res.issues.length, 2);
    assertValidIssues(res.issues);

    const unsupportedRes = await verifyReducedMotion({
      setReducedMotion: async () => ({ supported: false, reason: "no-cdp" }),
      evaluate: async () => ({}),
    });
    assert.equal(unsupportedRes.status, A11Y_RULE_STATUS.NOT_TESTED);
  });
});
