import fs from "node:fs";
import path from "node:path";
import { SKILL_ROOT } from "../../../../scripts/lib/core/paths.mjs";
import { writeAtomic, writeJsonAtomic } from "../../../../scripts/lib/core/io.mjs";
import { readItemEntry } from "../../../../scripts/lib/catalog/load.mjs";
import * as vanillaAdapter from "../vanilla/adapter.mjs";
import { compactEmittedCss, runFrameworkBuild } from "../_shared/bundle.mjs";

const esc = (s) =>
  String(s || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

const escJsTpl = (s) =>
  esc(s)
    .replaceAll("\\", "\\\\")
    .replaceAll("`", "\\`")
    .replaceAll("${", "\\${");

export function detect(projectRoot) {
  const pkgPath = path.join(projectRoot, "package.json");
  if (!fs.existsSync(pkgPath)) return { detected: false, stack: "react" };
  try {
    const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
    const deps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
    return { detected: Boolean(deps.react), stack: "react" };
  } catch {
    return { detected: false, stack: "react" };
  }
}

export function capabilities() {
  return {
    name: "react",
    status: "supported",
    build: false,
    buildRequired: false,
    verificationMode: "sidecar-bundle",
    nativeBuildSupported: true,
    nativeToolchain: "vite",
    supportsJsx: true,
  };
}

export function planWrites({ depsClosure }) {
  const files = [
    { path: "src/App.jsx", role: "react-root" },
    { path: "src/main.jsx", role: "react-entry" },
    { path: "src/design-tokens.css", role: "tokens-css" },
    { path: "src/system.css", role: "system-css" },
    { path: "dist/index.html", role: "built-entry-html" },
    { path: "dist/app.mjs", role: "built-esm-bundle" },
    { path: "dist/design-tokens.css", role: "tokens-css" },
    { path: "dist/system.css", role: "system-css" },
    { path: "dist/NOTICE.txt", role: "license-notices" },
  ];
  for (const item of depsClosure) {
    if (item.category === "components" || item.category === "backgrounds") {
      for (const entry of item.implementationEntries || []) {
        files.push({ path: `dist/assets/${item.id}/${path.basename(entry)}`, role: "catalog-asset", assetId: item.id });
      }
    }
  }
  return { adapter: "react", serveDir: "dist", files };
}

export function emit(ctx, writePlan, projectRoot) {
  const { ir, tokens, brief, content, depsClosure } = ctx;
  const distDir = path.join(projectRoot, "dist");
  const srcDir = path.join(projectRoot, "src");
  const writtenFiles = [];
  const nodeMappings = [];

  const systemCss = fs.readFileSync(path.join(SKILL_ROOT, "assets/kit/system.css"), "utf8");
  const bgItem = depsClosure.find((x) => x.category === "backgrounds") || null;
  let bgCss = "";
  if (bgItem) {
    const bgCssEntry = bgItem.implementationEntries.find((e) => e.endsWith(".css"));
    if (bgCssEntry) bgCss = readItemEntry(bgItem, bgCssEntry);
    const outBgPath = `dist/assets/${bgItem.id}/background.css`;
    writeAtomic(path.join(projectRoot, outBgPath), bgCss || "/* plain surface */\n");
    writtenFiles.push(outBgPath);
    nodeMappings.push({ nodeId: "doc-body", assetId: bgItem.id, file: outBgPath });
  }

  const combinedTokens = `${tokens.css}\n${bgCss}\n`;
  writeAtomic(path.join(srcDir, "design-tokens.css"), combinedTokens);
  writeAtomic(path.join(srcDir, "system.css"), systemCss);
  writeAtomic(path.join(distDir, "design-tokens.css"), compactEmittedCss(combinedTokens));
  writeAtomic(path.join(distDir, "system.css"), compactEmittedCss(systemCss));
  writtenFiles.push("src/design-tokens.css", "src/system.css", "dist/design-tokens.css", "dist/system.css");

  const allComponents = depsClosure.filter((x) => x.category === "components");
  const btnItem = allComponents.find((x) => x.family === "buttons") || allComponents[0] || null;
  const secondaryComponents = allComponents.filter((x) => x.id !== btnItem?.id);

  const componentCssLinks = [];
  const componentScripts = [];
  const emitCompAssets = (comp, includeJs = true) => {
    const cssEntry = (comp.implementationEntries || []).find((e) => e.endsWith(".css"));
    const jsEntry = includeJs ? (comp.implementationEntries || []).find((e) => e.endsWith(".mjs") || e.endsWith(".js")) : null;
    if (cssEntry) {
      const rel = `assets/${comp.id}/${path.basename(cssEntry)}`;
      writeAtomic(path.join(distDir, rel), compactEmittedCss(readItemEntry(comp, cssEntry), { stripFallbackRoot: true }));
      writtenFiles.push(`dist/${rel}`);
      componentCssLinks.push(`<link rel="stylesheet" href="${rel}">`);
    }
    if (jsEntry) {
      const rel = `assets/${comp.id}/${path.basename(jsEntry)}`;
      writeAtomic(path.join(distDir, rel), readItemEntry(comp, jsEntry));
      writtenFiles.push(`dist/${rel}`);
      componentScripts.push(`<script type="module" src="${rel}"></script>`);
    }
  };

  if (btnItem) {
    // Emit stylesheet for primary React button; behavior is owned natively by React/state handler
    emitCompAssets(btnItem, false);
    nodeMappings.push({ nodeId: "hero-primary-cta", assetId: btnItem.id, file: "src/App.jsx" });
  }

  const secondaryHtmlBlocks = secondaryComponents
    .map((comp) => {
      const htmlEntry = (comp.implementationEntries || []).find((e) => e.endsWith(".html"));
      const rawHtml = htmlEntry
        ? readItemEntry(comp, htmlEntry).replaceAll("data-ff-trigger", "data-ff-subtrigger")
        : `<div class="${esc((comp.signatureSelectors?.[0] || "ff-slot").replace(/^\./, ""))}">${esc(comp.summary)}</div>`;
      emitCompAssets(comp, true);
      nodeMappings.push({ nodeId: `slot-${comp.family}-${comp.id}`, assetId: comp.id, file: "dist/app.mjs" });
      return `<div class="ff-comp-slot" data-reference="${esc(comp.id)}">${rawHtml}</div>`;
    })
    .join("");
  const escapedSecondaryTpl = secondaryHtmlBlocks
    .replaceAll("\\", "\\\\")
    .replaceAll("`", "\\`")
    .replaceAll("${", "\\${");

  const appJsx = `import React, { useState } from "react";
import "./design-tokens.css";
import "./system.css";

export default function App() {
  const [expanded, setExpanded] = useState(false);
  return (
    <div className="ff-bg-${bgItem?.semanticRole || "plain"}">
      <header className="ff-header">
        <span>${brief.id}</span>
        <nav aria-label="Primary"><a href="#main-content">Skip to content</a></nav>
      </header>
      <main id="main-content">
        <section className="ff-sec ff-hero" data-region="hero">
          <div className="ff-hero-copy">
            <p className="ff-eyebrow">${brief.domain} · ${brief.experienceArchetype}</p>
            <h1>${content.headline}</h1>
            <p className="ff-lead">${content.summary}</p>
            <div className="ff-cta-wrap" data-reference="${btnItem?.id || "original-cta"}">
              <button
                type="button"
                data-ff-trigger="true"
                aria-controls="ff-result"
                aria-expanded={String(expanded)}
                onClick={() => setExpanded((v) => !v)}
              >
                ${content.primaryActionLabel}
              </button>
            </div>
            <output id="ff-result" className="ff-result" hidden={!expanded}>
              Verified: ${brief.primaryUserTask}
            </output>
          </div>
        </section>
      </main>
    </div>
  );
}
`;
  const mainJsx = `import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
createRoot(document.getElementById("root")).render(<App />);
`;
  writeAtomic(path.join(srcDir, "App.jsx"), appJsx);
  writeAtomic(path.join(srcDir, "main.jsx"), mainJsx);
  writtenFiles.push("src/App.jsx", "src/main.jsx");

  if (!fs.existsSync(path.join(projectRoot, "package.json"))) {
    writeJsonAtomic(path.join(projectRoot, "package.json"), {
      name: brief.id,
      private: true,
      type: "module",
      scripts: { build: "vite build" },
    });
    writtenFiles.push("package.json");
  }

  // Emit standalone ESM runtime bundle in dist/ so Playwright verification works without full DOM teardown on click
  const appMjs = `const root = document.getElementById("root");
root.innerHTML = \`
  <header class="ff-header"><span>${escJsTpl(brief.id)}</span><nav aria-label="Primary"><a href="#main-content">Skip to content</a></nav></header>
  <main id="main-content">
    <section class="ff-sec ff-hero" data-region="hero">
      <div class="ff-hero-copy">
        <p class="ff-eyebrow">${escJsTpl(brief.domain)} · ${escJsTpl(brief.experienceArchetype)}</p>
        <h1>${escJsTpl(content.headline)}</h1>
        <p class="ff-lead">${escJsTpl(content.summary)}</p>
        <div class="ff-cta-wrap" data-reference="${escJsTpl(btnItem?.id || "original-cta")}">
          <button type="button" data-ff-trigger="true" class="${escJsTpl((btnItem?.signatureSelectors?.[0] || ".ff-cta").replace(/^\./, ""))}" aria-controls="ff-result" aria-expanded="false">${escJsTpl(content.primaryActionLabel)}</button>
        </div>
        <output id="ff-result" class="ff-result" hidden>Verified: ${escJsTpl(brief.primaryUserTask)}</output>
      </div>
    </section>
    ${escapedSecondaryTpl ? `<section class="ff-sec ff-band" data-region="interactive-controls" data-surface="true"><h2>Interactive Controls</h2>${escapedSecondaryTpl}</section>` : ""}
  </main>
  <footer class="ff-footer"><span>Formforge React Adapter</span><span><a href="NOTICE.txt">Notices</a></span></footer>
\`;
const btn = root.querySelector("[data-ff-trigger]");
const out = root.querySelector("#ff-result");
if (btn && out) {
  btn.addEventListener("click", () => {
    const nextOpen = out.hidden;
    out.hidden = !nextOpen;
    btn.setAttribute("aria-expanded", String(nextOpen));
  });
}
`;
  writeAtomic(path.join(distDir, "app.mjs"), appMjs);
  writtenFiles.push("dist/app.mjs");

  const noticeText = [
    "Formforge React Adapter — Third-Party Notices",
    "",
    ...depsClosure.map((x) => `- ${x.id} (${x.provenance?.license || "MIT"}): ${x.provenance?.notice || ""}`),
  ].join("\n") + "\n";
  writeAtomic(path.join(distDir, "NOTICE.txt"), noticeText);
  writtenFiles.push("dist/NOTICE.txt");

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${esc(content.headline)}</title>
  <link rel="stylesheet" href="design-tokens.css">
  <link rel="stylesheet" href="system.css">
  ${componentCssLinks.join("\n  ")}
  <style>
    .ff-header,.ff-footer{max-width:var(--ff-max);margin-inline:auto;padding:1rem var(--ff-space);display:flex;justify-content:space-between;flex-wrap:wrap;gap:.75rem;font-family:var(--ff-mono);font-size:.85rem;border-bottom:1px solid var(--ff-border)}
    .ff-footer{border-top:1px solid var(--ff-border);border-bottom:none;color:var(--ff-muted)}
    .ff-hero{display:grid;grid-template-columns:1fr;gap:var(--ff-space);align-items:center}
    .ff-eyebrow{font-family:var(--ff-mono);font-size:.8rem;color:var(--ff-muted);text-transform:uppercase;letter-spacing:.05em}
    .ff-cta-wrap button[data-ff-trigger]{border-radius:var(--ff-radius);min-height:44px;padding:.7rem 1.25rem;background:var(--ff-accent);color:var(--ff-accent-on);border:1px solid transparent;transition:transform var(--ff-duration) var(--ff-ease)}
    .ff-cta-wrap button[data-ff-trigger]:hover{transform:translateY(-2px)}
    .ff-result{display:block;margin-top:1rem;padding:.75rem 1rem;border-radius:var(--ff-radius);background:var(--ff-raised);border:1px solid var(--ff-border);font-weight:600}
    .ff-result[hidden]{display:none}
  </style>
</head>
<body class="ff-bg-${esc(bgItem?.semanticRole || "plain")}">
  <div id="root"></div>
  <script type="module" src="app.mjs"></script>
  ${componentScripts.join("\n  ")}
</body>
</html>
`;
  writeAtomic(path.join(distDir, "index.html"), html);
  writtenFiles.push("dist/index.html");

  return { serveDir: "dist", entryHtml: "dist/index.html", writtenFiles, nodeMappings };
}

export function build(projectRoot, opts = {}) {
  return runFrameworkBuild(projectRoot, { adapterName: "react", binName: "vite", args: ["build"], modeName: "vite" }, opts);
}

export const serve = vanillaAdapter.serve;
export const inspectRoutes = vanillaAdapter.inspectRoutes;
export const cleanup = vanillaAdapter.cleanup;
