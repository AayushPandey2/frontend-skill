import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { classifyPatchabilityAndMap, PATCHABILITY_CLASSES } from "../../skills/formforge/scripts/lib/handoff/protect.mjs";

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

function startViteServer(viteDir) {
  return new Promise((resolve, reject) => {
    const viteBin = path.join(viteDir, "node_modules/vite/bin/vite.js");
    const proc = spawn(process.execPath, [viteBin, "--host", "127.0.0.1", "--port", "0", "--strictPort"], {
      cwd: viteDir,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let logs = "";
    const timer = setTimeout(() => {
      proc.kill("SIGKILL");
      reject(new Error(`Vite startup timeout after 20s:\n${logs}`));
    }, 20000);

    const checkUrl = (chunk) => {
      logs += chunk.toString();
      const plainLogs = logs.replace(/\x1b\[[0-9;]*m/g, "");
      const m = plainLogs.match(/http:\/\/127\.0\.0\.1:(\d+)/);
      if (m) {
        clearTimeout(timer);
        resolve({ proc, url: `http://127.0.0.1:${m[1]}` });
      }
    };
    proc.stdout.on("data", checkUrl);
    proc.stderr.on("data", checkUrl);
    proc.on("exit", (code) => {
      clearTimeout(timer);
      reject(new Error(`Vite exited early (${code}):\n${logs}`));
    });
  });
}

describe("native Tailwind CSS v4 + Vite Experiment B integration", () => {
  it("installs isolated Tailwind/Vite in /tmp, runs live Chromium experiments, persists DIRECT_TOKEN cleanly, and refuses FRAMEWORK_SOURCE / BUILDER_HANDOFF_REQUIRED", async (t) => {
    const viteDir = fs.mkdtempSync(path.join(os.tmpdir(), "ff-vite-"));
    let viteProc = null;

    t.after(() => {
      if (viteProc && !viteProc.killed) {
        viteProc.kill("SIGTERM");
      }
      fs.rmSync(viteDir, { recursive: true, force: true });
    });

    fs.mkdirSync(path.join(viteDir, "src"), { recursive: true });
    fs.writeFileSync(viteDir + "/package.json", JSON.stringify({
      name: "ff-vite-fixture",
      private: true,
      type: "module",
      scripts: { dev: "vite", build: "vite build" },
    }, null, 2));

    const installRes = spawnSync("npm", ["install", "--no-audit", "--no-fund", "vite", "tailwindcss", "@tailwindcss/vite"], {
      cwd: viteDir,
      encoding: "utf8",
      timeout: 60000,
    });
    assert.equal(installRes.status, 0, `Isolated Vite/Tailwind install failed: ${installRes.stderr || installRes.stdout}`);

    fs.writeFileSync(
      path.join(viteDir, "vite.config.mjs"),
      `import { defineConfig } from "vite";\nimport tailwindcss from "@tailwindcss/vite";\nexport default defineConfig({ plugins: [tailwindcss()] });\n`,
    );

    const tokensPath = path.join(viteDir, "src/tokens.css");
    const appCssPath = path.join(viteDir, "src/app.css");
    const indexHtmlPath = path.join(viteDir, "index.html");

    fs.writeFileSync(tokensPath, ":root {\n  --brand-accent: #1d4ed8;\n}\n");
    fs.writeFileSync(
      appCssPath,
      `@import "tailwindcss";\n@import "./tokens.css";\n@theme {\n  --color-brand-accent: var(--brand-accent);\n}\n`,
    );
    fs.writeFileSync(
      indexHtmlPath,
      `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Vite Tailwind Fixture</title><script type="module" src="/src/main.js"></script></head>
<body class="bg-white text-slate-900 p-6">
  <main id="hero" class="max-w-3xl mx-auto flex flex-col gap-4">
    <h1 class="text-3xl font-bold">Tailwind Vite Surface</h1>
    <button id="cta" type="button" aria-expanded="false" aria-controls="cta-details" class="px-4 py-2 text-white rounded" style="background: var(--brand-accent);">Continue</button>
    <p id="cta-details" hidden>Ready to inspect</p>
  </main>
</body>
</html>`,
    );
    fs.writeFileSync(
      path.join(viteDir, "src/main.js"),
      `import "./app.css";
document.getElementById("cta")?.addEventListener("click", (e) => {
  const next = e.currentTarget.getAttribute("aria-expanded") !== "true";
  e.currentTarget.setAttribute("aria-expanded", String(next));
  const panel = document.getElementById("cta-details");
  if (panel) panel.hidden = !next;
});
`,
    );

    const booted = await startViteServer(viteDir);
    viteProc = booted.proc;

    // 1. Live inspect & experiment on native Vite dev server
    const expPath = path.join(viteDir, "vite-exp.json");
    fs.writeFileSync(
      expPath,
      JSON.stringify({
        schemaVersion: "1.0.0",
        experimentId: "vite-token-accent",
        route: "/",
        target: { selector: "#hero" },
        objective: "Deepen CTA accent color token and verify Tailwind/Vite patchability boundaries",
        viewports: [1440, 768, 320],
        maxVariants: 1,
        variants: [
          {
            id: "var-deep-blue",
            description: "Darken --brand-accent token to #1e40af",
            changes: [{ kind: "css", selector: ":root", property: "--brand-accent", value: "#1e40af" }],
          },
        ],
      }),
    );

    const expRes = await runFfAsync(
      ["verify", "--url", booted.url, "--experiment", expPath, "--export-patch", "var-deep-blue", "--project", viteDir],
      REPO_ROOT,
    );
    assert.equal(expRes.status, 0, `Vite experiment failed: ${expRes.stdout}\n${expRes.stderr}`);
    const expEnv = JSON.parse(expRes.stdout.trim());
    const expData = expEnv.offloaded ? JSON.parse(fs.readFileSync(expEnv.artifactPath, "utf8")) : expEnv.data;

    assert.equal(expData.revertAllClean, true);
    assert.equal(expData.patchability, PATCHABILITY_CLASSES.DIRECT_TOKEN);

    // 2. Apply DIRECT_TOKEN patch and verify against live Vite dev server reload
    const applyRes = await runFfAsync(
      ["handoff", "apply-patch", expData.patchProposalPath, "--url", booted.url, "--project", viteDir],
      REPO_ROOT,
    );
    assert.equal(applyRes.status, 0, `Vite apply-patch failed: ${applyRes.stdout}`);
    const applyEnv = JSON.parse(applyRes.stdout.trim());
    const applyData = applyEnv.offloaded ? JSON.parse(fs.readFileSync(applyEnv.artifactPath, "utf8")) : applyEnv.data;
    assert.equal(applyData.status, "COMMITTED");
    assert.match(fs.readFileSync(tokensPath, "utf8"), /--brand-accent:\s*#1e40af;/);

    // 3. Framework Tailwind utility / @theme changes classify as FRAMEWORK_SOURCE and structural DOM swaps as BUILDER_HANDOFF_REQUIRED
    const fwClass = classifyPatchabilityAndMap({
      projectDir: viteDir,
      variantId: "var-fw",
      experiment: {
        schemaVersion: "1.0.0",
        experimentId: "fw-exp",
        route: "/",
        objective: "Alter Tailwind utility spacing",
        variants: [{ id: "var-fw", changes: [{ kind: "css", selector: ".p-6", property: "padding", value: "3rem" }] }],
      },
    });
    assert.equal(fwClass.patchability, PATCHABILITY_CLASSES.FRAMEWORK_SOURCE);

    const builderClass = classifyPatchabilityAndMap({
      projectDir: viteDir,
      variantId: "var-struct",
      experiment: {
        schemaVersion: "1.0.0",
        experimentId: "struct-exp",
        route: "/",
        objective: "Swap structural hero media component",
        variants: [{ id: "var-struct", changes: [{ kind: "image-candidate", selector: "#cta", src: "/assets/alt.png" }] }],
      },
    });
    assert.equal(builderClass.patchability, PATCHABILITY_CLASSES.BUILDER_HANDOFF_REQUIRED);
  });
});
