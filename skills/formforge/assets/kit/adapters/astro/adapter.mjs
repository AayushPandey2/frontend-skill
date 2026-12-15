import path from "node:path";
import { writeAtomic } from "../../../../scripts/lib/core/io.mjs";
import * as vanillaAdapter from "../vanilla/adapter.mjs";
import { esc, emitFrameworkDistBundle, planFrameworkBaseWrites, readPackageDeps, runFrameworkBuild } from "../_shared/bundle.mjs";

export function detect(projectRoot) {
  const deps = readPackageDeps(projectRoot);
  return { detected: Boolean(deps?.astro), stack: "astro" };
}

export function capabilities() {
  return {
    name: "astro",
    status: "supported",
    build: false,
    buildRequired: false,
    verificationMode: "sidecar-bundle",
    nativeBuildSupported: true,
    nativeToolchain: "astro",
    supportsIslands: true,
  };
}

export function planWrites({ depsClosure }) {
  return {
    adapter: "astro",
    serveDir: "dist",
    files: planFrameworkBaseWrites(
      [
        { path: "src/pages/index.astro", role: "astro-page" },
        { path: "src/styles/tokens.css", role: "astro-tokens" },
      ],
      depsClosure,
    ),
  };
}

export function emit(ctx, writePlan, projectRoot) {
  const { brief, content, depsClosure, tokens } = ctx;
  const bundle = emitFrameworkDistBundle({
    adapterLabel: "Formforge Astro Adapter",
    primarySourceFile: "src/pages/index.astro",
    tokens,
    brief,
    content,
    depsClosure,
    projectRoot,
  });

  writeAtomic(path.join(projectRoot, "src/styles/tokens.css"), `${bundle.combinedTokens}\n${bundle.systemCss}\n`);
  writeAtomic(
    path.join(projectRoot, "src/pages/index.astro"),
    `---\nimport "../styles/tokens.css";\nconst title = ${JSON.stringify(content.headline)};\n---\n<html lang="en">\n  <head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{title}</title></head>\n  <body class="ff-bg-${esc(bundle.bgItem?.semanticRole || "plain")}">\n    <main id="main-content">\n      <section class="ff-sec ff-hero" data-region="hero">\n        <h1>${esc(content.headline)}</h1>\n        <p>${esc(content.summary)}</p>\n        <div class="ff-cta-wrap" data-reference="${esc(bundle.btnItem?.id || "original-cta")}">\n          <button type="button" data-ff-trigger="true">${esc(content.primaryActionLabel)}</button>\n        </div>\n        <output id="ff-result" class="ff-result" hidden>Verified: ${esc(brief.primaryUserTask)}</output>\n      </section>\n    </main>\n  </body>\n</html>\n`,
  );

  return {
    serveDir: "dist",
    entryHtml: "dist/index.html",
    writtenFiles: ["src/styles/tokens.css", "src/pages/index.astro", ...bundle.writtenFiles],
    nodeMappings: bundle.nodeMappings,
  };
}

export function build(projectRoot, opts = {}) {
  return runFrameworkBuild(projectRoot, { adapterName: "astro", binName: "astro", args: ["build"], modeName: "astro" }, opts);
}
export const serve = vanillaAdapter.serve;
export const inspectRoutes = vanillaAdapter.inspectRoutes;
export const cleanup = vanillaAdapter.cleanup;
