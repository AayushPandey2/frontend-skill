import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const TEST_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(TEST_DIR, "../..");
const FF_BIN = path.join(REPO_ROOT, "skills/formforge/scripts/ff.mjs");

function runFfAsync(args, cwd) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [FF_BIN, ...args], { cwd, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (d) => { stdout += d; });
    child.stderr.on("data", (d) => { stderr += d; });
    child.on("error", reject);
    child.on("close", (status) => resolve({ status, stdout, stderr }));
  });
}

function sha256File(p) {
  return createHash("sha256").update(fs.readFileSync(p)).digest("hex");
}

describe("Alpha.6 full end-to-end HTML/CSS visual refinement workflow (DIRECT_TOKEN & DIRECT_CSS)", () => {
  it("completes inspect -> experiment + contact-sheet -> export-patch (read-only) -> handoff apply-patch -> fresh reload verification & commit", async (t) => {
    const projDir = fs.mkdtempSync(path.join(os.tmpdir(), "ff-a6-html-wf-"));
    const srcDir = path.join(projDir, "src");
    fs.mkdirSync(srcDir, { recursive: true });

    const tokensCss = path.join(srcDir, "tokens.css");
    const heroCss = path.join(srcDir, "hero.css");
    const indexHtml = path.join(projDir, "index.html");

    fs.writeFileSync(tokensCss, ":root {\n  --hero-title-size: 2rem;\n}\n");
    fs.writeFileSync(heroCss, "#hero {\n  display: grid;\n  gap: 1rem;\n  padding: 24px;\n}\n#hero h1 {\n  font-size: var(--hero-title-size);\n  margin: 0;\n  color: #111827;\n}\n");
    fs.writeFileSync(
      indexHtml,
      `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>HTML Studio</title><link rel="stylesheet" href="/src/tokens.css"><link rel="stylesheet" href="/src/hero.css"></head><body style="background:#ffffff;color:#111827;"><main><section id="hero"><h1>Editorial Headline</h1><p>Grounded design copy.</p><button id="action" type="button" style="min-height:44px;background:#1d4ed8;color:#fff;border:0;padding:8px 16px;">Open</button><div id="panel" hidden>Panel Open</div></section></main><script>document.getElementById("action").onclick=()=>{document.getElementById("panel").hidden=false;};</script></body></html>`,
    );

    const server = http.createServer((req, res) => {
      const p = new URL(req.url, "http://127.0.0.1").pathname;
      const diskPath = p === "/" ? indexHtml : path.join(projDir, p.replace(/^\/+/, ""));
      if (!fs.existsSync(diskPath)) {
        res.writeHead(404);
        res.end("Not found");
        return;
      }
      const ext = path.extname(diskPath);
      res.writeHead(200, { "content-type": ext === ".css" ? "text/css; charset=utf-8" : "text/html; charset=utf-8" });
      res.end(fs.readFileSync(diskPath));
    });
    await new Promise((r) => server.listen(0, "127.0.0.1", r));
    const url = `http://127.0.0.1:${server.address().port}`;

    t.after(async () => {
      await new Promise((r) => server.close(r));
      fs.rmSync(projDir, { recursive: true, force: true });
    });

    // 1. Live visual inspect
    const inspectRes = await runFfAsync(["verify", "--url", url, "--inspect", "--target", "#hero", "--project", projDir], REPO_ROOT);
    assert.equal(inspectRes.status, 0, inspectRes.stdout);

    const tokHash0 = sha256File(tokensCss);
    const heroHash0 = sha256File(heroCss);

    // 2. Experiment A (DIRECT_CSS on #hero gap) & --export-patch (must remain read-only on source files)
    const expCssPath = path.join(projDir, "exp-css.json");
    fs.writeFileSync(
      expCssPath,
      JSON.stringify({
        schemaVersion: "1.0.0",
        experimentId: "hero-spacing",
        route: "/",
        target: { selector: "#hero" },
        objective: "Open vertical breathing room inside hero section",
        viewports: [1440, 768, 320],
        maxVariants: 2,
        variants: [
          {
            id: "var-spacious",
            description: "Expand hero gap to 2.5rem",
            changes: [{ kind: "css", selector: "#hero", property: "gap", value: "2.5rem" }],
          },
        ],
      }),
    );

    const expRes = await runFfAsync(
      ["verify", "--url", url, "--experiment", expCssPath, "--export-patch", "var-spacious", "--project", projDir],
      REPO_ROOT,
    );
    assert.equal(expRes.status, 0, expRes.stdout);
    const expEnv = JSON.parse(expRes.stdout.trim());
    const expData = expEnv.offloaded ? JSON.parse(fs.readFileSync(expEnv.artifactPath, "utf8")) : expEnv.data;

    assert.equal(expData.revertAllClean, true);
    assert.ok(expData.contactSheetPath && fs.existsSync(expData.contactSheetPath));
    assert.equal(expData.patchability, "DIRECT_CSS");
    assert.ok(expData.patchProposalPath && fs.existsSync(expData.patchProposalPath));

    // Confirm ff verify never touched source files
    assert.equal(sha256File(tokensCss), tokHash0);
    assert.equal(sha256File(heroCss), heroHash0);

    // 3. Apply DIRECT_CSS patch via ff handoff apply-patch with fresh live Chromium verification
    const applyCssRes = await runFfAsync(
      ["handoff", "apply-patch", expData.patchProposalPath, "--url", url, "--project", projDir],
      REPO_ROOT,
    );
    assert.equal(applyCssRes.status, 0, applyCssRes.stdout);
    const applyCssEnv = JSON.parse(applyCssRes.stdout.trim());
    const applyCssData = applyCssEnv.offloaded ? JSON.parse(fs.readFileSync(applyCssEnv.artifactPath, "utf8")) : applyCssEnv.data;
    assert.equal(applyCssData.status, "COMMITTED");
    assert.equal(applyCssData.state, "COMMITTED");
    assert.equal(applyCssData.rollbackConflict, false);
    assert.equal(applyCssData.recoveryRequired, false);
    assert.equal(applyCssData.appliedTargets?.length, 1);
    assert.equal(applyCssData.verification?.ok, true);
    assert.match(fs.readFileSync(heroCss, "utf8"), /gap:\s*2\.5rem;/);

    // 4. Direct token experiment + apply-patch (DIRECT_TOKEN)
    const expTokenPath = path.join(projDir, "exp-token.json");
    fs.writeFileSync(
      expTokenPath,
      JSON.stringify({
        schemaVersion: "1.0.0",
        experimentId: "hero-token",
        route: "/",
        target: { selector: "#hero h1" },
        objective: "Strengthen display heading scale via existing CSS custom property",
        viewports: [1440, 768, 320],
        maxVariants: 1,
        variants: [
          {
            id: "var-display-3rem",
            description: "Set --hero-title-size to 3rem",
            changes: [{ kind: "css", selector: ":root", property: "--hero-title-size", value: "3rem" }],
          },
        ],
      }),
    );

    const expTokRes = await runFfAsync(
      ["verify", "--url", url, "--experiment", expTokenPath, "--export-patch", "var-display-3rem", "--project", projDir],
      REPO_ROOT,
    );
    assert.equal(expTokRes.status, 0, expTokRes.stdout);
    const expTokEnv = JSON.parse(expTokRes.stdout.trim());
    const expTokData = expTokEnv.offloaded ? JSON.parse(fs.readFileSync(expTokEnv.artifactPath, "utf8")) : expTokEnv.data;
    assert.equal(expTokData.patchability, "DIRECT_TOKEN");

    const applyTokRes = await runFfAsync(
      ["handoff", "apply-patch", expTokData.patchProposalPath, "--url", url, "--project", projDir],
      REPO_ROOT,
    );
    assert.equal(applyTokRes.status, 0, applyTokRes.stdout);
    const applyTokEnv = JSON.parse(applyTokRes.stdout.trim());
    const applyTokData = applyTokEnv.offloaded ? JSON.parse(fs.readFileSync(applyTokEnv.artifactPath, "utf8")) : applyTokEnv.data;
    assert.equal(applyTokData.status, "COMMITTED");
    assert.match(fs.readFileSync(tokensCss, "utf8"), /--hero-title-size:\s*3rem;/);
  });
});
