/**
 * Benchmark workspace isolation, loopback multi-route HTTP server, and reproducible
 * environment metadata collection for Formforge v6.0.0-beta.1.
 */
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { safeSlug } from "../../skills/formforge/scripts/lib/core/paths.mjs";
import { CLI_VERSION } from "../../skills/formforge/scripts/ff.mjs";
import { REPO_ROOT } from "./tasks.mjs";

const EXCLUDED_COPY_DIRS = new Set([".git", "node_modules", ".formforge"]);

function copyTree(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    if (EXCLUDED_COPY_DIRS.has(entry.name)) continue;
    const srcPath = path.join(src, entry.name);
    const dstPath = path.join(dst, entry.name);
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) {
      copyTree(srcPath, dstPath);
    } else if (entry.isFile()) {
      fs.copyFileSync(srcPath, dstPath);
    }
  }
}

/**
 * Copy a fixture or user project into an isolated benchmark workspace directory.
 * Guarantees the original source directory is never mutated.
 */
export function prepareIsolatedWorkspace({ sourceDir, runDir, label = "workspace" }) {
  const absSrc = path.resolve(sourceDir);
  if (!fs.existsSync(absSrc) || !fs.statSync(absSrc).isDirectory()) {
    throw new Error(`Benchmark source directory does not exist: ${absSrc}`);
  }
  const destDir = path.join(path.resolve(runDir), "workspaces", safeSlug(label, "ws"));
  fs.rmSync(destDir, { recursive: true, force: true });
  copyTree(absSrc, destDir);
  return destDir;
}

const MIME_TYPES = Object.freeze({
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
});

/**
 * Start a loopback-only HTTP server supporting multi-route clean URLs and static assets.
 */
export function startBenchmarkServer(rootDir) {
  const resolvedRoot = path.resolve(rootDir);
  const resolvedRootReal = fs.realpathSync(resolvedRoot);
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      try {
        const rawUrl = (req.url || "/").split("?")[0].split("#")[0];
        let decoded;
        try {
          decoded = decodeURIComponent(rawUrl);
        } catch {
          res.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" });
          res.end("Invalid request path");
          return;
        }
        if (decoded.includes("\0")) {
          res.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" });
          res.end("Invalid request path");
          return;
        }
        if (decoded === "/favicon.ico") {
          res.writeHead(204);
          res.end();
          return;
        }
        const rel = decoded === "/" ? "index.html" : decoded.replace(/^\/+/, "");
        const candidates = [
          path.join(resolvedRootReal, rel),
          path.join(resolvedRootReal, `${rel}.html`),
          path.join(resolvedRootReal, rel, "index.html"),
        ];
        let matched = null;
        for (const cand of candidates) {
          const norm = path.resolve(cand);
          const lexRel = path.relative(resolvedRootReal, norm);
          if (lexRel === ".." || lexRel.startsWith(".." + path.sep) || path.isAbsolute(lexRel)) continue;
          if (!fs.existsSync(norm)) continue;
          let realCand;
          try {
            realCand = fs.realpathSync(norm);
          } catch {
            continue;
          }
          const realRel = path.relative(resolvedRootReal, realCand);
          if (realRel === ".." || realRel.startsWith(".." + path.sep) || path.isAbsolute(realRel)) continue;
          if (fs.statSync(realCand).isFile()) {
            matched = realCand;
            break;
          }
        }
        if (!matched) {
          res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
          res.end(`Not Found: ${decoded}`);
          return;
        }
        const ext = path.extname(matched).toLowerCase();
        res.writeHead(200, { "Content-Type": MIME_TYPES[ext] || "application/octet-stream" });
        fs.createReadStream(matched).pipe(res);
      } catch {
        res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
        res.end("Internal Server Error");
      }
    });

    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      const url = `http://127.0.0.1:${addr.port}`;
      resolve({
        server,
        url,
        port: addr.port,
        close: () =>
          new Promise((done) => {
            server.close(() => done());
          }),
      });
    });
  });
}

export function getGitCommit(cwd = REPO_ROOT) {
  try {
    const res = spawnSync("git", ["rev-parse", "HEAD"], { cwd, encoding: "utf8", timeout: 4000 });
    return res.status === 0 && res.stdout.trim() ? res.stdout.trim() : null;
  } catch {
    return null;
  }
}

export function collectEnvironmentMetadata({ browserInfo = null, verificationTier = "static-only" } = {}) {
  const limitations = [];
  if (verificationTier === "static-only") {
    limitations.push("No live browser available; runtime, screenshot, responsive, and interaction metrics are UNAVAILABLE.");
  }
  if (!browserInfo?.axeAvailable) {
    limitations.push("Optional axe-core package is not installed; built-in zero-dep WCAG 2.2 DOM evaluator used.");
  }
  limitations.push("Manual assistive-technology screen-reader testing is NOT_PERFORMED in automated benchmark runs.");
  limitations.push("Loopback localhost network conditions do not represent real-world WAN latency or field CWV.");

  return {
    nodeVersion: process.version,
    platform: process.platform,
    arch: process.arch,
    formforgeVersion: CLI_VERSION,
    gitCommit: getGitCommit(),
    browserName: browserInfo?.name || null,
    browserVersion: browserInfo?.version || null,
    executablePath: browserInfo?.executablePath || null,
    verificationTier,
    networkConditions: "loopback-localhost-127.0.0.1",
    limitations,
  };
}
