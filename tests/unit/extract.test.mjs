import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  DEFAULT_SCAN_LIMITS,
  PROVENANCE_STATUS,
  extractDesign,
  extractDesignDoc,
  runExtractCommand,
} from "../../skills/formforge/scripts/lib/extract/design-doc.mjs";
import { hashFileSha256 } from "../../skills/formforge/scripts/lib/core/io.mjs";
import { SKILL_ROOT } from "../../skills/formforge/scripts/lib/core/paths.mjs";
import { validateEnvelope } from "../../skills/formforge/scripts/lib/core/schema.mjs";

const REQUIRED_SECTIONS = [
  "# Existing Project Design System",
  "## Project identity",
  "## Framework and styling architecture",
  "## Observed brand colors",
  "## Semantic color tokens",
  "## Typography",
  "## Spacing",
  "## Geometry and borders",
  "## Shadows and materials",
  "## Layout conventions",
  "## Components",
  "## Motion conventions",
  "## Themes",
  "## Existing assets",
  "## Preservation recommendations",
  "## Conflicting or unresolved information",
  "## Source evidence",
];

function makeTempProject(prefix = "ff-extract-") {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function writeFile(root, relPath, content) {
  const full = path.join(root, relPath);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content, "utf8");
  return full;
}

describe("Formforge v6.0.0-alpha.2 Design Extraction (lib/extract/design-doc.mjs)", () => {
  it("extracts conventional CSS, @font-face, shadows, spacing counts, motion, prefers-reduced-motion, and exact 1-based line numbers", async () => {
    const tmp = makeTempProject("ff-extract-css-");
    try {
      writeFile(
        tmp,
        "package.json",
        JSON.stringify({
          name: "aurora-web",
          version: "1.4.0",
          dependencies: { react: "^18.2.0", "framer-motion": "^11.0.0" },
        }, null, 2),
      );

      // Deliberately include a multi-line comment to verify exact 1-based line calculation
      const tokensCss = [
        "/* Multi-line",
        "   header comment",
        "   --ignored-comment-token: #000000; */",
        "@font-face {",
        "  font-family: 'Instrument Serif';",
        "  font-weight: 400;",
        "  src: url('/fonts/instrument-serif.woff2') format('woff2');",
        "}",
        ":root {",
        "  --color-brand: #1d4ed8;",
        "  --color-surface: oklch(98% 0.01 240);",
        "  --color-primary: var(--color-brand);",
        "  --space-md: 16px;",
        "  --radius-card: 12px;",
        "  --shadow-card: 0 8px 24px rgba(15, 23, 42, 0.12);",
        "  --duration-fast: 150ms;",
        "}",
        "body {",
        "  font-family: 'Inter', system-ui, sans-serif;",
        "  font-size: 16px;",
        "  line-height: 1.5;",
        "  color: rgb(15, 23, 42);",
        "}",
        ".container {",
        "  max-width: 1200px;",
        "  padding: 24px;",
        "  gap: 16px;",
        "}",
        ".card {",
        "  padding: 24px;",
        "  border-radius: 12px;",
        "  border: 1px solid hsl(214, 32%, 91%);",
        "  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.08);",
        "  backdrop-filter: blur(8px);",
        "  transition: transform 200ms cubic-bezier(0.22, 1, 0.36, 1);",
        "}",
        ".grid-shell {",
        "  display: grid;",
        "  grid-template-columns: repeat(12, minmax(0, 1fr));",
        "}",
        "@keyframes fadeInUp {",
        "  from { opacity: 0; }",
        "  to { opacity: 1; }",
        "}",
        "@media (min-width: 768px) {",
        "  .container { padding: 32px; }",
        "}",
        "@media (prefers-reduced-motion: reduce) {",
        "  .card { transition-duration: 0.01ms; }",
        "}",
      ].join("\n");
      const cssPath = writeFile(tmp, "src/styles/tokens.css", tokensCss);

      const htmlPath = writeFile(
        tmp,
        "index.html",
        [
          "<!doctype html>",
          "<html><head>",
          '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600&display=swap">',
          "</head><body><div id='root'></div></body></html>",
        ].join("\n"),
      );

      const compPath = writeFile(
        tmp,
        "src/components/HeroCard.tsx",
        [
          "import { motion } from 'framer-motion';",
          "export function HeroCard() { return <motion.div />; }",
        ].join("\n"),
      );

      writeFile(tmp, "public/fonts/instrument-serif.woff2", "fake-woff2-bytes");
      writeFile(tmp, "public/logo.svg", "<svg></svg>");

      // Capture source hashes before extraction to verify zero mutation
      const preHashes = {
        css: hashFileSha256(cssPath),
        html: hashFileSha256(htmlPath),
        comp: hashFileSha256(compPath),
      };

      const res = await extractDesign({ projectDir: tmp });

      // Non-mutation of app source files
      assert.equal(hashFileSha256(cssPath), preHashes.css);
      assert.equal(hashFileSha256(htmlPath), preHashes.html);
      assert.equal(hashFileSha256(compPath), preHashes.comp);

      // Default output paths
      assert.equal(res.designDocPath, path.join(fs.realpathSync(tmp), ".formforge", "extracted-design", "DESIGN.md"));
      assert.equal(res.artifactPath, path.join(fs.realpathSync(tmp), ".formforge", "artifacts", "extracted-design.json"));
      assert.equal(fs.existsSync(res.designDocPath), true);
      assert.equal(fs.existsSync(res.artifactPath), true);

      // Exact 1-based line numbers and comment masking
      const brandTok = res.colors.semanticTokens.find((t) => t.property === "--color-brand");
      assert.ok(brandTok, "expected --color-brand token");
      assert.equal(brandTok.value, "#1d4ed8");
      assert.equal(brandTok.line, 10);
      assert.equal(brandTok.sourcePath, "src/styles/tokens.css");
      assert.equal(brandTok.scope, ":root");
      assert.equal(brandTok.status, PROVENANCE_STATUS.OBSERVED);

      // Commented-out token must NOT be extracted
      assert.equal(res.colors.semanticTokens.some((t) => t.property === "--ignored-comment-token"), false);

      // Nested CSS variable resolution (--color-primary -> var(--color-brand) -> #1d4ed8)
      const primaryTok = res.colors.semanticTokens.find((t) => t.property === "--color-primary");
      assert.ok(primaryTok, "expected --color-primary token");
      assert.equal(primaryTok.line, 12);
      assert.equal(primaryTok.resolvedValue, "#1d4ed8");
      assert.equal(primaryTok.status, PROVENANCE_STATUS.INFERRED);

      // @font-face & external font URL & local font asset
      assert.equal(res.typography.fontFaces.length, 1);
      assert.equal(res.typography.fontFaces[0].line, 4);
      assert.ok(res.typography.fontFaces[0].value.includes("Instrument Serif"));
      assert.equal(res.typography.externalFontUrls.length, 1);
      assert.equal(res.typography.externalFontUrls[0].line, 3);
      assert.equal(res.existingAssets.fonts.length, 1);
      assert.equal(res.existingAssets.fonts[0].line, null);

      // Recurring spacing with occurrence count (padding: 24px appears twice)
      const pad24 = res.spacing.recurringValues.find((s) => s.property === "padding" && s.value === "24px");
      assert.ok(pad24, "expected recurring padding: 24px");
      assert.equal(pad24.count, 2);

      // Shadows, layout, motion, prefers-reduced-motion
      assert.ok(res.shadows.some((s) => s.property === "box-shadow"));
      assert.ok(res.shadows.some((s) => s.property === "backdrop-filter"));
      assert.ok(res.layout.containers.some((c) => c.value === "1200px"));
      assert.ok(res.layout.breakpoints.some((b) => b.value.includes("min-width: 768px")));
      assert.ok(res.layout.gridConventions.some((g) => g.property === "grid-template-columns"));
      assert.ok(res.motion.keyframes.some((k) => k.value === "fadeInUp" && k.line === 41));
      assert.ok(res.motion.libraryImports.some((m) => m.value === "framer-motion" && m.line === 1));
      assert.ok(res.motion.reducedMotion.some((r) => r.value.includes("prefers-reduced-motion: reduce") && r.line === 48));

      // All 16 required Section 57 headings present in DESIGN.md
      const md = fs.readFileSync(res.designDocPath, "utf8");
      for (const heading of REQUIRED_SECTIONS) {
        assert.ok(md.includes(heading), `DESIGN.md missing required heading: ${heading}`);
      }
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("extracts Tailwind v4 @theme, SCSS variables, CSS Modules, and static tailwind.config.js without executing JS", async () => {
    const tmp = makeTempProject("ff-extract-tw-");
    try {
      const sentinelPath = path.join(tmp, "SHOULD_NOT_EXIST.txt");

      // Malicious/side-effecting tailwind.config.js — MUST NEVER be executed!
      writeFile(
        tmp,
        "tailwind.config.js",
        [
          `import fs from "node:fs";`,
          `fs.writeFileSync(${JSON.stringify(sentinelPath)}, "EXECUTED");`,
          `export default {`,
          `  darkMode: 'class',`,
          `  theme: {`,
          `    extend: {`,
          `      colors: {`,
          `        brand: '#0f766e',`,
          `        accent: '#f59e0b',`,
          `      },`,
          `      fontFamily: {`,
          `        display: ['Fraunces', 'serif'],`,
          `      },`,
          `      borderRadius: {`,
          `        pill: '9999px',`,
          `      },`,
          `    },`,
          `  },`,
          `};`,
        ].join("\n"),
      );

      writeFile(
        tmp,
        "src/app.css",
        [
          `@import "tailwindcss";`,
          `@theme {`,
          `  --color-ocean: oklch(62% 0.14 230);`,
          `  --font-display: "Fraunces", serif;`,
          `  --spacing-section: 4rem;`,
          `}`,
        ].join("\n"),
      );

      writeFile(
        tmp,
        "src/styles/theme.scss",
        [
          `$brand-navy: #0b132b;`,
          `$radius-base: 6px;`,
          `.panel { border-radius: $radius-base; }`,
        ].join("\n"),
      );

      writeFile(
        tmp,
        "src/components/Button.module.css",
        `.btn { border-radius: 8px; padding: 10px 16px; }\n`,
      );

      writeFile(
        tmp,
        "design-tokens.json",
        JSON.stringify({
          color: {
            accent: { $type: "color", $value: "#e11d48" },
          },
          spacing: {
            gutter: { $type: "dimension", $value: "24px" },
          },
        }, null, 2),
      );

      const res = await extractDesign({ projectDir: tmp });

      // Prove tailwind.config.js was NEVER executed
      assert.equal(fs.existsSync(sentinelPath), false, "tailwind.config.js must NEVER be executed");

      // Architecture detection
      assert.ok(res.architecture.stylingSystems.includes("Tailwind CSS v4 (@theme)"));
      assert.ok(res.architecture.stylingSystems.includes("Tailwind CSS (config)"));
      assert.ok(res.architecture.stylingSystems.includes("CSS Modules"));
      assert.ok(res.architecture.stylingSystems.includes("SCSS/Sass"));

      // Tailwind v4 @theme token with exact line
      const ocean = res.colors.semanticTokens.find((t) => t.property === "--color-ocean");
      assert.ok(ocean);
      assert.equal(ocean.method, "tailwind-v4-theme");
      assert.equal(ocean.scope, "@theme");
      assert.equal(ocean.line, 3);

      // Static tailwind.config.js tokens
      const twBrand = res.colors.semanticTokens.find((t) => t.property === "tailwind.colors.brand");
      assert.ok(twBrand);
      assert.equal(twBrand.value, "#0f766e");
      assert.equal(twBrand.line, 8);
      assert.equal(twBrand.method, "tailwind-config-static");

      // SCSS variable
      const scssNavy = res.colors.semanticTokens.find((t) => t.property === "$brand-navy");
      assert.ok(scssNavy);
      assert.equal(scssNavy.value, "#0b132b");
      assert.equal(scssNavy.method, "scss-variable");
      assert.equal(scssNavy.line, 1);

      // Design token JSON
      const jsonAccent = res.colors.semanticTokens.find((t) => t.property === "color.accent");
      assert.ok(jsonAccent);
      assert.equal(jsonAccent.value, "#e11d48");
      assert.equal(jsonAccent.method, "design-tokens-json");
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("distinguishes dark-mode/theme overrides from conflicting same-scope definitions and detects unresolved expressions", async () => {
    const tmp = makeTempProject("ff-extract-conflicts-");
    try {
      writeFile(
        tmp,
        "src/base.css",
        [
          ":root {",
          "  --color-bg: #ffffff;",
          "  --color-accent: #111111;",
          "  --color-broken: var(--color-does-not-exist);",
          "  --space-dyn: calc(var(--missing-unit) * 2);",
          "}",
          ".dark {",
          "  --color-bg: #0b0f19;",
          "}",
          "[data-theme=\"midnight\"] {",
          "  --color-bg: #020617;",
          "}",
          "@media (prefers-color-scheme: dark) {",
          "  :root {",
          "    --color-bg: #111827;",
          "  }",
          "}",
        ].join("\n"),
      );

      // Same token `--color-accent` redefined with a DIFFERENT value in `:root` -> CONFLICTING!
      writeFile(
        tmp,
        "src/override.css",
        [
          ":root {",
          "  --color-accent: #dc2626;",
          "}",
        ].join("\n"),
      );

      // Dynamic JS template expression
      writeFile(
        tmp,
        "src/components/Badge.jsx",
        "export const Badge = ({ c }) => <span style={{ color: `${c}` }} />;\n",
      );

      const res = await extractDesign({ projectDir: tmp });

      // Theme overrides are NOT conflicts
      assert.equal(res.themes.overrides.filter((o) => o.property === "--color-bg").length, 3);
      assert.ok(res.themes.selectors.length >= 3);
      assert.equal(
        res.conflicts.some((c) => c.property === "--color-bg"),
        false,
        "dark-mode overrides in different theme scopes must not be flagged as conflicts",
      );

      // Same-scope different-value definitions ARE flagged as CONFLICTING
      const accentConflict = res.conflicts.find((c) => c.property === "--color-accent");
      assert.ok(accentConflict, "expected conflict on --color-accent in :root");
      assert.equal(accentConflict.status, PROVENANCE_STATUS.CONFLICTING);
      assert.equal(accentConflict.occurrences.length, 2);
      assert.deepEqual(
        accentConflict.occurrences.map((o) => ({ path: o.sourcePath, line: o.line, val: o.value })).sort((a, b) => a.path.localeCompare(b.path)),
        [
          { path: "src/base.css", line: 3, val: "#111111" },
          { path: "src/override.css", line: 2, val: "#dc2626" },
        ],
      );

      // Unresolved expressions
      assert.ok(res.unresolved.some((u) => u.property === "--color-broken" && u.status === PROVENANCE_STATUS.UNRESOLVED && u.line === 4));
      assert.ok(res.unresolved.some((u) => u.property === "--space-dyn" && u.status === PROVENANCE_STATUS.UNRESOLVED && u.line === 5));
      assert.ok(res.unresolved.some((u) => u.property === "dynamic-style-expression" && u.status === PROVENANCE_STATUS.UNRESOLVED && u.line === 1));
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("protects existing user-authored DESIGN.md and explicit --out files unless overwrite: true, and enforces path boundaries", async () => {
    const tmp = makeTempProject("ff-extract-protect-");
    try {
      const userDesignPath = writeFile(tmp, "DESIGN.md", "# My Handcrafted Brand Guide\nDo not overwrite me!\n");
      writeFile(tmp, "src/index.css", ":root { --color-brand: #2563eb; }\n");

      // 1. Default run leaves user's DESIGN.md untouched and writes to .formforge/extracted-design/DESIGN.md
      const defaultRes = await extractDesign({ projectDir: tmp });
      assert.equal(fs.readFileSync(userDesignPath, "utf8"), "# My Handcrafted Brand Guide\nDo not overwrite me!\n");
      assert.equal(defaultRes.existingAssets.existingDesignMd, "DESIGN.md");
      assert.ok(defaultRes.designDocPath.endsWith(path.join(".formforge", "extracted-design", "DESIGN.md")));

      // 2. Explicit --out pointing to existing DESIGN.md without overwrite throws EXISTING_FILE_PROTECTED (exitCode 3)
      await assert.rejects(
        () => extractDesign({ projectDir: tmp, outPath: userDesignPath, overwrite: false }),
        (err) => err.code === "EXISTING_FILE_PROTECTED" && err.exitCode === 3,
      );
      assert.equal(fs.readFileSync(userDesignPath, "utf8"), "# My Handcrafted Brand Guide\nDo not overwrite me!\n");

      // 3. Explicit --out with overwrite: true succeeds
      const overwriteRes = await extractDesign({ projectDir: tmp, outPath: userDesignPath, overwrite: true });
      assert.equal(overwriteRes.overwritten, true);
      assert.ok(fs.readFileSync(userDesignPath, "utf8").includes("# Existing Project Design System"));

      // 4. Rejects --out escaping project root
      const outsidePath = path.join(os.tmpdir(), "ff-escaped-design.md");
      await assert.rejects(
        () => extractDesign({ projectDir: tmp, outPath: outsidePath, overwrite: true }),
        (err) => err.code === "PATH_OUTSIDE_PROJECT" && err.exitCode === 3,
      );

      // 5. Rejects --out inside immutable SKILL_ROOT
      await assert.rejects(
        () => extractDesign({ projectDir: tmp, outPath: path.join(SKILL_ROOT, "DESIGN.md"), overwrite: true }),
        (err) => err.code === "SKILL_IMMUTABILITY_VIOLATION" && err.exitCode === 3,
      );
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("enforces bounded scanning, ignores build/dependency dirs, skips symlinks, and never invents properties on empty projects", async () => {
    const tmp = makeTempProject("ff-extract-bounds-");
    try {
      writeFile(tmp, "node_modules/pkg/index.css", ":root { --should-be-ignored: #ff00ff; }\n");
      writeFile(tmp, "dist/bundle.css", ":root { --dist-ignored: #00ff00; }\n");
      writeFile(tmp, "src/real.css", "/* empty file */\n");

      // Create a symlink to verify symlinks are skipped
      fs.symlinkSync(path.join(tmp, "src/real.css"), path.join(tmp, "src/link.css"));

      const res = await extractDesign({ projectDir: tmp });
      assert.equal(res.colors.semanticTokens.length, 0);
      assert.equal(res.colors.observedPalette.length, 0);
      assert.equal(res.typography.fontFamilies.length, 0);
      assert.equal(res.inspectionCoverage.skippedSymlinks, 1);
      assert.ok(res.markdown.includes("NOT_FOUND"));

      // Verify maxFiles limit enforcement
      writeFile(tmp, "src/a.css", ":root { --a: #111111; }\n");
      writeFile(tmp, "src/b.css", ":root { --b: #222222; }\n");
      writeFile(tmp, "src/c.css", ":root { --c: #333333; }\n");
      const bounded = await extractDesign({
        projectDir: tmp,
        scanLimits: { ...DEFAULT_SCAN_LIMITS, maxFiles: 2 },
      });
      assert.equal(bounded.inspectionCoverage.scannedFiles, 2);
      assert.equal(bounded.inspectionCoverage.truncatedByMaxFiles, true);
      assert.ok(bounded.warnings.length > 0);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("runExtractCommand returns valid Envelope v1.1.0 for success, BAD_ARGS, and EXISTING_FILE_PROTECTED, and extractDesignDoc remains backward-compatible", async () => {
    const tmp = makeTempProject("ff-extract-cli-");
    try {
      writeFile(tmp, "src/tokens.css", ":root { --ff-accent: #1d4ed8; --radius-sm: 4px; }\n");
      const existingOut = writeFile(tmp, "CUSTOM_DESIGN.md", "# Existing Custom Doc\n");

      // 1. Success via runExtractCommand
      const okRun = await runExtractCommand(["--project", tmp, "--json"]);
      assert.equal(okRun.exitCode, 0);
      assert.equal(okRun.envelope.ok, true);
      assert.equal(okRun.envelope.command, "extract");
      assert.equal(okRun.envelope.schemaVersion, "1.1.0");
      const validOk = validateEnvelope(okRun.envelope);
      assert.equal(validOk.valid, true, JSON.stringify(validOk.errors));

      // 2. EXISTING_FILE_PROTECTED via runExtractCommand -> exitCode 3
      const blockedRun = await runExtractCommand(["--project", tmp, "--out", existingOut]);
      assert.equal(blockedRun.exitCode, 3);
      assert.equal(blockedRun.envelope.ok, false);
      assert.equal(blockedRun.envelope.data.error.code, "EXISTING_FILE_PROTECTED");
      assert.equal(validateEnvelope(blockedRun.envelope).valid, true);

      // 3. --overwrite succeeds -> exitCode 0
      const overwriteRun = await runExtractCommand(["--project", tmp, "--out", existingOut, "--overwrite"]);
      assert.equal(overwriteRun.exitCode, 0);
      assert.equal(overwriteRun.envelope.ok, true);
      assert.equal(validateEnvelope(overwriteRun.envelope).valid, true);

      // 4. Missing --project -> BAD_ARGS exitCode 2
      const badRun = await runExtractCommand([]);
      assert.equal(badRun.exitCode, 2);
      assert.equal(badRun.envelope.ok, false);
      assert.equal(badRun.envelope.data.error.code, "BAD_ARGS");
      assert.equal(validateEnvelope(badRun.envelope).valid, true);

      // 5. Legacy synchronous extractDesignDoc wrapper
      const legacy = extractDesignDoc({ projectRoot: tmp });
      assert.equal(legacy.ok, true);
      assert.equal(fs.existsSync(legacy.outPath), true);
      assert.ok(fs.readFileSync(legacy.outPath, "utf8").includes("--ff-accent"));
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});
