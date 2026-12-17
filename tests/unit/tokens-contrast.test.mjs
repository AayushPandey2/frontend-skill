import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  APCA_VERSION,
  apcaContrast,
  compositeOver,
  evaluateApcaReport,
  evaluateWcagPair,
  evaluateWcagReport,
  relativeLuminance,
  wcagContrastRatio,
} from "../../skills/formforge/scripts/lib/tokens/contrast.mjs";

function assertClose(actual, expected, tol = 1e-3, msg = "") {
  assert.ok(
    Math.abs(actual - expected) <= tol,
    `${msg} expected ${actual} to be within ${tol} of ${expected} (diff=${Math.abs(actual - expected)})`,
  );
}

describe("tokens/contrast — Normative WCAG 2.x and Advisory APCA W3 0.0.98G-4g", () => {
  it("computes exact WCAG 2.x relative luminance and contrast ratios", () => {
    assert.equal(relativeLuminance("#000000"), 0);
    assert.equal(relativeLuminance("#ffffff"), 1);
    assertClose(relativeLuminance("#ff0000"), 0.2126, 1e-6);
    assertClose(relativeLuminance("#00ff00"), 0.7152, 1e-6);
    assertClose(relativeLuminance("#0000ff"), 0.0722, 1e-6);

    assert.equal(wcagContrastRatio("#000000", "#ffffff"), 21);
    assert.equal(wcagContrastRatio("#ffffff", "#000000"), 21);
    assert.equal(wcagContrastRatio("#526a83", "#526a83"), 1);
  });

  it("never rounds a failing WCAG ratio (e.g. 4.496) into a passing 4.5", () => {
    // #777777 on #ffffff has ratio ~4.478 (must fail 4.5)
    const failing = evaluateWcagPair({
      id: "gray-777",
      fg: "#777777",
      bg: "#ffffff",
      role: "normal-text",
      targetLevel: "AA",
    });
    assert.ok(failing.ratio < 4.5 && failing.ratio > 4.47);
    assert.equal(failing.pass, false);
    assert.equal(failing.status, "FAIL");

    // #767676 on #ffffff has ratio ~4.542 (must pass 4.5)
    const passing = evaluateWcagPair({
      id: "gray-767676",
      fg: "#767676",
      bg: "#ffffff",
      role: "normal-text",
      targetLevel: "AA",
    });
    assert.ok(passing.ratio >= 4.5);
    assert.equal(passing.pass, true);
    assert.equal(passing.status, "PASS");

    // Synthetic channel producing ~4.496 on white (must strictly FAIL 4.5)
    // Target L2: (1.05 / 4.496) - 0.05 = 0.183540925 -> sRGB ~0.46489
    const nearBoundary = evaluateWcagPair({
      id: "strict-4.496",
      fg: { r: 0.46556445, g: 0.46556445, b: 0.46556445, alpha: 1 },
      bg: "#ffffff",
      role: "normal-text",
      targetLevel: "AA",
    });
    assert.ok(nearBoundary.ratio > 4.49 && nearBoundary.ratio < 4.5, `ratio was ${nearBoundary.ratio}`);
    assert.equal(nearBoundary.pass, false);
    assert.equal(nearBoundary.status, "FAIL");
  });

  it("handles Porter-Duff alpha compositing and reports UNRESOLVED for unknown/gradient/translucent backgrounds", () => {
    const comp = compositeOver("rgba(0, 0, 0, 0.5)", "#ffffff");
    assertClose(comp.r, 0.5, 1e-4);
    assertClose(comp.g, 0.5, 1e-4);
    assertClose(comp.b, 0.5, 1e-4);
    assert.equal(comp.alpha, 1);

    const alphaPair = evaluateWcagPair({
      id: "alpha-fg",
      fg: "rgba(0, 0, 0, 0.5)",
      bg: "#ffffff",
      role: "normal-text",
    });
    assert.equal(alphaPair.status, "FAIL"); // #808080 on #ffffff is ~3.95:1 < 4.5

    for (const badBg of [
      "linear-gradient(90deg, #000, #fff)",
      "url(/hero.jpg)",
      "rgba(255, 255, 255, 0.5)",
      "transparent",
      null,
    ]) {
      const res = evaluateWcagPair({ id: "unresolved-bg", fg: "#111111", bg: badBg, role: "normal-text" });
      assert.equal(res.status, "UNRESOLVED");
      assert.equal(res.ratio, null);
      assert.equal(res.pass, null);
    }
  });

  it("distinguishes roles and produces exact TC-06 normative WCAG report shape", () => {
    const report = evaluateWcagReport(
      [
        { id: "body", fg: "#111111", bg: "#ffffff", role: "normal-text" },
        { id: "large-ok", fg: "#888888", bg: "#ffffff", role: "large-text" }, // ~3.54 >= 3.0
        { id: "ui-fail", fg: "#cccccc", bg: "#ffffff", role: "ui-component" }, // ~1.61 < 3.0
        { id: "decor", fg: "#eeeeee", bg: "#ffffff", role: "decorative" },
        { id: "disabled", fg: "#dddddd", bg: "#ffffff", role: "disabled" },
        { id: "grad", fg: "#111111", bg: "linear-gradient(#fff, #000)", role: "normal-text" },
      ],
      { targetLevel: "AA" },
    );

    const w = report.wcagNormative;
    assert.equal(w.normative, true);
    assert.equal(w.standard, "WCAG 2.x");
    assert.equal(w.targetLevel, "AA");
    assert.equal(w.evaluatedPairs.length, 3);
    assert.equal(w.failedPairs.length, 1);
    assert.equal(w.failedPairs[0].id, "ui-fail");
    assert.equal(w.notEvaluatedPairs.length, 3);
    assert.equal(typeof w.scopeDisclaimer, "string");
    assert.ok(w.scopeDisclaimer.length > 20);
  });

  it("computes exact APCA W3 0.0.98G-4g signed Lc reference vectors and advisory report shape", () => {
    assert.equal(APCA_VERSION, "0.0.98G-4g");

    // Known APCA 0.0.98G-4g reference vectors:
    // #000000 on #ffffff ≈ +106.04 (dark-on-light)
    const bow = apcaContrast("#000000", "#ffffff");
    assertClose(bow.lc, 106.04067, 0.05, "black on white");
    assert.equal(bow.polarity, "dark-on-light");

    // #ffffff on #000000 ≈ -107.88 (light-on-dark)
    const wob = apcaContrast("#ffffff", "#000000");
    assertClose(wob.lc, -107.88473, 0.05, "white on black");
    assert.equal(wob.polarity, "light-on-dark");

    // Identical colors => Lc = 0, polarity = "none"
    const same = apcaContrast("#526a83", "#526a83");
    assert.equal(same.lc, 0);
    assert.equal(same.polarity, "none");

    const report = evaluateApcaReport([
      { id: "bow", fg: "#000000", bg: "#ffffff" },
      { id: "wob", fg: "#ffffff", bg: "#000000" },
    ]);
    const a = report.apcaAdvisory;
    assert.equal(a.normative, false);
    assert.equal(a.advisoryOnly, true);
    assert.equal(a.implementationVersion, "0.0.98G-4g");
    assert.ok(a.attribution.includes("0.0.98G-4g"));
    assert.ok(a.fontLimitations.length > 20);
    assert.equal(a.evaluatedPairs.length, 2);
    assert.ok(a.evaluatedPairs[0].lc > 105);
    assert.ok(a.evaluatedPairs[1].lc < -107);
  });
});
