import { describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import {
  DEFAULT_SCAN_LIMITS,
  EXCLUDED_DIRS,
  inspectProject,
} from "../../skills/formforge/scripts/lib/route/project-inspector.mjs";

/**
 * Create a temporary fixture directory from a map of relative paths -> contents.
 * @param {Record<string, string>} files
 * @param {string} [prefix]
 */
function createFixture(files, prefix = "ff-inspector-") {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  for (const [rel, content] of Object.entries(files)) {
    const abs = path.join(root, rel);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, content, "utf8");
  }
  return root;
}

function cleanup(dir) {
  fs.rmSync(dir, { recursive: true, force: true });
}

function ids(list) {
  return list.map((item) => item.id);
}

describe("project-inspector: defaults & 12 representative static fixtures", () => {
  test("DEFAULT_SCAN_LIMITS matches interface contract", () => {
    assert.deepEqual(DEFAULT_SCAN_LIMITS, {
      maxFiles: 500,
      maxDepth: 8,
      maxBytesPerFile: 262144,
      maxTotalBytes: 8388608,
      maxComponents: 100,
    });
    assert.ok(Object.isFrozen(DEFAULT_SCAN_LIMITS));
    for (const dir of [".git", "node_modules", "dist", "build", "coverage", ".next", ".nuxt", ".svelte-kit", ".formforge"]) {
      assert.ok(EXCLUDED_DIRS.includes(dir), `Expected ${dir} in EXCLUDED_DIRS`);
    }
  });

  test("1. Plain HTML/CSS fixture", () => {
    const dir = createFixture({
      "index.html": `<!doctype html><html><head>
        <link href="https://fonts.googleapis.com/css2?family=Newsreader:wght@400;600&family=Inter:wght@400;500&display=swap" rel="stylesheet">
        <link rel="stylesheet" href="styles.css">
      </head><body><h1>Hello</h1></body></html>`,
      "styles.css": `body { margin: 0; font-family: Inter, sans-serif; color: #111; }`,
      "assets/hero.png": "fake-png-bytes",
      "assets/logo.svg": "<svg></svg>",
    });
    try {
      const res = inspectProject(dir);
      assert.equal(res.exists, true);
      assert.deepEqual(ids(res.frameworks), ["plain-html"]);
      assert.deepEqual(ids(res.stylingSystems), ["plain-css"]);
      assert.ok(res.fonts.some((f) => f.includes("Newsreader")));
      assert.ok(res.fonts.some((f) => f.includes("Inter")));
      assert.equal(res.assets.images, 1);
      assert.equal(res.assets.svgs, 1);
      assert.ok(res.preservationRecommendations.length >= 1);
    } finally {
      cleanup(dir);
    }
  });

  test("2. React + Vite fixture distinguishes React framework from Vite build tool", () => {
    const dir = createFixture({
      "package.json": JSON.stringify({
        name: "react-vite-app",
        dependencies: {
          react: "^18.3.1",
          "react-dom": "^18.3.1",
          "lucide-react": "^0.400.0",
          "framer-motion": "^11.0.0",
        },
        devDependencies: {
          vite: "^5.4.0",
        },
      }),
      "vite.config.js": `throw new Error("MUST NEVER BE EXECUTED");`,
      "src/components/Navbar.tsx": `import React from "react"; export function Navbar() { return <nav />; }`,
      "src/App.tsx": `import { Navbar } from "./components/Navbar"; export default function App() { return <Navbar />; }`,
    });
    try {
      const res = inspectProject(dir);
      assert.deepEqual(ids(res.frameworks), ["react"]);
      assert.ok(!ids(res.frameworks).includes("vite"), "vite must not be classified as a UI framework");
      assert.deepEqual(ids(res.buildTools), ["vite"]);
      assert.deepEqual(ids(res.iconLibraries), ["lucide"]);
      assert.deepEqual(ids(res.animationLibraries), ["framer-motion"]);
      assert.ok(res.components.some((c) => c.name === "Navbar" && c.category === "navigation" && c.framework === "react"));
    } finally {
      cleanup(dir);
    }
  });

  test("3. Next.js fixture with next/font", () => {
    const dir = createFixture({
      "package.json": JSON.stringify({
        dependencies: { next: "14.2.5", react: "^18.3.1", "react-dom": "^18.3.1" },
      }),
      "next.config.mjs": `process.exit(99); // static inspection must never execute`,
      "app/layout.tsx": `import { Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google"; export default function RootLayout({ children }) { return <html><body>{children}</body></html>; }`,
      "components/PricingSection.tsx": `export const PricingSection = () => <section />;`,
    });
    try {
      const res = inspectProject(dir);
      assert.ok(ids(res.frameworks).includes("nextjs"));
      assert.ok(ids(res.frameworks).includes("react"));
      assert.ok(res.fonts.some((f) => f.includes("Plus Jakarta Sans")));
      assert.ok(res.fonts.some((f) => f.includes("JetBrains Mono")));
      assert.ok(res.components.some((c) => c.name === "PricingSection" && c.category === "section"));
    } finally {
      cleanup(dir);
    }
  });

  test("4. Vue fixture with framework-scoped styles", () => {
    const dir = createFixture({
      "package.json": JSON.stringify({
        dependencies: { vue: "^3.4.0", "lucide-vue-next": "^0.400.0" },
        devDependencies: { vite: "^5.0.0" },
      }),
      "src/components/MetricCard.vue": `<template><div class="card">42</div></template><style scoped>.card { padding: 1rem; }</style>`,
    });
    try {
      const res = inspectProject(dir);
      assert.deepEqual(ids(res.frameworks), ["vue"]);
      assert.ok(ids(res.stylingSystems).includes("framework-scoped"));
      assert.ok(res.components.some((c) => c.name === "MetricCard" && c.framework === "vue"));
    } finally {
      cleanup(dir);
    }
  });

  test("5. Nuxt fixture with Reka UI", () => {
    const dir = createFixture({
      "package.json": JSON.stringify({
        dependencies: { nuxt: "^3.12.0", vue: "^3.4.0", "reka-ui": "^2.0.0" },
      }),
      "nuxt.config.ts": `export default defineNuxtConfig({ devtools: { enabled: true } });`,
      "components/CommandDialog.vue": `<script setup>import { DialogRoot } from "reka-ui";</script><template><DialogRoot /></template>`,
    });
    try {
      const res = inspectProject(dir);
      assert.ok(ids(res.frameworks).includes("nuxt"));
      assert.ok(ids(res.componentLibraries).includes("reka-ui"));
      const comp = res.components.find((c) => c.name === "CommandDialog");
      assert.ok(comp);
      assert.ok(comp.primitiveDeps.includes("reka-ui"));
    } finally {
      cleanup(dir);
    }
  });

  test("6. SvelteKit fixture", () => {
    const dir = createFixture({
      "package.json": JSON.stringify({
        devDependencies: { "@sveltejs/kit": "^2.5.0", svelte: "^4.2.0", vite: "^5.0.0" },
      }),
      "svelte.config.js": `import adapter from '@sveltejs/adapter-auto'; export default { kit: { adapter: adapter() } };`,
      "src/lib/components/AlertBanner.svelte": `<div class="alert">Notice</div><style>.alert { color: red; }</style>`,
    });
    try {
      const res = inspectProject(dir);
      assert.ok(ids(res.frameworks).includes("sveltekit"));
      assert.ok(ids(res.frameworks).includes("svelte"));
      assert.ok(ids(res.stylingSystems).includes("framework-scoped"));
      assert.ok(res.components.some((c) => c.name === "AlertBanner" && c.framework === "svelte"));
    } finally {
      cleanup(dir);
    }
  });

  test("7. Astro fixture", () => {
    const dir = createFixture({
      "package.json": JSON.stringify({
        dependencies: { astro: "^4.10.0" },
      }),
      "astro.config.mjs": `export default {};`,
      "src/components/HeroBanner.astro": `<section><h1>Astro</h1></section><style>section { padding: 4rem; }</style>`,
    });
    try {
      const res = inspectProject(dir);
      assert.deepEqual(ids(res.frameworks), ["astro"]);
      assert.ok(ids(res.stylingSystems).includes("framework-scoped"));
      assert.ok(res.components.some((c) => c.name === "HeroBanner" && c.framework === "astro"));
    } finally {
      cleanup(dir);
    }
  });

  test("8. Tailwind v3 and Tailwind v4 fixtures", () => {
    const dirV3 = createFixture({
      "package.json": JSON.stringify({ devDependencies: { tailwindcss: "^3.4.4" } }),
      "tailwind.config.js": `module.exports = { content: ["./src/**/*.{js,tsx}"] };`,
      "src/index.css": `@tailwind base;\n@tailwind components;\n@tailwind utilities;`,
    });
    const dirV4 = createFixture({
      "package.json": JSON.stringify({ devDependencies: { tailwindcss: "^4.0.0", "@tailwindcss/vite": "^4.0.0" } }),
      "src/app.css": `@import "tailwindcss";\n@theme { --color-brand: #0ea5e9; --color-ink: #0f172a; --radius-card: 12px; }`,
    });
    try {
      const r3 = inspectProject(dirV3);
      assert.ok(ids(r3.stylingSystems).includes("tailwind"));
      assert.ok(!ids(r3.stylingSystems).includes("tailwind-v4"));

      const r4 = inspectProject(dirV4);
      assert.ok(ids(r4.stylingSystems).includes("tailwind-v4"));
      assert.ok(!ids(r4.stylingSystems).includes("tailwind"));
    } finally {
      cleanup(dirV3);
      cleanup(dirV4);
    }
  });

  test("9. CSS Modules + Sass fixture", () => {
    const dir = createFixture({
      "package.json": JSON.stringify({ dependencies: { react: "^18.3.0" }, devDependencies: { sass: "^1.77.0" } }),
      "src/components/Button.module.scss": `.btn { padding: 0.5rem 1rem; }`,
      "src/components/Button.tsx": `import styles from "./Button.module.scss"; export function Button() { return <button className={styles.btn} />; }`,
    });
    try {
      const res = inspectProject(dir);
      assert.ok(ids(res.stylingSystems).includes("css-modules"));
      assert.ok(ids(res.stylingSystems).includes("sass"));
    } finally {
      cleanup(dir);
    }
  });

  test("10. Headless component library + shadcn-local fixture", () => {
    const dir = createFixture({
      "package.json": JSON.stringify({
        dependencies: {
          react: "^18.3.1",
          "@radix-ui/react-dialog": "^1.1.1",
          "@base-ui-components/react": "^1.0.0",
          "class-variance-authority": "^0.7.0",
        },
      }),
      "components.json": JSON.stringify({
        $schema: "https://ui.shadcn.com/schema.json",
        style: "default",
        aliases: { ui: "@/components/ui" },
      }),
      "src/components/ui/Dialog.tsx": `import * as DialogPrimitive from "@radix-ui/react-dialog";\nexport function Dialog() { return <DialogPrimitive.Root />; }\nexport const DialogTrigger = DialogPrimitive.Trigger;`,
    });
    try {
      const res = inspectProject(dir);
      assert.ok(ids(res.componentLibraries).includes("radix-ui"));
      assert.ok(ids(res.componentLibraries).includes("base-ui"));
      assert.ok(ids(res.componentLibraries).includes("shadcn-local"));
      const dialog = res.components.find((c) => c.relativePath === "src/components/ui/Dialog.tsx");
      assert.ok(dialog);
      assert.equal(dialog.category, "ui-primitive");
      assert.ok(dialog.exports.includes("Dialog"));
      assert.ok(dialog.exports.includes("DialogTrigger"));
      assert.ok(dialog.primitiveDeps.includes("@radix-ui/react-dialog"));
    } finally {
      cleanup(dir);
    }
  });

  test("11. Design-token system fixture", () => {
    const dir = createFixture({
      "tokens.json": JSON.stringify({
        color: {
          brand: { $type: "color", $value: "#1d4ed8" },
          surface: { $type: "color", $value: "#f8fafc" },
        },
      }),
      "src/styles/tokens.css": `:root {
        --color-bg: #ffffff;
        --color-fg: #111827;
        --color-accent: #1d4ed8;
        --space-1: 4px;
        --space-2: 8px;
        --space-3: 12px;
        --space-4: 16px;
        --radius-sm: 4px;
        --radius-md: 8px;
        --font-sans: Inter, sans-serif;
      }`,
      "DESIGN.md": "# Design System\n\nPrimary brand palette and spacing scale.",
    });
    try {
      const res = inspectProject(dir);
      assert.equal(res.designSystem.hasDtcgTokens, true);
      assert.equal(res.designSystem.hasDesignDoc, true);
      assert.ok(res.designSystem.cssCustomPropertyCount >= 10);
      assert.equal(res.designSystem.maturity, "mature");
      assert.ok(res.designSystem.files.length >= 3);
    } finally {
      cleanup(dir);
    }
  });

  test("12. Multi-app monorepo fixture lists candidate apps without arbitrarily selecting one", () => {
    const dir = createFixture({
      "pnpm-workspace.yaml": `packages:\n  - "apps/*"\n  - "packages/*"\n`,
      "package.json": JSON.stringify({ name: "acme-monorepo", private: true }),
      "apps/marketing/package.json": JSON.stringify({ name: "@acme/marketing", dependencies: { astro: "^4.10.0" } }),
      "apps/dashboard/package.json": JSON.stringify({ name: "@acme/dashboard", dependencies: { next: "14.2.5", react: "^18.3.0" } }),
      "packages/ui/package.json": JSON.stringify({ name: "@acme/ui", dependencies: { react: "^18.3.0" } }),
    });
    try {
      const res = inspectProject(dir);
      assert.equal(res.workspace.isMonorepo, true);
      assert.equal(res.workspace.manager, "pnpm");
      assert.equal(res.workspace.selectedApp, null);
      assert.equal(res.workspace.candidateApps.length, 3);
      assert.ok(res.workspace.candidateApps.some((a) => a.relativePath === "apps/marketing" && a.frameworks.includes("astro")));
      assert.ok(res.workspace.candidateApps.some((a) => a.relativePath === "apps/dashboard" && a.frameworks.includes("nextjs")));
      assert.ok(res.preservationRecommendations.some((r) => r.includes("Confirm target workspace app")));
    } finally {
      cleanup(dir);
    }
  });
});

