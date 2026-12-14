import fs from "node:fs";
import http from "node:http";
import path from "node:path";

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
};

export async function startLoopbackServer(serveDir) {
  const absDir = path.resolve(serveDir);
  const server = http.createServer((req, res) => {
    const clean = decodeURIComponent((req.url || "/").split("?")[0]);
    if (clean.includes("..") || clean.startsWith("/.formforge") || clean.includes("/.formforge/")) {
      res.writeHead(403).end("Forbidden");
      return;
    }
    const rel = clean === "/" ? "index.html" : clean.replace(/^\/+/, "");
    let full = path.resolve(absDir, rel);
    if (fs.existsSync(full) && fs.statSync(full).isDirectory()) {
      full = path.join(full, "index.html");
    }
    if (!full.startsWith(absDir) || !fs.existsSync(full) || !fs.statSync(full).isFile()) {
      res.writeHead(404).end("Not Found");
      return;
    }
    res.writeHead(200, { "content-type": MIME[path.extname(full).toLowerCase()] || "application/octet-stream" });
    fs.createReadStream(full).pipe(res);
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}
