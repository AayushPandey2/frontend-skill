import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { SKILL_ROOT } from "../../../../scripts/lib/core/paths.mjs";
import { writeAtomic } from "../../../../scripts/lib/core/io.mjs";
import { readItemEntry } from "../../../../scripts/lib/catalog/load.mjs";
import { compactEmittedCss } from "../_shared/bundle.mjs";

const esc = (s) =>
  String(s || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

const activeServers = new Set();

export function detect(projectRoot) {
  return { detected: fs.existsSync(path.join(projectRoot, "index.html")) || !fs.existsSync(path.join(projectRoot, "package.json")), stack: "vanilla" };
}

export function capabilities() {
  return {
    name: "vanilla",
    status: "supported",
    build: false,
    buildRequired: false,
    verificationMode: "native-build",
    nativeBuildSupported: false,
    supportsCssModules: false,
  };
}

export function planWrites({ ir, depsClosure }, projectRoot) {
  const files = [
    { path: "dist/index.html", role: "entry-html" },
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
  return { adapter: "vanilla", serveDir: "dist", files };
}

export function emit({ ir, tokens, brief, content, depsClosure }, writePlan, projectRoot) {
  const distDir = path.join(projectRoot, "dist");
  const writtenFiles = [];
  const nodeMappings = [];

  const systemCss = fs.readFileSync(path.join(SKILL_ROOT, "assets/kit/system.css"), "utf8");
  writeAtomic(path.join(distDir, "system.css"), compactEmittedCss(systemCss));
  writtenFiles.push("dist/system.css");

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

  writeAtomic(path.join(distDir, "design-tokens.css"), compactEmittedCss(`${tokens.css}\n${bgCss}\n`));
  writtenFiles.push("dist/design-tokens.css");

  const allComponents = depsClosure.filter((x) => x.category === "components");
  const btnItem = allComponents.find((x) => x.family === "buttons") || allComponents[0] || null;
  const secondaryComponents = allComponents.filter((x) => x.id !== btnItem?.id);

  let ctaMarkup = `<button type="button" data-ff-trigger="true" class="ff-cta-fallback">${esc(content.primaryActionLabel)}</button>`;
  const componentCssLinks = [];
  const componentScripts = [];

  const emitCompAssets = (comp) => {
    const cssEntry = (comp.implementationEntries || []).find((e) => e.endsWith(".css"));
    const jsEntry = (comp.implementationEntries || []).find((e) => e.endsWith(".mjs") || e.endsWith(".js"));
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
    const htmlEntry = (btnItem.implementationEntries || []).find((e) => e.endsWith(".html"));
    if (htmlEntry) {
      const rawHtml = readItemEntry(btnItem, htmlEntry);
      ctaMarkup = rawHtml.replace(/(<button[^>]*>)(?:<span>)?[^<]+/, (_, start) => `${start}${esc(content.primaryActionLabel)}`);
      if (!/data-ff-trigger/.test(ctaMarkup)) {
        ctaMarkup = ctaMarkup.replace("<button", '<button data-ff-trigger="true"');
      }
    }
    emitCompAssets(btnItem);
    nodeMappings.push({ nodeId: "hero-primary-cta", assetId: btnItem.id, file: "dist/index.html" });
  }

  const secondarySlotsMarkup = secondaryComponents
    .map((comp) => {
      const htmlEntry = (comp.implementationEntries || []).find((e) => e.endsWith(".html"));
      const rawHtml = htmlEntry
        ? readItemEntry(comp, htmlEntry).replaceAll("data-ff-trigger", "data-ff-subtrigger")
        : `<div class="${esc((comp.signatureSelectors?.[0] || "ff-slot").replace(/^\./, ""))}">${esc(comp.summary)}</div>`;
      emitCompAssets(comp);
      nodeMappings.push({ nodeId: `slot-${comp.family}-${comp.id}`, assetId: comp.id, file: "dist/index.html" });
      return `<div class="ff-comp-slot" data-reference="${esc(comp.id)}">${rawHtml}</div>`;
    })
    .join("\n");

  const noticeText = [
    "Formforge Generated Build — Third-Party Notices",
    "",
    ...depsClosure.map((x) => `- ${x.id} (${x.provenance?.license || "MIT"}): ${x.provenance?.notice || ""}`),
  ].join("\n") + "\n";
  writeAtomic(path.join(distDir, "NOTICE.txt"), noticeText);
  writtenFiles.push("dist/NOTICE.txt");

  const bgSlug = bgItem?.semanticRole || "plain";
  const sectionsMarkup = ir.nodes
    .filter((n) => n.role === "section")
    .map((sec, idx) => {
      if (idx === 0) {
        return `<section class="ff-sec ff-hero" data-region="${esc(sec.region)}">
  <div class="ff-hero-copy">
    <p class="ff-eyebrow">${esc(brief.domain)} · ${esc(brief.experienceArchetype)}</p>
    <h1>${esc(content.headline)}</h1>
    <p class="ff-lead">${esc(content.summary)}</p>
    <div class="ff-cta-wrap" data-reference="${esc(btnItem?.id || "original-cta")}">${ctaMarkup}</div>
    <output id="ff-result" class="ff-result" hidden>Verified: ${esc(brief.primaryUserTask)}</output>
  </div>
  <figure class="ff-specimen-card" data-surface="true">
    <svg role="img" aria-label="${esc(brief.domain)} system diagram" viewBox="0 0 360 220" width="360" height="220">
      <rect x="20" y="24" width="320" height="172" rx="10" fill="none" stroke="currentColor" stroke-opacity="0.25"/>
      <circle cx="90" cy="110" r="28" fill="none" stroke="var(--ff-accent)" stroke-width="2.5"/>
      <circle cx="270" cy="110" r="28" fill="none" stroke="var(--ff-accent)" stroke-width="2.5"/>
      <path d="M118 110 H242" stroke="var(--ff-accent)" stroke-width="2.5" stroke-dasharray="6 4"/>
    </svg>
    <figcaption>${esc(brief.primaryUserTask)}</figcaption>
  </figure>
</section>`;
      }
      return `<section class="ff-sec ff-band" data-region="${esc(sec.region)}" data-surface="true">
  <h2>${esc(sec.region.replace(/-/g, " "))}</h2>
  <p>${esc(sec.contentRef || sec.accessibleName)}</p>
</section>`;
    })
    .join("\n");

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${esc(content.headline)}</title>
  <link rel="stylesheet" href="design-tokens.css">
  <link rel="stylesheet" href="system.css">
  ${componentCssLinks.join("\n  ")}
  <style>.ff-header,.ff-footer{max-width:var(--ff-max);margin-inline:auto;padding:1rem var(--ff-space);display:flex;justify-content:space-between;flex-wrap:wrap;gap:.75rem;font-family:var(--ff-mono);font-size:.85rem;border-bottom:1px solid var(--ff-border)}.ff-footer{border-top:1px solid var(--ff-border);border-bottom:none;color:var(--ff-muted)}.ff-hero{display:grid;grid-template-columns:7fr 5fr;gap:var(--ff-space);align-items:center;min-height:60svh}.ff-hero>*,.ff-band>*{min-width:0}.ff-eyebrow{font-family:var(--ff-mono);font-size:.8rem;color:var(--ff-muted);text-transform:uppercase;letter-spacing:.05em;margin:0 0 .75rem}.ff-lead{max-width:54ch;margin:0 0 1.5rem}.ff-specimen-card,.ff-band{background:var(--ff-surface);border:1px solid var(--ff-border);border-radius:var(--ff-card);padding:var(--ff-space);margin-block:1.25rem}.ff-specimen-card svg{width:100%;height:auto;display:block;color:var(--ff-text)}.ff-specimen-card figcaption{margin-top:.75rem;font-size:.9rem;color:var(--ff-muted)}.ff-cta-wrap button[data-ff-trigger]{border-radius:var(--ff-radius);min-height:44px;padding:.7rem 1.25rem;background:var(--ff-accent);color:var(--ff-accent-on);border:1px solid transparent;transition:transform var(--ff-duration) var(--ff-ease),opacity var(--ff-duration) var(--ff-ease)}.ff-cta-wrap button[data-ff-trigger]:hover{transform:translateY(-2px);opacity:.94}.ff-result{display:block;margin-top:1rem;padding:.75rem 1rem;border-radius:var(--ff-radius);background:var(--ff-raised);border:1px solid var(--ff-border);font-weight:600}.ff-result[hidden]{display:none}@media (max-width:760px){.ff-hero{grid-template-columns:1fr}}</style>
</head>
<body class="ff-bg-${esc(bgSlug)}">
  <header class="ff-header">
    <span>${esc(brief.id)}</span>
    <nav aria-label="Primary"><a href="#main-content">Skip to content</a></nav>
  </header>
  <main id="main-content">
    ${sectionsMarkup}
    ${secondarySlotsMarkup ? `<section class="ff-sec ff-band" data-region="interactive-controls" data-surface="true"><h2>Interactive Controls</h2>${secondarySlotsMarkup}</section>` : ""}
  </main>
  <footer class="ff-footer">
    <span>Formforge Vanilla Adapter</span>
    <span><a href="NOTICE.txt">Notices</a></span>
  </footer>
  ${componentScripts.join("\n  ")}
  <script>
    const trigger = document.querySelector("[data-ff-trigger]");
    const out = document.querySelector("#ff-result");
    if (trigger && out) {
      trigger.setAttribute("aria-controls", "ff-result");
      trigger.setAttribute("aria-expanded", "false");
      trigger.addEventListener("click", () => {
        const nextOpen = out.hidden;
        out.hidden = !nextOpen;
        trigger.setAttribute("aria-expanded", String(nextOpen));
      });
    }
  </script>
</body>
</html>
`;

  writeAtomic(path.join(distDir, "index.html"), html);
  writtenFiles.push("dist/index.html");

  return {
    serveDir: "dist",
    entryHtml: "dist/index.html",
    writtenFiles,
    nodeMappings,
  };
}

export function build() {
  return {
    built: true,
    mode: "static-vanilla",
    verificationMode: "native-build",
    nativeBuildExecuted: false,
    compilerBinary: null,
  };
}

export async function serve(projectRoot) {
  const distDir = path.resolve(projectRoot, "dist");
  const mime = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml", ".txt": "text/plain" };
  const server = http.createServer((req, res) => {
    const clean = (req.url || "/").split("?")[0];
    if (clean.includes("..") || clean.startsWith("/.formforge")) {
      res.writeHead(403).end("Forbidden");
      return;
    }
    let rel = clean === "/" ? "index.html" : clean.replace(/^\/+/, "");
    let full = path.resolve(distDir, rel);
    if (!full.startsWith(distDir) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
      res.writeHead(404).end("Not found");
      return;
    }
    res.writeHead(200, { "content-type": mime[path.extname(full)] || "application/octet-stream" });
    fs.createReadStream(full).pipe(res);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  activeServers.add(server);
  const { port } = server.address();
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    close: () => new Promise((resolve) => {
      activeServers.delete(server);
      server.close(resolve);
    }),
  };
}

export function inspectRoutes() {
  return ["/"];
}

export async function cleanup() {
  for (const s of [...activeServers]) {
    await new Promise((r) => s.close(r));
    activeServers.delete(s);
  }
}
