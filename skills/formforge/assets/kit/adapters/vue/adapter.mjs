import path from "node:path";
import { writeAtomic } from "../../../../scripts/lib/core/io.mjs";
import * as vanillaAdapter from "../vanilla/adapter.mjs";
import { esc, emitFrameworkDistBundle, planFrameworkBaseWrites, readPackageDeps, runFrameworkBuild } from "../_shared/bundle.mjs";

export function detect(projectRoot) {
  const deps = readPackageDeps(projectRoot);
  return { detected: Boolean(deps?.vue), stack: "vue" };
}

export function capabilities() {
  return {
    name: "vue",
    status: "supported",
    build: false,
    buildRequired: false,
    verificationMode: "sidecar-bundle",
    nativeBuildSupported: true,
    nativeToolchain: "vite",
    supportsSfc: true,
  };
}

export function planWrites({ depsClosure }) {
  return {
    adapter: "vue",
    serveDir: "dist",
    files: planFrameworkBaseWrites(
      [
        { path: "src/App.vue", role: "vue-root-sfc" },
        { path: "src/main.js", role: "vue-entry" },
        { path: "src/tokens.css", role: "vue-tokens" },
      ],
      depsClosure,
    ),
  };
}

export function emit(ctx, writePlan, projectRoot) {
  const { brief, content, depsClosure, tokens } = ctx;
  const bundle = emitFrameworkDistBundle({
    adapterLabel: "Formforge Vue Adapter",
    primarySourceFile: "src/App.vue",
    tokens,
    brief,
    content,
    depsClosure,
    projectRoot,
  });

  writeAtomic(path.join(projectRoot, "src/tokens.css"), `${bundle.combinedTokens}\n${bundle.systemCss}\n`);
  writeAtomic(
    path.join(projectRoot, "src/App.vue"),
    `<script setup>\nimport { ref } from "vue";\nconst open = ref(false);\n</script>\n<template>\n  <main id="main-content">\n    <section class="ff-sec ff-hero" data-region="hero">\n      <h1>${esc(content.headline)}</h1>\n      <p>${esc(content.summary)}</p>\n      <div class="ff-cta-wrap" data-reference="${esc(bundle.btnItem?.id || "original-cta")}">\n        <button type="button" data-ff-trigger="true" aria-controls="ff-result" :aria-expanded="String(open)" @click="open = !open">${esc(content.primaryActionLabel)}</button>\n      </div>\n      <output id="ff-result" class="ff-result" :hidden="!open">Verified: ${esc(brief.primaryUserTask)}</output>\n    </section>\n  </main>\n</template>\n`,
  );
  writeAtomic(
    path.join(projectRoot, "src/main.js"),
    `import { createApp } from "vue";\nimport "./tokens.css";\nimport App from "./App.vue";\ncreateApp(App).mount("#app");\n`,
  );

  return {
    serveDir: "dist",
    entryHtml: "dist/index.html",
    writtenFiles: ["src/tokens.css", "src/App.vue", "src/main.js", ...bundle.writtenFiles],
    nodeMappings: bundle.nodeMappings,
  };
}

export function build(projectRoot, opts = {}) {
  return runFrameworkBuild(projectRoot, { adapterName: "vue", binName: "vite", args: ["build"], modeName: "vite" }, opts);
}
export const serve = vanillaAdapter.serve;
export const inspectRoutes = vanillaAdapter.inspectRoutes;
export const cleanup = vanillaAdapter.cleanup;
