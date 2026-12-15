import http from "node:http";
import { URL } from "node:url";
import { queryGallery, readGalleryItem } from "./gallery/index.mjs";
import { evaluateTokenPlayground } from "./playgrounds/index.mjs";
import { inspectItemProvenance } from "./inspector/index.mjs";
import { loadStudioExperiments } from "./experiments/index.mjs";

function renderStudioHtml() {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Formforge Studio</title>
  <style>
    :root { --bg: #f6f4ef; --surface: #ffffff; --text: #18181b; --muted: #52525b; --border: #d4d4d8; --accent: #1d4ed8; --radius: 8px; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: var(--bg); color: var(--text); line-height: 1.5; }
    body.reduced-motion * { animation-duration: 0.001ms !important; transition-duration: 0.001ms !important; }
    header { padding: 1rem 1.5rem; background: var(--surface); border-bottom: 1px solid var(--border); display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 1rem; }
    main { max-width: 1200px; margin: 0 auto; padding: 1.5rem; display: grid; gap: 1.5rem; }
    .controls { display: flex; flex-wrap: wrap; gap: 0.75rem; align-items: center; }
    input, select, button { min-height: 40px; padding: 0.5rem 0.75rem; border-radius: var(--radius); border: 1px solid var(--border); background: var(--surface); color: var(--text); font: inherit; }
    button { background: var(--accent); color: #fff; border-color: var(--accent); cursor: pointer; font-weight: 600; }
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 1rem; }
    .card { background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); padding: 1rem; }
    .meta { font-size: 0.85rem; color: var(--muted); font-family: ui-monospace, monospace; }
  </style>
</head>
<body>
  <header>
    <div>
      <strong>Formforge Studio</strong>
      <span class="meta">Local Catalog, Tokens & Provenance Explorer</span>
    </div>
    <div class="controls">
      <button type="button" id="toggle-rm" aria-pressed="false">Reduced Motion: Off</button>
    </div>
  </header>
  <main id="main-content">
    <section aria-labelledby="catalog-heading">
      <h1 id="catalog-heading">Catalog Explorer</h1>
      <div class="controls">
        <label>Category
          <select id="cat-filter"><option value="">All</option></select>
        </label>
        <label>Search
          <input id="q-filter" type="search" placeholder="Filter by id or tag">
        </label>
        <span id="item-count" class="meta">Loading...</span>
      </div>
      <div id="gallery-grid" class="grid" style="margin-top:1rem;"></div>
    </section>
    <section aria-labelledby="playground-heading" class="card">
      <h2 id="playground-heading">Design DNA & Token Playground</h2>
      <div class="controls">
        <input id="brief-input" type="text" value="Architectural monograph for timber pavilions" style="min-width:280px" aria-label="Brief text">
        <button type="button" id="run-playground">Preview Tokens</button>
      </div>
      <pre id="playground-out" class="meta" style="overflow:auto;max-height:220px;margin-top:1rem;"></pre>
    </section>
  </main>
  <script type="module">
    const catSel = document.getElementById("cat-filter");
    const qInput = document.getElementById("q-filter");
    const grid = document.getElementById("gallery-grid");
    const countEl = document.getElementById("item-count");
    const rmBtn = document.getElementById("toggle-rm");

    rmBtn.addEventListener("click", () => {
      const active = document.body.classList.toggle("reduced-motion");
      rmBtn.setAttribute("aria-pressed", String(active));
      rmBtn.textContent = "Reduced Motion: " + (active ? "On" : "Off");
    });

    async function loadCatalog(initCats = false) {
      const params = new URLSearchParams();
      if (catSel.value) params.set("category", catSel.value);
      if (qInput.value.trim()) params.set("q", qInput.value.trim());
      const res = await fetch("/api/catalog?" + params.toString());
      const data = await res.json();
      if (initCats) {
        for (const c of data.categories) {
          const opt = document.createElement("option");
          opt.value = c;
          opt.textContent = c;
          catSel.appendChild(opt);
        }
      }
      countEl.textContent = data.total + " items";
      const cards = data.items.slice(0, 48).map((item) => {
        const card = document.createElement("article");
        card.className = "card";
        const h3 = document.createElement("h3");
        h3.textContent = String(item.id || "");
        const meta = document.createElement("p");
        meta.className = "meta";
        meta.textContent = (item.category || "") + " / " + (item.family || "") + " · " + (item.motionClass || "") + " · " + (item.license || "");
        const summary = document.createElement("p");
        summary.textContent = String(item.summary || "");
        card.append(h3, meta, summary);
        return card;
      });
      grid.replaceChildren(...cards);
    }

    async function runPlayground() {
      const brief = encodeURIComponent(document.getElementById("brief-input").value);
      const res = await fetch("/api/playground?brief=" + brief);
      const data = await res.json();
      document.getElementById("playground-out").textContent = JSON.stringify({
        domain: data.domain,
        archetype: data.archetype,
        selectedIds: data.selectedIds,
        contrastPass: data.contrastChecks?.aaPass,
      }, null, 2);
    }

    catSel.addEventListener("change", () => loadCatalog(false));
    qInput.addEventListener("input", () => loadCatalog(false));
    document.getElementById("run-playground").addEventListener("click", runPlayground);
    await loadCatalog(true);
    await runPlayground();
  </script>
</body>
</html>`;
}

export async function startStudioServer({ port = 0 } = {}) {
  const server = http.createServer((req, res) => {
    const u = new URL(req.url || "/", "http://127.0.0.1");
    if (u.pathname.includes("..") || u.pathname.includes(".formforge")) {
      res.writeHead(403).end("Forbidden");
      return;
    }

    const sendJson = (code, obj) => {
      res.writeHead(code, { "content-type": "application/json; charset=utf-8" });
      res.end(JSON.stringify(obj));
    };

    try {
      if (u.pathname === "/") {
        res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
        res.end(renderStudioHtml());
        return;
      }
      if (u.pathname === "/api/health") {
        sendJson(200, { ok: true, mode: "local-read-only-studio" });
        return;
      }
      if (u.pathname === "/api/catalog") {
        sendJson(200, queryGallery({
          category: u.searchParams.get("category") || "",
          family: u.searchParams.get("family") || "",
          q: u.searchParams.get("q") || "",
        }));
        return;
      }
      if (u.pathname === "/api/item") {
        const id = u.searchParams.get("id");
        if (!id) return sendJson(400, { error: "Missing id query parameter" });
        return sendJson(200, readGalleryItem(id));
      }
      if (u.pathname === "/api/provenance") {
        const id = u.searchParams.get("id");
        if (!id) return sendJson(400, { error: "Missing id query parameter" });
        return sendJson(200, inspectItemProvenance(id));
      }
      if (u.pathname === "/api/playground") {
        return sendJson(200, evaluateTokenPlayground({
          rawBrief: u.searchParams.get("brief") || "Studio preview brief",
          motionProfile: u.searchParams.get("motion") || "product",
        }));
      }
      if (u.pathname === "/api/experiments") {
        return sendJson(200, loadStudioExperiments());
      }
      res.writeHead(404).end("Not Found");
    } catch (err) {
      const msg = String(err?.message || "");
      if (err?.code === "ENOENT" || /not found|unknown catalog item/i.test(msg)) {
        sendJson(404, { error: msg });
      } else if (err?.code === "BAD_ARGS" || err?.exitCode === 2) {
        sendJson(400, { error: msg });
      } else {
        sendJson(500, { error: "Internal Server Error" });
      }
    }
  });

  await new Promise((resolve) => server.listen(port, "127.0.0.1", resolve));
  const addr = server.address();
  return {
    baseUrl: `http://127.0.0.1:${addr.port}`,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith("server.mjs")) {
  const srv = await startStudioServer({ port: Number(process.env.PORT || 4175) });
  console.log(`Formforge Studio listening at ${srv.baseUrl}`);
}
