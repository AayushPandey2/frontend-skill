import fs from "node:fs";
import path from "node:path";
import { CATALOG_ROOT, SKILL_ROOT } from "../core/paths.mjs";
import { writeAtomic } from "../core/io.mjs";
import { loadAllCatalogItems } from "./load.mjs";

const esc = (s) => String(s || "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

function defaultGalleryOutFile() {
  const studioGalleryDir = path.resolve(SKILL_ROOT, "../../studio/src/gallery");
  if (fs.existsSync(studioGalleryDir)) {
    return path.join(studioGalleryDir, "gallery.html");
  }
  return path.join(process.cwd(), "gallery.html");
}

export function generateCatalogPreviewHtml(outFile = defaultGalleryOutFile()) {
  const items = loadAllCatalogItems({ includeAllStatuses: true });
  const outDir = path.dirname(path.resolve(outFile));
  const cards = items.map((x) => {
    const demoLink = x.demo
      ? path.relative(outDir, path.join(CATALOG_ROOT, x._dir, x.demo)).split(path.sep).join("/")
      : null;
    return `<article class="ff-gal-card" data-category="${esc(x.category)}" data-status="${esc(x.validationStatus)}">
  <header><strong>${esc(x.id)}</strong> <span>${esc(x.category)} / ${esc(x.family)}</span></header>
  <p>${esc(x.summary)}</p>
  <footer><span>${esc(x.motionClass)} · ${esc(x.provenance?.license || "unknown")} · ${esc(x.validationStatus)}</span>${demoLink ? ` <a href="${esc(demoLink)}">Demo</a>` : ""}</footer>
</article>`;
  }).join("\n");

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Formforge Catalog Gallery</title>
<style>
  :root{--bg:#f8f8f6;--surface:#fff;--ink:#16181d;--muted:#586069;--border:#d8dde6;--accent:#1747d6}
  *{box-sizing:border-box}
  body{margin:0;padding:2rem;background:var(--bg);color:var(--ink);font:400 15px/1.5 system-ui,-apple-system,sans-serif}
  header.top{max-width:1280px;margin:0 auto 1.5rem;display:flex;flex-wrap:wrap;justify-content:space-between;gap:1rem;align-items:center}
  .grid{max-width:1280px;margin:0 auto;display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:1rem}
  .ff-gal-card{background:var(--surface);border:1px solid var(--border);border-radius:10px;padding:1rem;display:flex;flex-direction:column;justify-content:space-between;gap:.6rem}
  .ff-gal-card header{display:flex;justify-content:space-between;gap:.5rem;font-size:.85rem}
  .ff-gal-card footer{display:flex;justify-content:space-between;font-size:.8rem;color:var(--muted)}
  .ff-gal-card a{color:var(--accent);font-weight:600}
</style>
</head>
<body>
<header class="top">
  <h1>Formforge Catalog (${items.length} assets)</h1>
</header>
<main class="grid">
${cards}
</main>
</body>
</html>
`;
  writeAtomic(outFile, html);
  return { outFile, itemCount: items.length };
}
