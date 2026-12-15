import path from "node:path";
import { writeAtomic } from "../../../../scripts/lib/core/io.mjs";
import * as vanillaAdapter from "../vanilla/adapter.mjs";
import { esc, emitFrameworkDistBundle, planFrameworkBaseWrites, readPackageDeps, runFrameworkBuild } from "../_shared/bundle.mjs";

export function detect(projectRoot) {
  const deps = readPackageDeps(projectRoot);
  return { detected: Boolean(deps?.next), stack: "next" };
}

export function capabilities() {
  return {
    name: "next",
    status: "supported",
    build: false,
    buildRequired: false,
    verificationMode: "sidecar-bundle",
    nativeBuildSupported: true,
    nativeToolchain: "next",
    supportsAppRouter: true,
  };
}

export function planWrites({ depsClosure }) {
  return {
    adapter: "next",
    serveDir: "dist",
    files: planFrameworkBaseWrites(
      [
        { path: "app/layout.jsx", role: "next-layout" },
        { path: "app/page.jsx", role: "next-page" },
        { path: "app/globals.css", role: "next-globals-css" },
      ],
      depsClosure,
    ),
  };
}

export function emit(ctx, writePlan, projectRoot) {
  const { brief, content, depsClosure, tokens } = ctx;
  const bundle = emitFrameworkDistBundle({
    adapterLabel: "Formforge Next Adapter",
    primarySourceFile: "app/page.jsx",
    tokens,
    brief,
    content,
    depsClosure,
    projectRoot,
  });

  writeAtomic(path.join(projectRoot, "app/globals.css"), `${bundle.combinedTokens}\n${bundle.systemCss}\n`);
  writeAtomic(
    path.join(projectRoot, "app/layout.jsx"),
    `import "./globals.css";\nexport const metadata = { title: ${JSON.stringify(content.headline)} };\nexport default function RootLayout({ children }) {\n  return <html lang="en"><body className="ff-bg-${esc(bundle.bgItem?.semanticRole || "plain")}">{children}</body></html>;\n}\n`,
  );
  writeAtomic(
    path.join(projectRoot, "app/page.jsx"),
    `"use client";\nimport { useState } from "react";\nexport default function Page() {\n  const [open, setOpen] = useState(false);\n  return (\n    <main id="main-content">\n      <section className="ff-sec ff-hero" data-region="hero">\n        <h1>${esc(content.headline)}</h1>\n        <p>${esc(content.summary)}</p>\n        <div className="ff-cta-wrap" data-reference="${esc(bundle.btnItem?.id || "original-cta")}">\n          <button type="button" data-ff-trigger="true" aria-controls="ff-result" aria-expanded={String(open)} onClick={() => setOpen((v) => !v)}>${esc(content.primaryActionLabel)}</button>\n        </div>\n        <output id="ff-result" className="ff-result" hidden={!open}>Verified: ${esc(brief.primaryUserTask)}</output>\n      </section>\n    </main>\n  );\n}\n`,
  );

  return {
    serveDir: "dist",
    entryHtml: "dist/index.html",
    writtenFiles: ["app/globals.css", "app/layout.jsx", "app/page.jsx", ...bundle.writtenFiles],
    nodeMappings: bundle.nodeMappings,
  };
}

export function build(projectRoot, opts = {}) {
  return runFrameworkBuild(projectRoot, { adapterName: "next", binName: "next", args: ["build"], modeName: "next" }, opts);
}
export const serve = vanillaAdapter.serve;
export const inspectRoutes = vanillaAdapter.inspectRoutes;
export const cleanup = vanillaAdapter.cleanup;