describe("project-inspector: edge cases & safety boundaries", () => {
  test("handles malformed package.json gracefully without crashing", () => {
    const dir = createFixture({
      "package.json": `{ "name": "broken", "dependencies": { `,
      "index.html": "<html><body>Hi</body></html>",
    });
    try {
      const res = inspectProject(dir);
      assert.equal(res.exists, true);
      assert.ok(res.warnings.some((w) => w.includes("Malformed JSON")));
      assert.ok(res.inspectionCoverage.errors.some((e) => e.code === "INVALID_JSON"));
      assert.deepEqual(ids(res.frameworks), ["plain-html"]);
    } finally {
      cleanup(dir);
    }
  });

  test("handles empty repository cleanly", () => {
    const dir = createFixture({});
    try {
      const res = inspectProject(dir);
      assert.equal(res.exists, true);
      assert.equal(res.inspectionCoverage.filesScanned, 0);
      assert.deepEqual(res.frameworks, []);
      assert.equal(res.designSystem.maturity, "none");
    } finally {
      cleanup(dir);
    }
  });

  test("handles nonexistent project directory cleanly", () => {
    const missing = path.join(os.tmpdir(), `ff-nonexistent-${Date.now()}`);
    const res = inspectProject(missing);
    assert.equal(res.exists, false);
    assert.ok(res.warnings.length >= 1);
  });

  test("skips symlinks and never traverses excluded directories", () => {
    const dir = createFixture({
      "index.html": "<html></html>",
      "node_modules/fake-pkg/package.json": JSON.stringify({ dependencies: { angular: "^18.0.0", "@angular/core": "^18.0.0" } }),
      ".git/config": "[core]",
      "dist/bundle.js": "console.log(1);",
      ".next/cache.json": "{}",
      ".formforge/artifacts/test.json": "{}",
    });
    const outsideFile = path.join(os.tmpdir(), `ff-outside-${Date.now()}.txt`);
    fs.writeFileSync(outsideFile, "secret", "utf8");
    try {
      fs.symlinkSync(outsideFile, path.join(dir, "linked-secret.txt"));
      fs.symlinkSync(dir, path.join(dir, "loop-dir"));

      const res = inspectProject(dir);
      assert.equal(res.inspectionCoverage.skippedSymlinks, 2);
      assert.equal(res.inspectionCoverage.filesScanned, 1);
      assert.ok(!ids(res.frameworks).includes("angular"), "node_modules must be excluded");
    } finally {
      cleanup(dir);
      fs.rmSync(outsideFile, { force: true });
    }
  });

  test("handles spaces in project path", () => {
    const parent = fs.mkdtempSync(path.join(os.tmpdir(), "ff inspector space "));
    const spacedDir = path.join(parent, "my cool project");
    fs.mkdirSync(path.join(spacedDir, "src"), { recursive: true });
    fs.writeFileSync(
      path.join(spacedDir, "package.json"),
      JSON.stringify({ dependencies: { react: "^18.3.0" } }),
      "utf8",
    );
    fs.writeFileSync(path.join(spacedDir, "src", "App.tsx"), "export function App() { return null; }", "utf8");
    try {
      const res = inspectProject(spacedDir);
      assert.equal(res.exists, true);
      assert.ok(ids(res.frameworks).includes("react"));
      assert.ok(res.components.some((c) => c.name === "App"));
    } finally {
      cleanup(parent);
    }
  });

  test("enforces scan truncation limits (maxFiles, maxDepth, maxBytesPerFile, maxComponents)", () => {
    const files = {};
    for (let i = 0; i < 12; i += 1) {
      files[`src/components/Comp${i}.tsx`] = `export function Comp${i}() { return <div />; }`;
    }
    files["a/b/c/d/deep.txt"] = "deep";
    files["big.css"] = "a".repeat(2048);

    const dir = createFixture(files);
    try {
      const res = inspectProject(dir, {
        maxFiles: 8,
        maxDepth: 2,
        maxBytesPerFile: 512,
        maxComponents: 3,
      });
      assert.equal(res.inspectionCoverage.truncated, true);
      assert.ok(res.inspectionCoverage.truncationReasons.includes("maxFiles"));
      assert.ok(res.inspectionCoverage.truncationReasons.includes("maxBytesPerFile"));
      assert.ok(res.inspectionCoverage.truncationReasons.includes("maxComponents"));
      assert.equal(res.components.length, 3);
      assert.ok(res.warnings.some((w) => w.includes("truncated")));
    } finally {
      cleanup(dir);
    }
  });
});
