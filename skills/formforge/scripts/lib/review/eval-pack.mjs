import fs from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { spawnSync } from "node:child_process";
import { SKILL_ROOT, safeSlug } from "../core/paths.mjs";
import { badArgs, validationFailure } from "../core/errors.mjs";
import { getRubric, getThresholds } from "../core/config.mjs";
import { sha256 } from "../core/hash.mjs";
import { ensureDir, readJson, writeAtomic, writeJsonAtomic } from "../core/io.mjs";
import { normalizeBrief } from "../planning/brief.mjs";
import { buildContentPlan } from "../planning/content.mjs";
import { withBrowserSession } from "../browser/session.mjs";
import { captureScreenshot } from "../browser/screenshot.mjs";
import { signReviewReport, verifyReviewSignature } from "./validate.mjs";

const CLI_PATH = path.join(SKILL_ROOT, "scripts/formforge.mjs");

const esc = (s) =>
  String(s || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

function runCli(args) {
  const res = spawnSync(process.execPath, [CLI_PATH, ...args], { encoding: "utf8" });
  if (res.status !== 0) {
    throw Error(`formforge ${args[0]} failed (exit ${res.status}): ${res.stderr || res.stdout}`);
  }
  return res;
}

function loadBriefEntries(briefsPath) {
  const abs = path.resolve(briefsPath);
  if (!fs.existsSync(abs)) {
    throw badArgs(`Briefs path does not exist: ${briefsPath}`);
  }
  const st = fs.statSync(abs);
  const entries = [];

  if (st.isDirectory()) {
    for (const name of fs.readdirSync(abs).sort()) {
      if (!name.endsWith(".md") && !name.endsWith(".json")) continue;
      if (name === "cohort-manifest.json" || name.endsWith("-assertions.json")) continue;
      const full = path.join(abs, name);
      if (!fs.statSync(full).isFile()) continue;
      entries.push(parseBriefFile(full));
    }
  } else if (abs.endsWith(".json")) {
    const parsed = readJson(abs);
    if (Array.isArray(parsed.briefs)) {
      const baseDir = path.dirname(abs);
      for (const item of parsed.briefs) {
        const candidate = path.isAbsolute(item.path)
          ? item.path
          : fs.existsSync(path.resolve(baseDir, item.path))
            ? path.resolve(baseDir, item.path)
            : path.resolve(process.cwd(), item.path);
        entries.push(parseBriefFile(candidate, item));
      }
    } else {
      entries.push(parseBriefFile(abs));
    }
  } else {
    entries.push(parseBriefFile(abs));
  }

  if (entries.length === 0) {
    throw badArgs(`No brief files (.md or .json) found at ${briefsPath}`);
  }
  return entries;
}

function parseBriefFile(filePath, meta = {}) {
  const rawText = fs.readFileSync(filePath, "utf8");
  const digest = sha256(rawText);
  let inputObj;
  if (filePath.endsWith(".json")) {
    inputObj = JSON.parse(rawText);
  } else {
    inputObj = {
      id: meta.id ? safeSlug(meta.id) : safeSlug(path.basename(filePath, path.extname(filePath))),
      rawBrief: rawText,
      motionProfile: meta.motion_profile,
    };
  }
  const split = meta.split || inputObj.split || (filePath.includes(`${path.sep}disclosed${path.sep}`) ? "disclosed" : "unseen");
  const holdoutStatus = meta.holdout_status || inputObj.holdoutStatus || (split === "disclosed" ? "DISCLOSED_EVALUATION" : "UNSEEN_EXTERNAL");
  return {
    id: inputObj.id || safeSlug(path.basename(filePath, path.extname(filePath))),
    sourcePath: filePath,
    briefSha256: digest,
    split,
    holdoutStatus,
    inputObj,
  };
}

function renderMinimalBaselineHtml(briefEntry, outDir) {
  const normalized = normalizeBrief(briefEntry.inputObj, { runId: `base-${briefEntry.id}` });
  const content = buildContentPlan(normalized);
  ensureDir(outDir);
  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${esc(content.headline)}</title>
  <style>
    body{font-family:system-ui,-apple-system,sans-serif;margin:0;color:#1b1d21;background:#f8f8f6;line-height:1.55}
    header,main,footer{max-width:64rem;margin:0 auto;padding:1.25rem}
    header,footer{border-bottom:1px solid #d9dce2;font-size:.875rem;color:#555b66}
    footer{border-top:1px solid #d9dce2;border-bottom:none}
    .hero{padding:2.5rem 0}
    button{padding:.75rem 1.25rem;border-radius:6px;border:1px solid #1d4ed8;background:#1d4ed8;color:#fff;font:inherit;cursor:pointer}
    section.panel{background:#fff;border:1px solid #d9dce2;border-radius:8px;padding:1.25rem;margin-top:1rem}
  </style>
</head>
<body>
  <header><span>${esc(normalized.domain)}</span></header>
  <main>
    <section class="hero">
      <h1>${esc(content.headline)}</h1>
      <p>${esc(content.summary)}</p>
      <button type="button" onclick="document.getElementById('out').hidden=false">${esc(content.primaryActionLabel)}</button>
      <p id="out" hidden>Completed: ${esc(normalized.primaryUserTask)}</p>
    </section>
    <section class="panel">
      <h2>Primary Workflow</h2>
      <p>${esc(normalized.primaryUserTask)}</p>
    </section>
  </main>
  <footer><span>Baseline Reference</span></footer>
</body>
</html>
`;
  writeAtomic(path.join(outDir, "index.html"), html);
  return { serveDir: outDir, baselineSource: "minimal-semantic-baseline" };
}

function resolveExternalBaseline(baselineDir, briefId) {
  if (!baselineDir) return null;
  const absBase = path.resolve(baselineDir);
  const candidates = [
    path.join(absBase, briefId, "dist"),
    path.join(absBase, briefId),
    path.join(absBase, briefId.toUpperCase(), "dist"),
    path.join(absBase, briefId.toUpperCase()),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, "index.html"))) {
      return { serveDir: dir, baselineSource: "external-baseline-dir" };
    }
  }
  return null;
}

async function captureSiteScreenshots(serveDir, outShotsDir, viewports) {
  ensureDir(outShotsDir);
  const captured = [];
  await withBrowserSession(serveDir, async ({ browser, baseUrl }) => {
    for (const vp of viewports) {
      const ctx = await browser.newContext({ viewport: { width: vp, height: 900 } });
      const page = await ctx.newPage();
      try {
        await page.goto(baseUrl, { waitUntil: "networkidle" });
        const shotPath = path.join(outShotsDir, `${vp}.png`);
        const info = await captureScreenshot(page, shotPath, true);
        captured.push({ viewport: vp, file: `${vp}.png`, sha256: info.sha256, bytes: info.bytes });
      } finally {
        await ctx.close().catch(() => {});
      }
    }
  });
  return captured;
}

function buildBlindViewerHtml(packet) {
  const jsonSafe = JSON.stringify(packet).replaceAll("</script>", "<\\/script>");
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Blind Visual Evaluation Packet — ${esc(packet.packetId)}</title>
  <style>
    body{font-family:system-ui,-apple-system,sans-serif;margin:0;background:#f4f5f7;color:#111827;line-height:1.5}
    header{background:#fff;border-bottom:1px solid #d1d5db;padding:1.25rem 2rem}
    main{max-width:1360px;margin:0 auto;padding:1.5rem 2rem;display:grid;gap:1.5rem}
    .card{background:#fff;border:1px solid #d1d5db;border-radius:10px;padding:1.25rem}
    .grid{display:grid;grid-template-columns:1fr 1fr;gap:1rem;margin-top:1rem}
    .col{border:1px solid #e5e7eb;border-radius:8px;padding:.75rem;background:#fafafa}
    .col img{max-width:100%;height:auto;border:1px solid #d1d5db;border-radius:6px;display:block;margin-bottom:.5rem}
    .controls{display:flex;flex-wrap:wrap;gap:1rem;align-items:center;margin-top:1rem;padding-top:1rem;border-top:1px solid #e5e7eb}
    label{font-weight:600;font-size:.9rem}
    input[type="text"],textarea,select{padding:.5rem .65rem;border:1px solid #9ca3af;border-radius:6px;font:inherit}
    textarea{width:100%;min-height:60px}
    button{padding:.7rem 1.25rem;border:0;border-radius:8px;background:#111827;color:#fff;font:600 .95rem/1 inherit;cursor:pointer}
    @media (max-width:900px){.grid{grid-template-columns:1fr}}
  </style>
</head>
<body>
  <header>
    <h1>Blind Visual Evaluation Packet</h1>
    <p>Packet ID: <code>${esc(packet.packetId)}</code> · Seal: <code>${esc(packet.packetSeal.slice(0, 16))}…</code> · Pairs: ${packet.pairs.length}</p>
    <p>Compare Candidate A vs. Candidate B without prior assumptions. Download your scores JSON and sign it with your Ed25519 key before submitting.</p>
  </header>
  <main>
    <section class="card">
      <div class="controls">
        <label>Reviewer ID <input id="reviewerId" type="text" placeholder="ext-reviewer-01"></label>
        <label>Context <input id="reviewerContext" type="text" value="independent-external-human"></label>
        <button id="downloadBtn" type="button">Download Scores JSON</button>
      </div>
    </section>
    <div id="pairs"></div>
  </main>
  <script>
    const PACKET = ${jsonSafe};
    const root = document.getElementById("pairs");
    const state = new Map();
    for (const pair of PACKET.pairs) {
      state.set(pair.pairId, { pairId: pair.pairId, winner: "A", confidence: 0.8, rationale: "" });
      const el = document.createElement("section");
      el.className = "card";
      el.innerHTML = \`
        <h2>Pair \${pair.pairId}</h2>
        <p>\${pair.briefSummary}</p>
        <div class="grid">
          <div class="col"><h3>Candidate A</h3>\${pair.screenshotsA.map(s => \`<p>\${s.viewport}px</p><img src="\${s.path}" alt="Candidate A \${s.viewport}px">\`).join("")}</div>
          <div class="col"><h3>Candidate B</h3>\${pair.screenshotsB.map(s => \`<p>\${s.viewport}px</p><img src="\${s.path}" alt="Candidate B \${s.viewport}px">\`).join("")}</div>
        </div>
        <div class="controls">
          <label>Winner
            <select data-pair="\${pair.pairId}" data-field="winner">
              <option value="A">Candidate A</option>
              <option value="B">Candidate B</option>
              <option value="TIE">Tie</option>
            </select>
          </label>
          <label>Confidence (0-1) <input type="text" value="0.8" data-pair="\${pair.pairId}" data-field="confidence"></label>
        </div>
        <div style="margin-top:.75rem">
          <label>Rationale <textarea data-pair="\${pair.pairId}" data-field="rationale" placeholder="Cite concrete visual hierarchy, typography, spacing, and polish observations"></textarea></label>
        </div>
      \`;
      root.appendChild(el);
    }
    root.addEventListener("input", (e) => {
      const p = e.target.dataset.pair;
      const f = e.target.dataset.field;
      if (!p || !f) return;
      const cur = state.get(p);
      cur[f] = f === "confidence" ? Number(e.target.value) || 0.5 : e.target.value;
    });
    document.getElementById("downloadBtn").addEventListener("click", () => {
      const out = {
        schemaVersion: "5.0.0",
        packetId: PACKET.packetId,
        packetSeal: PACKET.packetSeal,
        reviewerId: document.getElementById("reviewerId").value.trim() || "ext-reviewer-01",
        reviewerContext: document.getElementById("reviewerContext").value.trim() || "independent-external-human",
        independenceLevel: "INDEPENDENT_EXTERNAL",
        judgments: [...state.values()],
        signature: null,
      };
      const blob = new Blob([JSON.stringify(out, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = PACKET.packetId + "-scores.json";
      a.click();
    });
  </script>
</body>
</html>
`;
}

export async function exportEvalPack({
  briefsPath,
  baselineDir = null,
  outDir,
  seed = null,
  stack = "vanilla",
  viewports = [390, 1440],
  strictUnseen = false,
  disclosedManifestPath = null,
} = {}) {
  if (!briefsPath || !outDir) {
    throw badArgs("eval-pack export requires --briefs PATH and --out PATH");
  }
  const absOut = path.resolve(outDir);
  const packetDir = path.join(absOut, "packet");
  const workDir = path.join(absOut, ".work");
  ensureDir(packetDir);
  ensureDir(workDir);

  const disclosedHashes = new Set();
  if (disclosedManifestPath && fs.existsSync(path.resolve(disclosedManifestPath))) {
    const dm = readJson(path.resolve(disclosedManifestPath));
    for (const b of dm.briefs || []) {
      if (b.sha256) disclosedHashes.add(b.sha256);
    }
  }

  const briefs = loadBriefEntries(briefsPath);
  if (strictUnseen) {
    for (const b of briefs) {
      if (b.split === "disclosed" || b.holdoutStatus === "DISCLOSED_EVALUATION" || disclosedHashes.has(b.briefSha256)) {
        throw validationFailure(`Strict unseen mode rejected disclosed brief '${b.id}' (${b.briefSha256})`, { briefId: b.id });
      }
    }
  }

  const effectiveSeed = seed || randomBytes(16).toString("hex");
  const packetId = `eval-${sha256({ effectiveSeed, ids: briefs.map((b) => b.briefSha256) }).slice(0, 10)}`;
  const publicPairs = [];
  const keyPairs = {};

  for (let i = 0; i < briefs.length; i++) {
    const b = briefs[i];
    const safeId = safeSlug(b.id, `brief-${i + 1}`);
    const ffProj = path.join(workDir, safeId, "formforge");
    fs.rmSync(ffProj, { recursive: true, force: true });
    ensureDir(ffProj);

    const briefJsonPath = path.join(workDir, safeId, "brief.json");
    writeJsonAtomic(briefJsonPath, { ...b.inputObj, id: safeId, stack });
    const runId = `eval-${safeId}`;
    runCli(["init", "--project", ffProj, "--brief", briefJsonPath, "--run", runId, "--json"]);
    runCli(["plan", "--project", ffProj, "--run", runId, "--json"]);
    runCli(["select", "--project", ffProj, "--run", runId, "--json"]);
    runCli(["compile", "--project", ffProj, "--run", runId, "--json"]);

    const manifest = readJson(path.join(ffProj, `.formforge/runs/${runId}/build/manifest.json`));
    const briefDoc = readJson(path.join(ffProj, `.formforge/runs/${runId}/plan/brief.json`));
    const ffServeDir = path.join(ffProj, manifest.serveDir || "dist");

    const baseInfo =
      resolveExternalBaseline(baselineDir, b.id) ||
      renderMinimalBaselineHtml(b, path.join(workDir, safeId, "baseline"));

    const pairHash = sha256(`${effectiveSeed}:${b.id}:${b.briefSha256}`);
    const pairId = `pair-${String(i + 1).padStart(2, "0")}-${pairHash.slice(0, 6)}`;
    const formforgeIsA = parseInt(pairHash.slice(0, 2), 16) < 128;
    const slotA = formforgeIsA ? "formforge" : "baseline";
    const slotB = formforgeIsA ? "baseline" : "formforge";

    const ffShotsDir = path.join(packetDir, "pairs", pairId, formforgeIsA ? "A" : "B");
    const baseShotsDir = path.join(packetDir, "pairs", pairId, formforgeIsA ? "B" : "A");

    const ffShots = await captureSiteScreenshots(ffServeDir, ffShotsDir, viewports);
    const baseShots = await captureSiteScreenshots(baseInfo.serveDir, baseShotsDir, viewports);

    const screenshotsA = (formforgeIsA ? ffShots : baseShots).map((s) => ({
      viewport: s.viewport,
      path: `pairs/${pairId}/A/${s.file}`,
      sha256: s.sha256,
    }));
    const screenshotsB = (formforgeIsA ? baseShots : ffShots).map((s) => ({
      viewport: s.viewport,
      path: `pairs/${pairId}/B/${s.file}`,
      sha256: s.sha256,
    }));

    publicPairs.push({
      pairId,
      domain: briefDoc.domain,
      experienceArchetype: briefDoc.experienceArchetype,
      briefSummary: briefDoc.rawBrief.replace(/\s+/g, " ").trim().slice(0, 400),
      screenshotsA,
      screenshotsB,
    });

    keyPairs[pairId] = {
      briefId: b.id,
      briefSha256: b.briefSha256,
      split: b.split,
      holdoutStatus: b.holdoutStatus,
      A: slotA,
      B: slotB,
      baselineSource: baseInfo.baselineSource,
      formforgeStack: stack,
      formforgeBuildDigest: manifest.buildDigest,
    };
  }

  const packetBody = {
    schemaVersion: "5.0.0",
    packetId,
    viewports,
    rubric: getRubric().dimensions,
    pairs: publicPairs,
    createdAt: new Date().toISOString(),
  };
  const packetSeal = sha256({
    packetId: packetBody.packetId,
    viewports: packetBody.viewports,
    pairs: packetBody.pairs,
  });
  const evalPacket = { ...packetBody, packetSeal };

  writeJsonAtomic(path.join(packetDir, "eval-packet.json"), evalPacket);
  writeAtomic(path.join(packetDir, "index.html"), buildBlindViewerHtml(evalPacket));
  writeJsonAtomic(path.join(packetDir, "scores-template.json"), {
    schemaVersion: "5.0.0",
    packetId,
    packetSeal,
    reviewerId: "replace-with-external-reviewer-id",
    reviewerContext: "independent-external-human",
    independenceLevel: "INDEPENDENT_EXTERNAL",
    judgments: publicPairs.map((p) => ({
      pairId: p.pairId,
      winner: "A",
      confidence: 0.85,
      rationale: "Replace with concrete comparison rationale citing A vs B.",
    })),
    signature: null,
  });

  const unblindingKey = {
    schemaVersion: "5.0.0",
    packetId,
    packetSeal,
    seedDigest: sha256(effectiveSeed),
    pairs: keyPairs,
    createdAt: new Date().toISOString(),
  };
  writeJsonAtomic(path.join(absOut, "unblinding-key.json"), unblindingKey);

  return {
    ok: true,
    packetId,
    packetSeal,
    pairCount: publicPairs.length,
    packetDir,
    packetJsonPath: path.join(packetDir, "eval-packet.json"),
    viewerHtmlPath: path.join(packetDir, "index.html"),
    scoresTemplatePath: path.join(packetDir, "scores-template.json"),
    unblindingKeyPath: path.join(absOut, "unblinding-key.json"),
  };
}

export function signEvalScores({ scoresPath, privateKeyPath, outPath = null } = {}) {
  if (!scoresPath || !privateKeyPath) {
    throw badArgs("eval-pack sign requires --scores PATH and --private-key PATH");
  }
  const scores = readJson(path.resolve(scoresPath));
  const privPem = fs.readFileSync(path.resolve(privateKeyPath), "utf8");
  const signed = signReviewReport(scores, privPem);
  const dest = path.resolve(outPath || scoresPath);
  writeJsonAtomic(dest, signed);
  return { ok: true, outPath: dest, packetId: signed.packetId, reviewerId: signed.reviewerId };
}

function wilson95Interval(wins, n) {
  if (n <= 0) return [0, 0];
  const z = 1.959963984540054;
  const p = wins / n;
  const denom = 1 + (z * z) / n;
  const center = (p + (z * z) / (2 * n)) / denom;
  const margin = (z * Math.sqrt((p * (1 - p) + (z * z) / (4 * n)) / n)) / denom;
  return [Number(Math.max(0, center - margin).toFixed(4)), Number(Math.min(1, center + margin).toFixed(4))];
}

export function importEvalScores({
  keyPath,
  scoresPaths,
  publicKeyPath,
  summaryPath = null,
  outPath = null,
} = {}) {
  if (!keyPath || !scoresPaths || !publicKeyPath) {
    throw badArgs("eval-pack import requires --key PATH, --scores PATH[,PATH...], and --public-key PATH");
  }
  const keyDoc = readJson(path.resolve(keyPath));
  const pubPem = fs.readFileSync(path.resolve(publicKeyPath), "utf8");
  const pathsList = Array.isArray(scoresPaths)
    ? scoresPaths
    : String(scoresPaths).split(",").map((s) => s.trim()).filter(Boolean);

  if (pathsList.length === 0) {
    throw badArgs("At least one --scores file is required");
  }

  const thresholds = getThresholds();
  const reviewers = [];
  const unblindedJudgments = [];
  const unseenBriefIds = new Set();
  const baselineSources = new Set();

  for (const sp of pathsList) {
    const scoreDoc = readJson(path.resolve(sp));
    if (!verifyReviewSignature(scoreDoc, pubPem)) {
      throw validationFailure(`Ed25519 signature verification failed for ${sp}`);
    }
    if (scoreDoc.independenceLevel !== "INDEPENDENT_EXTERNAL") {
      throw validationFailure(`Rejected non-independent review (${scoreDoc.independenceLevel}) in ${sp}`);
    }
    if (scoreDoc.packetId !== keyDoc.packetId || scoreDoc.packetSeal !== keyDoc.packetSeal) {
      throw validationFailure(`Packet ID or seal mismatch in ${sp}`);
    }
    if (!Array.isArray(scoreDoc.judgments) || scoreDoc.judgments.length === 0) {
      throw validationFailure(`Empty judgments array in ${sp}`);
    }

    reviewers.push(scoreDoc.reviewerId || sp);
    for (const j of scoreDoc.judgments) {
      const mapping = keyDoc.pairs?.[j.pairId];
      if (!mapping) {
        throw validationFailure(`Unknown pairId '${j.pairId}' in ${sp}`);
      }
      if (!["A", "B", "TIE"].includes(j.winner)) {
        throw validationFailure(`Invalid winner '${j.winner}' for pair '${j.pairId}'`);
      }
      if (!j.rationale || String(j.rationale).trim().length < 5) {
        throw validationFailure(`Missing or too-short rationale for pair '${j.pairId}'`);
      }
      const resolvedWinner = j.winner === "TIE" ? "tie" : mapping[j.winner];
      if (mapping.holdoutStatus === "UNSEEN_EXTERNAL") {
        unseenBriefIds.add(mapping.briefId);
      }
      baselineSources.add(mapping.baselineSource);
      unblindedJudgments.push({
        reviewerId: scoreDoc.reviewerId,
        pairId: j.pairId,
        briefId: mapping.briefId,
        briefSha256: mapping.briefSha256,
        holdoutStatus: mapping.holdoutStatus,
        baselineSource: mapping.baselineSource,
        rawChoice: j.winner,
        winner: resolvedWinner,
        confidence: j.confidence ?? null,
        rationale: j.rationale,
      });
    }
  }

  const wins = unblindedJudgments.filter((j) => j.winner === "formforge").length;
  const losses = unblindedJudgments.filter((j) => j.winner === "baseline").length;
  const ties = unblindedJudgments.filter((j) => j.winner === "tie").length;
  const decisiveN = wins + losses;
  const winRate = decisiveN > 0 ? Number((wins / decisiveN).toFixed(4)) : 0;
  const wilson95CI = wilson95Interval(wins, decisiveN);

  // Pairwise inter-rater agreement across pairs scored by >= 2 reviewers
  const byPair = new Map();
  for (const j of unblindedJudgments) {
    if (!byPair.has(j.pairId)) byPair.set(j.pairId, []);
    byPair.get(j.pairId).push(j.winner);
  }
  let sharedPairs = 0;
  let agreedPairs = 0;
  for (const winners of byPair.values()) {
    if (winners.length >= 2) {
      sharedPairs += 1;
      if (new Set(winners).size === 1) agreedPairs += 1;
    }
  }
  const interRaterAgreement = sharedPairs > 0 ? Number((agreedPairs / sharedPairs).toFixed(4)) : null;

  const uniqueReviewers = new Set(reviewers).size;
  const targetRate = thresholds.benchmarkTargetBlindPreference ?? 0.7;
  const meetsAcceptanceProtocol =
    unseenBriefIds.size >= 12 &&
    uniqueReviewers >= 2 &&
    unblindedJudgments.length >= 24 &&
    winRate >= targetRate;

  const result = {
    schemaVersion: "5.0.0",
    packetId: keyDoc.packetId,
    packetSeal: keyDoc.packetSeal,
    verifiedEd25519: true,
    reviewerCount: uniqueReviewers,
    unseenBriefCount: unseenBriefIds.size,
    totalJudgments: unblindedJudgments.length,
    wins,
    losses,
    ties,
    decisiveN,
    winRate,
    targetRate,
    wilson95CI,
    interRaterAgreement,
    baselineSources: [...baselineSources],
    meetsAcceptanceProtocol,
    judgments: unblindedJudgments,
    importedAt: new Date().toISOString(),
  };

  if (outPath) {
    writeJsonAtomic(path.resolve(outPath), result);
  }

  if (summaryPath) {
    const absSum = path.resolve(summaryPath);
    const summary = readJson(absSum);
    summary.comparators = summary.comparators || {};
    summary.comparators.blindHumanEvaluation = {
      packetId: result.packetId,
      packetSeal: result.packetSeal,
      verifiedEd25519: true,
      reviewerCount: result.reviewerCount,
      unseenBriefCount: result.unseenBriefCount,
      totalJudgments: result.totalJudgments,
      wins: result.wins,
      losses: result.losses,
      ties: result.ties,
      winRate: result.winRate,
      wilson95CI: result.wilson95CI,
      interRaterAgreement: result.interRaterAgreement,
      baselineSources: result.baselineSources,
      meetsAcceptanceProtocol: result.meetsAcceptanceProtocol,
      importedAt: result.importedAt,
    };
    if (summary.comparators.tasteSkillPinned) {
      summary.comparators.tasteSkillPinned.blindHumanPreferenceRate = result.winRate;
    }
    if (result.meetsAcceptanceProtocol && summary.counts) {
      summary.counts.acceptedExternal = result.unseenBriefCount;
    }
    writeJsonAtomic(absSum, summary);
  }

  return { ok: true, ...result };
}
