import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  formatHex,
  formatOklch,
  hexToOklch,
  isInSrgbGamut,
  linearRgbToOklab,
  linearToSrgb,
  mapToSrgbGamut,
  oklabToLinearRgb,
  oklabToOklch,
  oklchToHex,
  oklchToOklab,
  parseColor,
  srgbToLinear,
} from "../../skills/formforge/scripts/lib/tokens/oklch.mjs";

function assertClose(actual, expected, tol = 1e-4, msg = "") {
  assert.ok(
    Math.abs(actual - expected) <= tol,
    `${msg} expected ${actual} to be within ${tol} of ${expected} (diff=${Math.abs(actual - expected)})`,
  );
}

// Deterministic Mulberry32 PRNG for reproducible fuzz/round-trip testing
function createPrng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("tokens/oklch — sRGB transfer and OKLab/OKLCH transforms", () => {
  it("implements exact IEC 61966-2-1 sRGB transfer thresholds (0.04045 / 0.0031308)", () => {
    assert.equal(srgbToLinear(0), 0);
    assert.equal(srgbToLinear(1), 1);
    assertClose(srgbToLinear(0.04045), 0.04045 / 12.92, 1e-12);
    assertClose(srgbToLinear(0.5), Math.pow((0.5 + 0.055) / 1.055, 2.4), 1e-12);

    assert.equal(linearToSrgb(0), 0);
    assertClose(linearToSrgb(1), 1, 1e-12);
    assertClose(linearToSrgb(0.0031308), 0.0031308 * 12.92, 1e-12);
    assertClose(linearToSrgb(0.21404114), 0.5, 1e-6);

    // Invertibility across [0, 1]
    for (let i = 0; i <= 255; i += 1) {
      const s = i / 255;
      assertClose(linearToSrgb(srgbToLinear(s)), s, 1e-10, `channel ${i}`);
    }
  });

  it("matches exact Björn Ottosson / CSS Color 4 reference vectors", () => {
    // Black
    const black = hexToOklch("#000000");
    assertClose(black.L, 0, 1e-6);
    assert.equal(black.C, 0);
    assert.equal(black.H, null);

    // White
    const white = hexToOklch("#ffffff");
    assertClose(white.L, 1, 1e-6);
    assert.equal(white.C, 0);
    assert.equal(white.H, null);

    // Mid gray (#808080) — achromatic must have H: null
    const gray = hexToOklch("#808080");
    assertClose(gray.L, 0.59987, 1e-4);
    assert.equal(gray.C, 0);
    assert.equal(gray.H, null);

    // Pure sRGB primaries (Ottosson 2020 reference values)
    const red = hexToOklch("#ff0000");
    assertClose(red.L, 0.627955, 1e-4);
    assertClose(red.C, 0.257683, 1e-4);
    assertClose(red.H, 29.2339, 1e-2);

    const green = hexToOklch("#00ff00");
    assertClose(green.L, 0.86644, 1e-4);
    assertClose(green.C, 0.294827, 1e-4);
    assertClose(green.H, 142.4953, 1e-2);

    const blue = hexToOklch("#0000ff");
    assertClose(blue.L, 0.452014, 1e-4);
    assertClose(blue.C, 0.313214, 1e-4);
    assertClose(blue.H, 264.052, 1e-2);

    // Slate blue #526A83
    const slate = hexToOklch("#526A83");
    assertClose(slate.L, 0.51497, 1e-4);
    assertClose(slate.C, 0.04904, 1e-4);
    assertClose(slate.H, 249.83, 0.05);
    assert.equal(oklchToHex(slate), "#526a83");
  });

  it("never fabricates a hue for achromatic colors and wraps hues into [0, 360)", () => {
    assert.deepEqual(oklabToOklch(0.5, 0, 0), { L: 0.5, C: 0, H: null });
    assert.deepEqual(oklabToOklch(0.5, 1e-7, -1e-7), { L: 0.5, C: 0, H: null });

    const labFromAchromatic = oklchToOklab(0.5, 0, null);
    assert.deepEqual(labFromAchromatic, { L: 0.5, a: 0, b: 0 });

    // Negative hue wraps into [0, 360)
    const labNeg = oklchToOklab(0.6, 0.1, -30);
    const labPos = oklchToOklab(0.6, 0.1, 330);
    assertClose(labNeg.a, labPos.a, 1e-12);
    assertClose(labNeg.b, labPos.b, 1e-12);
    const wrapped = oklabToOklch(labNeg.L, labNeg.a, labNeg.b);
    assertClose(wrapped.H, 330, 1e-9);
  });

  it("round-trips 200 seeded random sRGB colors accurately through OKLab and OKLCH", () => {
    const rand = createPrng(20261217);
    for (let i = 0; i < 200; i += 1) {
      const r = Math.floor(rand() * 256);
      const g = Math.floor(rand() * 256);
      const b = Math.floor(rand() * 256);
      const hex = `#${r.toString(16).padStart(2, "0")}${g.toString(16).padStart(2, "0")}${b.toString(16).padStart(2, "0")}`;

      const linR = srgbToLinear(r / 255);
      const linG = srgbToLinear(g / 255);
      const linB = srgbToLinear(b / 255);

      const lab = linearRgbToOklab(linR, linG, linB);
      const backLin = oklabToLinearRgb(lab.L, lab.a, lab.b);
      assertClose(backLin.r, linR, 1e-6, `r for ${hex}`);
      assertClose(backLin.g, linG, 1e-6, `g for ${hex}`);
      assertClose(backLin.b, linB, 1e-6, `b for ${hex}`);

      const lch = hexToOklch(hex);
      const roundTrippedHex = oklchToHex(lch);
      assert.equal(roundTrippedHex, hex, `hex round-trip failed for ${hex}`);
    }
  });

  it("parses #rgb, #rgba, #rrggbb, #rrggbbaa, rgb(), rgba(), and oklch() formats and rejects invalid input", () => {
    assert.equal(parseColor("#f0a").hex, "#ff00aa");
    assert.equal(parseColor("#f0a8").hex, "#ff00aa88");
    assert.equal(parseColor("#526A83").hex, "#526a83");
    assert.equal(parseColor("#526A8380").alpha, 128 / 255);
    assert.equal(parseColor("rgb(82, 106, 131)").hex, "#526a83");
    assert.equal(parseColor("rgba(82, 106, 131, 0.5)").alpha, 0.5);
    assert.equal(parseColor("rgb(82 106 131 / 50%)").alpha, 0.5);

    const parsedLch = parseColor("oklch(0.628 0.2577 29.23)");
    assertClose(parsedLch.oklch.L, 0.628, 1e-4);
    assertClose(parsedLch.oklch.C, 0.2577, 1e-4);
    assertClose(parsedLch.oklch.H, 29.23, 1e-2);

    const parsedAchromatic = parseColor("oklch(50% 0 none / 0.8)");
    assert.equal(parsedAchromatic.oklch.L, 0.5);
    assert.equal(parsedAchromatic.oklch.H, null);
    assert.equal(parsedAchromatic.alpha, 0.8);

    for (const invalid of ["", "not-a-color", "#12345", "#zzzzzz", "rgb(300, 0, 0)", "oklch(2 0.1 100)", "oklch(0.5 -0.1 100)"]) {
      assert.throws(
        () => parseColor(invalid),
        (err) => err && err.code === "BAD_ARGS" && err.exitCode === 2,
        `expected BAD_ARGS for "${invalid}"`,
      );
    }
  });

  it("deterministically maps out-of-gamut OKLCH colors into sRGB preserving L and H", () => {
    assert.equal(isInSrgbGamut({ r: 0, g: 0.5, b: 1 }), true);
    assert.equal(isInSrgbGamut({ r: 1.05, g: 0.5, b: 0 }), false);

    // Out-of-gamut vibrant green
    const mapped = mapToSrgbGamut({ L: 0.75, C: 0.38, H: 145 });
    assert.equal(mapped.adjusted, true);
    assert.equal(mapped.reason, "chroma-reduced-to-srgb-gamut");
    assertClose(mapped.mapped.L, 0.75, 1e-6);
    assertClose(mapped.mapped.H, 145, 1e-6);
    assert.ok(mapped.deltaC > 0);
    assert.equal(isInSrgbGamut(mapped.rgb, 1e-6), true);

    // Determinism check
    const mappedAgain = mapToSrgbGamut({ L: 0.75, C: 0.38, H: 145 });
    assert.deepEqual(mapped, mappedAgain);

    // Boundary lightness endpoints
    const clampedBlack = mapToSrgbGamut({ L: -0.1, C: 0.2, H: 120 });
    assert.equal(clampedBlack.hex, "#000000");
    assert.equal(clampedBlack.mapped.H, null);

    const clampedWhite = mapToSrgbGamut({ L: 1.2, C: 0.2, H: 120 });
    assert.equal(clampedWhite.hex, "#ffffff");
    assert.equal(clampedWhite.mapped.H, null);

    // Formatting helpers
    assert.equal(formatHex({ r: 1, g: 0, b: 0.5 }), "#ff0080");
    assert.equal(formatOklch({ L: 0.5, C: 0, H: null }), "oklch(0.5 0 none)");
  });
});
