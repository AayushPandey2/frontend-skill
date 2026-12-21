import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

import {
  PATCHABILITY_CLASSES,
  classifyPatchabilityAndMap,
} from "../../skills/formforge/scripts/lib/handoff/protect.mjs";
import { hashFileSha256 } from "../../skills/formforge/scripts/lib/core/io.mjs";

function makeTempDir(t, prefix = "ff-patchability-") {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test("classifyPatchabilityAndMap: 1. DIRECT_TOKEN maps unique CSS custom property with exact baseRevisionSha256 (even in Tailwind project)", (t) => {
  const dir = makeTempDir(t);
  fs.mkdirSync(path.join(dir, "src"), { recursive: true });
  fs.writeFileSync(
    path.join(dir, "package.json"),
    JSON.stringify({ dependencies: { react: "^19.0.0", tailwindcss: "^4.0.0" } }),
  );
  const tokensPath = path.join(dir, "src", "tokens.css");
  fs.writeFileSync(
    tokensPath,
    ":root {\n  --brand-accent: #2563eb;\n  --surface-card: #ffffff;\n}\n",
  );
  fs.writeFileSync(
    path.join(dir, "src", "app.css"),
    '@import "tailwindcss";\n@theme {\n  --color-primary: #2563eb;\n}\n',
  );

  const expectedSha = hashFileSha256(tokensPath);

  const res = classifyPatchabilityAndMap({
    projectDir: dir,
    experiment: {
      experimentId: "exp-token",
      variants: [
        {
          id: "v-teal",
          css: ":root { --brand-accent: #0f766e; }",
        },
      ],
    },
    variantId: "v-teal",
  });

  assert.equal(res.patchability, PATCHABILITY_CLASSES.DIRECT_TOKEN);
  assert.equal(res.eligibleForAutoApply, true);
  assert.equal(res.targets.length, 1);
  assert.equal(res.targets[0].path, "src/tokens.css");
  assert.equal(res.targets[0].baseRevisionSha256, expectedSha);
  assert.equal(res.targets[0].edits.length, 1);
  assert.equal(res.targets[0].edits[0].expectedOriginal, "--brand-accent: #2563eb;");
  assert.equal(res.targets[0].edits[0].replacement, "--brand-accent: #0f766e;");
  assert.equal(res.targets[0].edits[0].selectorContext, ":root");
});

test("classifyPatchabilityAndMap: 2. DIRECT_CSS maps unique static CSS rule declaration with exact baseRevisionSha256", (t) => {
  const dir = makeTempDir(t);
  fs.mkdirSync(path.join(dir, "styles"), { recursive: true });
  const cssPath = path.join(dir, "styles", "landing.css");
  fs.writeFileSync(
    cssPath,
    ".hero-cta {\n  background-color: #1d4ed8;\n  border-radius: 6px;\n}\n",
  );
  const expectedSha = hashFileSha256(cssPath);

  const res = classifyPatchabilityAndMap({
    projectDir: dir,
    experiment: {
      experimentId: "exp-css",
      variants: [
        {
          id: "v-radius",
          css: ".hero-cta { border-radius: 12px; background-color: #0f766e; }",
        },
      ],
    },
    variantId: "v-radius",
  });

  assert.equal(res.patchability, PATCHABILITY_CLASSES.DIRECT_CSS);
  assert.equal(res.eligibleForAutoApply, true);
  assert.equal(res.targets.length, 1);
  assert.equal(res.targets[0].path, "styles/landing.css");
  assert.equal(res.targets[0].baseRevisionSha256, expectedSha);
  assert.equal(res.targets[0].edits.length, 2);
});

test("classifyPatchabilityAndMap: 3. FRAMEWORK_SOURCE rejects Tailwind @theme, CSS Modules, and .tsx/.vue/.svelte targets", (t) => {
  const dir = makeTempDir(t);
  fs.mkdirSync(path.join(dir, "src"), { recursive: true });
  fs.writeFileSync(
    path.join(dir, "package.json"),
    JSON.stringify({ dependencies: { react: "^19.0.0", tailwindcss: "^4.0.0" } }),
  );
  fs.writeFileSync(
    path.join(dir, "src", "app.css"),
    '@import "tailwindcss";\n@theme {\n  --color-primary: #2563eb;\n}\n',
  );
  fs.writeFileSync(path.join(dir, "src", "Button.module.css"), ".btn { color: #111; }\n");
  fs.writeFileSync(path.join(dir, "src", "Hero.tsx"), "export function Hero() { return <div className='bg-blue-600' />; }\n");

  const themeRes = classifyPatchabilityAndMap({
    projectDir: dir,
    experiment: {
      variants: [{ id: "v1", css: "@theme { --color-primary: #0f766e; }" }],
    },
    variantId: "v1",
  });
  assert.equal(themeRes.patchability, PATCHABILITY_CLASSES.FRAMEWORK_SOURCE);
  assert.equal(themeRes.eligibleForAutoApply, false);

  const modRes = classifyPatchabilityAndMap({
    projectDir: dir,
    experiment: {
      variants: [{ id: "v2", css: ".btn { color: #0f766e; }", targetFile: "src/Button.module.css" }],
    },
    variantId: "v2",
  });
  assert.equal(modRes.patchability, PATCHABILITY_CLASSES.FRAMEWORK_SOURCE);
  assert.equal(modRes.eligibleForAutoApply, false);

  const tsxRes = classifyPatchabilityAndMap({
    projectDir: dir,
    experiment: {
      variants: [{ id: "v3", css: ".bg-blue-600 { background-color: #0f766e; }", targetFile: "src/Hero.tsx" }],
    },
    variantId: "v3",
  });
  assert.equal(tsxRes.patchability, PATCHABILITY_CLASSES.FRAMEWORK_SOURCE);
  assert.equal(tsxRes.eligibleForAutoApply, false);
});

test("classifyPatchabilityAndMap: 4. BUILDER_HANDOFF_REQUIRED for structural/image-candidate swaps and ambiguous (>1) declarations", (t) => {
  const dir = makeTempDir(t);
  fs.mkdirSync(path.join(dir, "src"), { recursive: true });
  fs.writeFileSync(path.join(dir, "src", "a.css"), ".card { padding: 16px; }\n:root { --gap: 12px; }\n");
  fs.writeFileSync(path.join(dir, "src", "b.css"), ".card { padding: 20px; }\n[data-theme='dark'] { --gap: 16px; }\n");

  const structuralRes = classifyPatchabilityAndMap({
    projectDir: dir,
    experiment: {
      variants: [
        {
          id: "v-img",
          kind: "image-candidate",
          html: "<img src='./hero-v2.webp' alt='Updated hero' />",
        },
      ],
    },
    variantId: "v-img",
  });
  assert.equal(structuralRes.patchability, PATCHABILITY_CLASSES.BUILDER_HANDOFF_REQUIRED);
  assert.equal(structuralRes.eligibleForAutoApply, false);
  assert.ok(structuralRes.builderHandoff?.required);

  // Ambiguous CSS selector across a.css and b.css without targetFile -> NEVER guesses!
  const ambiguousCssRes = classifyPatchabilityAndMap({
    projectDir: dir,
    experiment: {
      variants: [{ id: "v-amb", css: ".card { padding: 24px; }" }],
    },
    variantId: "v-amb",
  });
  assert.equal(ambiguousCssRes.patchability, PATCHABILITY_CLASSES.BUILDER_HANDOFF_REQUIRED);
  assert.equal(ambiguousCssRes.eligibleForAutoApply, false);
  assert.equal(ambiguousCssRes.targets.length, 0);

  // Ambiguous token across :root and [data-theme='dark'] when no selector context is supplied
  const ambiguousTokenRes = classifyPatchabilityAndMap({
    projectDir: dir,
    experiment: {
      variants: [{ id: "v-tok-amb", tokens: { "--gap": "20px" } }],
    },
    variantId: "v-tok-amb",
  });
  assert.equal(ambiguousTokenRes.patchability, PATCHABILITY_CLASSES.BUILDER_HANDOFF_REQUIRED);
  assert.equal(ambiguousTokenRes.eligibleForAutoApply, false);
});

test("classifyPatchabilityAndMap: 5. UNSAFE_TO_PERSIST for !important hacks, external hotlinks, blocked domains, protected paths, and unknown third-party styles", (t) => {
  const dir = makeTempDir(t);
  fs.mkdirSync(path.join(dir, "src"), { recursive: true });
  fs.mkdirSync(path.join(dir, "dist"), { recursive: true });
  fs.writeFileSync(path.join(dir, "src", "main.css"), ".hero { color: #111; }\n");
  fs.writeFileSync(path.join(dir, "dist", "out.css"), ".prod { color: #222; }\n");

  const importantRes = classifyPatchabilityAndMap({
    projectDir: dir,
    experiment: {
      variants: [{ id: "v-imp", css: ".hero { color: #000 !important; }" }],
    },
    variantId: "v-imp",
  });
  assert.equal(importantRes.patchability, PATCHABILITY_CLASSES.UNSAFE_TO_PERSIST);
  assert.equal(importantRes.eligibleForAutoApply, false);

  const hotlinkRes = classifyPatchabilityAndMap({
    projectDir: dir,
    experiment: {
      variants: [{ id: "v-hot", css: ".hero { background-image: url(https://evil.cdn/x.png); }" }],
    },
    variantId: "v-hot",
  });
  assert.equal(hotlinkRes.patchability, PATCHABILITY_CLASSES.UNSAFE_TO_PERSIST);

  const undrawRes = classifyPatchabilityAndMap({
    projectDir: dir,
    experiment: {
      variants: [{ id: "v-undraw", css: ".hero { background-image: url(https://undraw.co/a.svg); }" }],
    },
    variantId: "v-undraw",
  });
  assert.equal(undrawRes.patchability, PATCHABILITY_CLASSES.UNSAFE_TO_PERSIST);

  const distRes = classifyPatchabilityAndMap({
    projectDir: dir,
    experiment: {
      variants: [{ id: "v-dist", css: ".prod { color: #000; }" }],
    },
    variantId: "v-dist",
  });
  assert.equal(distRes.patchability, PATCHABILITY_CLASSES.UNSAFE_TO_PERSIST);

  const unknownRes = classifyPatchabilityAndMap({
    projectDir: dir,
    experiment: {
      variants: [{ id: "v-vendor", css: ".third-party-chat-widget { color: #333; }" }],
    },
    variantId: "v-vendor",
  });
  assert.equal(unknownRes.patchability, PATCHABILITY_CLASSES.UNSAFE_TO_PERSIST);
});
