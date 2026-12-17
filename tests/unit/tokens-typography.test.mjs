import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  FONT_LICENSE_CLASSES,
  buildTypographyScale,
  validateTypographyStrategy,
} from "../../skills/formforge/scripts/lib/tokens/typography.mjs";

describe("tokens/typography — strategy validation and scale generation", () => {
  it("exports all 6 canonical FONT_LICENSE_CLASSES", () => {
    assert.deepEqual(Object.keys(FONT_LICENSE_CLASSES).sort(), [
      "COMMERCIAL_CONDITIONAL",
      "PERMISSION_REQUIRED",
      "REDISTRIBUTABLE",
      "RUNTIME_DISCOVERABLE",
      "UNKNOWN_LICENSE",
      "USER_OWNED",
    ]);
  });

  it("supports 1-, 2-, and 3-role strategies without forcing mono and allows system-native stacks", () => {
    // 1-role system-native strategy
    const oneRole = validateTypographyStrategy({
      roles: {
        body: { stack: ["system-ui", "-apple-system", "sans-serif"] },
      },
    });
    assert.equal(oneRole.valid, true);
    assert.equal(oneRole.normalized.roleCount, 1);
    assert.equal(oneRole.normalized.roles.body.systemNative, true);
    assert.equal(oneRole.normalized.roles.body.licenseClass, FONT_LICENSE_CLASSES.REDISTRIBUTABLE);

    // 2-role strategy (display + body, no mono)
    const twoRole = validateTypographyStrategy({
      roles: {
        display: { family: "Fraunces, Georgia, serif", provider: "google-fonts", licenseClass: FONT_LICENSE_CLASSES.REDISTRIBUTABLE },
        body: { family: "Inter, system-ui, sans-serif", provider: "google-fonts", licenseClass: FONT_LICENSE_CLASSES.REDISTRIBUTABLE },
      },
    });
    assert.equal(twoRole.valid, true);
    assert.equal(twoRole.normalized.roleCount, 2);

    // 3-role strategy (display + ui + technical)
    const threeRole = validateTypographyStrategy({
      roles: {
        display: { family: "Satoshi, sans-serif", provider: "fontshare", licenseClass: FONT_LICENSE_CLASSES.RUNTIME_DISCOVERABLE },
        ui: { stack: ["system-ui", "sans-serif"] },
        technical: { stack: ["ui-monospace", "Menlo", "monospace"] },
      },
    });
    assert.equal(threeRole.valid, true);
    assert.equal(threeRole.normalized.roleCount, 3);
    assert.equal(threeRole.normalized.roles.display.licenseClass, FONT_LICENSE_CLASSES.RUNTIME_DISCOVERABLE);
  });

  it("enforces Fontshare as RUNTIME_DISCOVERABLE (never REDISTRIBUTABLE) and rejects contradictory roles", () => {
    const badFontshare = validateTypographyStrategy({
      roles: {
        display: {
          family: "Cabinet Grotesk, sans-serif",
          provider: "fontshare",
          licenseClass: FONT_LICENSE_CLASSES.REDISTRIBUTABLE,
        },
        body: { stack: ["system-ui", "sans-serif"] },
      },
    });
    assert.equal(badFontshare.valid, false);
    assert.ok(badFontshare.errors.some((e) => e.code === "INVALID_FONTSHARE_LICENSE"));

    // Default license class for Fontshare when omitted is RUNTIME_DISCOVERABLE
    const autoFontshare = validateTypographyStrategy({
      roles: {
        display: { family: "General Sans, sans-serif", provider: "fontshare" },
      },
    });
    assert.equal(autoFontshare.valid, true);
    assert.equal(autoFontshare.normalized.roles.display.licenseClass, FONT_LICENSE_CLASSES.RUNTIME_DISCOVERABLE);

    // Contradictory body + ui roles
    const contradictory = validateTypographyStrategy({
      roles: {
        body: { stack: ["system-ui", "sans-serif"] },
        ui: { stack: ["Arial", "sans-serif"] },
      },
    });
    assert.equal(contradictory.valid, false);
    assert.ok(contradictory.errors.some((e) => e.code === "CONTRADICTORY_TYPOGRAPHY_ROLES"));
  });

  it("builds valid static and fluid typography scales and rejects invalid units, sizes, or fluid bounds", () => {
    const scale = buildTypographyScale({
      baseSize: 1,
      unit: "rem",
      ratio: 1.25,
      fluid: { minViewport: 360, maxViewport: 1280, minScale: 0.9, maxScale: 1.15 },
    });
    assert.equal(scale.steps.base.css, "1rem");
    assert.equal(scale.steps.lg.css, "1.25rem");
    assert.ok(scale.steps["2xl"].fluid.css.startsWith("clamp("));

    // Reject unsupported unit
    assert.throws(
      () => buildTypographyScale({ baseSize: 16, unit: "vw" }),
      (err) => err && err.code === "BAD_ARGS",
    );

    // Reject non-positive size
    assert.throws(
      () => buildTypographyScale({ baseSize: 0, unit: "px" }),
      (err) => err && err.code === "BAD_ARGS",
    );

    // Reject fluid min > max
    assert.throws(
      () => buildTypographyScale({
        baseSize: 1,
        unit: "rem",
        fluid: { steps: { xl: { min: 2.0, max: 1.5 } } },
      }),
      (err) => err && err.code === "BAD_ARGS",
    );
  });
});
