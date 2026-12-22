import { describe, it, afterEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  DTCG_SPEC_VERSION,
  exportCss,
  exportDtcg,
  exportTailwindV4,
  generateTokenSystem,
  resolveAliases,
  runTokensCommand,
  verifyTokens,
} from "../../skills/formforge/scripts/lib/tokens/dtcg.mjs";
import { SKILL_ROOT } from "../../skills/formforge/scripts/lib/core/paths.mjs";

const tmpDirs = [];

function makeTempProject() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ff-dtcg-test-"));
  tmpDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tmpDirs.length > 0) {
    const d = tmpDirs.pop();
    fs.rmSync(d, { recursive: true, force: true });
  }
});

describe("tokens/dtcg — alias resolution, three-layer generation, exports, and CLI", () => {
  it("exports DTCG_SPEC_VERSION and resolves valid alias chains while detecting missing, cyclic, depth, and type errors", () => {
    assert.equal(DTCG_SPEC_VERSION, "2025.10-subset");

    const validTree = {
      primitive: {
        $type: "color",
        blue: { $value: "#1d4ed8" },
      },
      semantic: {
        $type: "color",
        accent: { $value: "{primitive.blue}" },
        link: { $value: "{semantic.accent}" },
      },
    };
    const res = resolveAliases(validTree);
    assert.equal(res.flatTokens["semantic.link"].$value, "#1d4ed8");
    assert.deepEqual(res.aliasGraph["semantic.link"], ["semantic.accent", "primitive.blue"]);

    // Missing alias
    assert.throws(
      () => resolveAliases({ a: { $value: "{missing.token}", $type: "color" } }),
      (err) => err && err.code === "MISSING_TOKEN_ALIAS",
    );

    // Cyclic alias
    assert.throws(
      () =>
        resolveAliases({
          a: { $value: "{b}", $type: "color" },
          b: { $value: "{a}", $type: "color" },
        }),
      (err) => err && err.code === "CYCLIC_TOKEN_ALIAS",
    );

    // Max depth exceeded
    assert.throws(
      () =>
        resolveAliases(
          {
            t0: { $value: "#000000", $type: "color" },
            t1: { $value: "{t0}", $type: "color" },
            t2: { $value: "{t1}", $type: "color" },
            t3: { $value: "{t2}", $type: "color" },
          },
          { maxDepth: 2 },
        ),
      (err) => err && err.code === "ALIAS_DEPTH_EXCEEDED",
    );

    // Type mismatch
    assert.throws(
      () =>
        resolveAliases({
          size: { $value: "1rem", $type: "dimension" },
          badColor: { $value: "{size}", $type: "color" },
        }),
      (err) => err && err.code === "TOKEN_TYPE_MISMATCH",
    );
  });

  it("generates three-layer light & dark systems passing WCAG AA across diverse seeds (including extreme light/dark/achromatic)", () => {
    for (const seed of ["#526A83", "#ff0000", "#ffff00", "#000000", "#ffffff", "#808080", "#10b981"]) {
      const sys = generateTokenSystem({ seed, theme: "both" });
      assert.equal(sys.contrast.wcagNormative.failedPairs.length, 0, `WCAG AA failures for seed ${seed}`);
      assert.ok(sys.contrast.wcagNormative.evaluatedPairs.length >= 30);
      assert.equal(sys.contrast.apcaAdvisory.advisoryOnly, true);

      // Verify required semantic tokens exist in both light and dark themes as aliases
      for (const themeName of ["light", "dark"]) {
        for (const requiredKey of [
          "background",
          "surface",
          "surface-elevated",
          "surface-muted",
          "text-primary",
          "text-secondary",
          "text-muted",
          "text-inverse",
          "border",
          "border-strong",
          "divider",
          "accent",
          "accent-hover",
          "accent-active",
          "accent-subtle",
          "on-accent",
          "focus-ring",
          "success",
          "on-success",
          "warning",
          "on-warning",
          "error",
          "on-error",
          "info",
          "on-info",
        ]) {
          assert.ok(
            sys.semantic[themeName][requiredKey]?.startsWith("{primitive."),
            `missing alias for ${themeName}.${requiredKey}`,
          );
        }
      }

      // Verify independent verifyTokens agrees
      const verified = verifyTokens(sys.dtcg, { targetLevel: "AA" });
      assert.equal(verified.ok, true, `verifyTokens failed for seed ${seed}`);
    }
  });

  it("honestly reports brand conflict when preserveBrand locks an inaccessible seed color", () => {
    const sys = generateTokenSystem({ seed: "#ffff00", theme: "light", preserveBrand: true });
    assert.ok(sys.brandConflicts.length > 0);
    assert.equal(sys.primitive.accent["light-base"].hex, "#ffff00");

    const verified = verifyTokens(sys.dtcg, { targetLevel: "AA" });
    assert.equal(verified.ok, false);
    assert.ok(verified.wcagNormative.failedPairs.some((p) => p.id === "light.accent-on-background"));
  });

  it("exports valid DTCG JSON, CSS custom properties, and Tailwind CSS v4 @theme", () => {
    const sys = generateTokenSystem({ seed: "#526A83", theme: "both" });
    const dtcg = exportDtcg(sys);
    assert.equal(dtcg.$extensions["com.formforge.specVersion"], DTCG_SPEC_VERSION);
    assert.ok(dtcg.primitive.neutral["50"].$value.startsWith("#"));
    assert.ok(dtcg.semantic.light.background.$value.startsWith("{primitive."));

    const css = exportCss(sys, { darkSelector: '[data-theme="dark"]' });
    assert.ok(css.includes(":root {"));
    assert.ok(css.includes('[data-theme="dark"] {'));
    assert.ok(css.includes("--ff-color-background:"));
    assert.ok(css.includes("--ff-color-accent:"));

    const tw = exportTailwindV4(sys);
    assert.ok(tw.includes("Tailwind CSS v4"));
    assert.ok(tw.includes("@theme {"));
    assert.ok(tw.includes("--color-background:"));
    assert.ok(tw.includes("--color-accent:"));
  });

  it("runs CLI generate, verify, --help, and blocks writes into SKILL_ROOT", async () => {
    const projectDir = makeTempProject();

    // --help exits 0
    const helpRes = await runTokensCommand(["--help"]);
    assert.equal(helpRes.exitCode, 0);
    assert.equal(helpRes.envelope.ok, true);

    // generate writes 3 artifacts and updates history
    const genRes = await runTokensCommand([
      "generate",
      "--seed",
      "#526A83",
      "--format",
      "all",
      "--theme",
      "both",
      "--project",
      projectDir,
    ]);
    assert.equal(genRes.exitCode, 0);
    assert.equal(genRes.envelope.ok, true);
    assert.equal(genRes.data.writtenFiles.length, 3);

    const dtcgPath = path.join(projectDir, ".formforge", "generated-tokens", "tokens.dtcg.json");
    assert.equal(fs.existsSync(dtcgPath), true);
    assert.equal(fs.existsSync(path.join(projectDir, ".formforge", "history.json")), true);

    // verify passes on generated tokens
    const verRes = await runTokensCommand(["verify", "--input", dtcgPath, "--project", projectDir, "--target-level", "AA"]);
    assert.equal(verRes.exitCode, 0);
    assert.equal(verRes.envelope.ok, true);

    // Refuses to write into SKILL_ROOT
    const blockedRes = await runTokensCommand([
      "generate",
      "--seed",
      "#526A83",
      "--project",
      SKILL_ROOT,
    ]);
    assert.equal(blockedRes.exitCode, 3);
    assert.equal(blockedRes.envelope.ok, false);
    assert.equal(blockedRes.envelope.data.error.code, "SKILL_IMMUTABILITY_VIOLATION");
  });
});

describe("LEGACY-V1-003 regression: direction.brandSpine.typography wiring", () => {
  it("reads typography strategy from direction.brandSpine.typography when config.typography is omitted", () => {
    const sys = generateTokenSystem({
      seed: "#3B6B8C",
      direction: {
        brandSpine: {
          typography: {
            display: { family: "Fraunces", fallback: ["Georgia", "serif"] },
            body: { family: "Inter", fallback: ["system-ui", "sans-serif"] },
            mono: { family: "JetBrains Mono", fallback: ["monospace"] },
          },
        },
      },
    });
    assert.ok(sys.typography);
    const css = exportCss(sys, { theme: "both" });
    assert.match(css, /Fraunces/i);
    assert.match(css, /JetBrains Mono/i);
  });
});
