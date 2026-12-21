import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  MinimalRfc6455WebSocket,
  VERIFICATION_TIERS,
  connectWebSocket,
  createBrowserBackend,
  launchChromiumCdp,
  resolveCdpWebSocketUrl,
} from "../../skills/formforge/scripts/lib/verify/backend.mjs";
import { FormforgeError } from "../../skills/formforge/scripts/lib/core/errors.mjs";
import { SKILL_ROOT } from "../../skills/formforge/scripts/lib/core/paths.mjs";
import { detectBrowser } from "../../skills/formforge/scripts/lib/doctor/env-check.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function makeTempDir(prefix = "formforge-verify-backend-") {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function hasUsableBrowser() {
  const detected = detectBrowser();
  return Boolean(
    detected.executablePath &&
      (detected.status === "FOUND_BUT_UNVERIFIED" || detected.status === "AVAILABLE"),
  );
}

/**
 * Encode a server-to-client unmasked RFC 6455 WebSocket frame.
 */
function encodeServerFrame(opcode, payload, fin = true) {
  const buf = Buffer.isBuffer(payload) ? payload : Buffer.from(payload, "utf8");
  const len = buf.length;
  let headerLen = 2;
  if (len >= 126 && len <= 65535) headerLen = 4;
  else if (len > 65535) headerLen = 10;

  const out = Buffer.allocUnsafe(headerLen + len);
  out[0] = (fin ? 0x80 : 0x00) | (opcode & 0x0f);
  if (len < 126) {
    out[1] = len;
  } else if (len <= 65535) {
    out[1] = 126;
    out.writeUInt16BE(len, 2);
  } else {
    out[1] = 127;
    out.writeBigUInt64BE(BigInt(len), 2);
  }
  buf.copy(out, headerLen);
  return out;
}

/**
 * Decode masked client-to-server RFC 6455 frames from a TCP buffer.
 */
function tryDecodeClientFrame(buffer) {
  if (buffer.length < 2) return null;
  const opcode = buffer[0] & 0x0f;
  const masked = (buffer[1] & 0x80) !== 0;
  let len = buffer[1] & 0x7f;
  let offset = 2;

  if (len === 126) {
    if (buffer.length < offset + 2) return null;
    len = buffer.readUInt16BE(offset);
    offset += 2;
  } else if (len === 127) {
    if (buffer.length < offset + 8) return null;
    len = Number(buffer.readBigUInt64BE(offset));
    offset += 8;
  }

  let maskKey = null;
  if (masked) {
    if (buffer.length < offset + 4) return null;
    maskKey = buffer.subarray(offset, offset + 4);
    offset += 4;
  }

  if (buffer.length < offset + len) return null;
  const payload = Buffer.from(buffer.subarray(offset, offset + len));
  if (masked && maskKey) {
    for (let i = 0; i < payload.length; i += 1) {
      payload[i] ^= maskKey[i & 3];
    }
  }
  return {
    opcode,
    masked,
    payload,
    remaining: buffer.subarray(offset + len),
  };
}

function startMockWsServer() {
  const WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
  const server = http.createServer();
  const sockets = new Set();
  const receivedPongs = [];
  const receivedTexts = [];

  server.on("upgrade", (req, socket) => {
    sockets.add(socket);
    socket.on("close", () => sockets.delete(socket));

    const key = req.headers["sec-websocket-key"];
    const accept = createHash("sha1").update(`${key}${WS_GUID}`).digest("base64");
    socket.write(
      [
        "HTTP/1.1 101 Switching Protocols",
        "Upgrade: websocket",
        "Connection: Upgrade",
        `Sec-WebSocket-Accept: ${accept}`,
        "",
        "",
      ].join("\r\n"),
    );

    let buf = Buffer.alloc(0);
    socket.on("data", (chunk) => {
      buf = Buffer.concat([buf, chunk]);
      while (true) {
        const frame = tryDecodeClientFrame(buf);
        if (!frame) break;
        buf = frame.remaining;
        assert.equal(frame.masked, true, "Client frames must be masked per RFC 6455");

        if (frame.opcode === 0x1) {
          const text = frame.payload.toString("utf8");
          receivedTexts.push(text);
          if (text === "ping-me") {
            socket.write(encodeServerFrame(0x9, "hb"));
          } else if (text === "fragment-me") {
            socket.write(encodeServerFrame(0x1, "hello ", false));
            socket.write(encodeServerFrame(0x0, "world", true));
          } else if (text === "big-me") {
            socket.write(encodeServerFrame(0x1, "X".repeat(70000), true));
          } else {
            socket.write(encodeServerFrame(0x1, `echo:${text}`, true));
          }
        } else if (frame.opcode === 0xa) {
          receivedPongs.push(frame.payload.toString("utf8"));
        } else if (frame.opcode === 0x8) {
          socket.write(encodeServerFrame(0x8, Buffer.alloc(0), true));
          socket.end();
        }
      }
    });
  });

  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      resolve({
        wsUrl: `ws://127.0.0.1:${addr.port}/devtools/browser/mock`,
        receivedPongs,
        receivedTexts,
        close() {
          for (const s of sockets) s.destroy();
          return new Promise((res) => server.close(() => res()));
        },
      });
    });
  });
}

function startFixtureHttpServer() {
  const server = http.createServer((req, res) => {
    const reqUrl = new URL(req.url, "http://127.0.0.1");
    if (reqUrl.pathname === "/") {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Verify Backend Test Page</title>
  <link rel="stylesheet" href="/style.css" />
  <style>
    body { margin: 0; font-family: sans-serif; height: 1400px; }
    #motion-box { transition: transform 200ms ease; }
    @media (prefers-reduced-motion: reduce) {
      #motion-box { content: "reduced"; }
    }
  </style>
</head>
<body>
  <h1>Backend Fixture</h1>
  <input id="name" type="text" />
  <select id="role">
    <option value="viewer">Viewer</option>
    <option value="admin">Admin</option>
  </select>
  <button id="btn" type="button">Apply</button>
  <div id="out">initial</div>
  <div id="motion-box">box</div>
  <script>
    const out = document.getElementById("out");
    const nameEl = document.getElementById("name");
    const roleEl = document.getElementById("role");
    window.__events = [];
    nameEl.addEventListener("input", () => window.__events.push("input:" + nameEl.value));
    roleEl.addEventListener("change", () => window.__events.push("change:" + roleEl.value));
    document.getElementById("btn").addEventListener("click", () => {
      out.textContent = nameEl.value + "|" + roleEl.value;
    });
    window.addEventListener("keydown", (e) => {
      window.__events.push("key:" + e.key);
    });
    console.log("fixture-ready");
  </script>
</body>
</html>`);
      return;
    }

    if (reqUrl.pathname === "/style.css") {
      res.writeHead(200, { "Content-Type": "text/css; charset=utf-8" });
      res.end("body { background: #ffffff; color: #111111; }");
      return;
    }

    if (reqUrl.pathname === "/next") {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end("<!doctype html><html><head><title>Next Page</title></head><body><h2>Next</h2></body></html>");
      return;
    }

    res.writeHead(404, { "Content-Type": "text/plain" });
    res.end("Not found");
  });

  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      resolve({
        baseUrl: `http://127.0.0.1:${addr.port}`,
        close() {
          return new Promise((res) => server.close(() => res()));
        },
      });
    });
  });
}

test("backend.mjs exports canonical VERIFICATION_TIERS and preserves Node >=18.18.0 ESM rules", () => {
  assert.deepEqual(VERIFICATION_TIERS, {
    LIVE_PLAYWRIGHT: "live-playwright",
    LIVE_CDP: "live-cdp",
    DEGRADED_FILE_URL: "degraded-file-url",
    STATIC_ONLY: "static-only",
  });

  const backendSource = fs.readFileSync(
    path.join(SKILL_ROOT, "scripts", "lib", "verify", "backend.mjs"),
    "utf8",
  );
  assert.equal(backendSource.includes("import.meta.dirname"), false);
  assert.equal(/^\s*import\s+[^;]*["']playwright(?:-core)?["']/m.test(backendSource), false);
  assert.equal(/^\s*import\s+[^;]*["']axe-core["']/m.test(backendSource), false);
});

test("static-only tier reports cleanly and blocks openPage() with exit 3 ENVIRONMENT_BLOCKED", async () => {
  const backend = await createBrowserBackend({ staticOnly: true });
  assert.equal(backend.tier, VERIFICATION_TIERS.STATIC_ONLY);
  assert.equal(backend.verificationTier, VERIFICATION_TIERS.STATIC_ONLY);
  assert.equal(backend.transport, "none");
  assert.equal(backend.transportDegraded, false);
  assert.equal(backend.ownsBrowser, false);

  await assert.rejects(
    () => backend.openPage(),
    (err) => err instanceof FormforgeError && err.code === "ENVIRONMENT_BLOCKED" && err.exitCode === 3,
  );
  await backend.close();
});

test("unavailable live browser throws explicit ENVIRONMENT_BLOCKED with exitCode 3", async () => {
  const tmpEmpty = makeTempDir();
  try {
    await assert.rejects(
      () =>
        createBrowserBackend({
          backend: "cdp",
          env: { PATH: "", HOME: tmpEmpty, PLAYWRIGHT_BROWSERS_PATH: tmpEmpty },
          platform: "unsupported-os",
        }),
      (err) => err instanceof FormforgeError && err.code === "ENVIRONMENT_BLOCKED" && err.exitCode === 3,
    );

    await assert.rejects(
      () =>
        createBrowserBackend({
          backend: "playwright",
          projectDir: tmpEmpty,
        }),
      (err) => err instanceof FormforgeError && err.code === "ENVIRONMENT_BLOCKED" && err.exitCode === 3,
    );
  } finally {
    fs.rmSync(tmpEmpty, { recursive: true, force: true });
  }
});

test("MinimalRfc6455WebSocket handles masking, fragmentation, >64KB frames, Ping/Pong, and Close", async () => {
  const mockWs = await startMockWsServer();
  try {
    const messages = [];
    const ws = new MinimalRfc6455WebSocket(mockWs.wsUrl);
    await new Promise((resolve, reject) => {
      ws.once("open", resolve);
      ws.once("error", reject);
    });

    ws.on("message", (msg) => messages.push(msg));

    ws.send("hello");
    ws.send("fragment-me");
    ws.send("ping-me");
    ws.send("big-me");

    await new Promise((resolve) => setTimeout(resolve, 120));

    assert.equal(messages.includes("echo:hello"), true);
    assert.equal(messages.includes("hello world"), true);
    assert.equal(messages.some((m) => m.length === 70000 && m[0] === "X"), true);
    assert.deepEqual(mockWs.receivedPongs, ["hb"]);

    ws.close(1000, "done");

    // Also verify connectWebSocket({ forceFallback: true })
    const adapter = await connectWebSocket(mockWs.wsUrl, { forceFallback: true });
    assert.equal(adapter.transportType, "rfc6455-net-fallback");
    const adapterMsgs = [];
    adapter.onMessage((m) => adapterMsgs.push(m));
    adapter.send("via-adapter");
    await new Promise((resolve) => setTimeout(resolve, 60));
    assert.deepEqual(adapterMsgs, ["echo:via-adapter"]);
    adapter.close();
  } finally {
    await mockWs.close();
  }
});

test("optional lazy playwright-core backend resolves from projectDir without global deps", async () => {
  const tmpProject = makeTempDir("formforge-pw-mock-");
  try {
    const pwDir = path.join(tmpProject, "node_modules", "playwright-core");
    fs.mkdirSync(pwDir, { recursive: true });
    fs.writeFileSync(
      path.join(pwDir, "package.json"),
      JSON.stringify({ name: "playwright-core", version: "1.48.0", main: "index.mjs", type: "module" }),
    );
    fs.writeFileSync(
      path.join(pwDir, "index.mjs"),
      `export const chromium = {
  async launch() {
    return {
      async newContext() {
        return {
          async newPage() {
            let currentUrl = "about:blank";
            return {
              url: () => currentUrl,
              async goto(u) { currentUrl = u; return { status: () => 200 }; },
              async setViewportSize() {},
              async evaluate(fn, arg) { return typeof fn === "function" ? fn(arg) : eval(fn); },
              async screenshot({ path: p }) { const b = Buffer.from([0x89,0x50,0x4e,0x47]); return b; },
              async emulateMedia() {},
              locator() { return { first() { return { click: async () => {}, fill: async () => {}, selectOption: async () => {} }; } }; },
              keyboard: { press: async () => {} },
              on() {},
            };
          },
          async newCDPSession() { return { send: async (m) => ({ ok: true, method: m }) }; },
          async close() {},
        };
      },
      async close() {},
    };
  }
};
`,
    );
    fs.writeFileSync(
      path.join(tmpProject, "package.json"),
      JSON.stringify({ name: "pw-consumer", version: "1.0.0", dependencies: { "playwright-core": "1.48.0" } }),
    );

    const backend = await createBrowserBackend({
      backend: "playwright",
      projectDir: tmpProject,
      url: "http://127.0.0.1:3000",
    });
    assert.equal(backend.tier, VERIFICATION_TIERS.LIVE_PLAYWRIGHT);
    assert.equal(backend.transport, "playwright");
    assert.equal(backend.transportDegraded, false);

    const page = await backend.openPage();
    await page.navigate("http://127.0.0.1:3000/demo");
    assert.equal(page.url(), "http://127.0.0.1:3000/demo");
    assert.equal(await page.evaluate((n) => n * 2, 21), 42);
    assert.deepEqual(await page.sendCdp("DOM.getDocument"), { ok: true, method: "DOM.getDocument" });
    await page.close();
    await backend.close();
  } finally {
    fs.rmSync(tmpProject, { recursive: true, force: true });
  }
});

test(
  "live Chromium CDP lifecycle, page handle contract, screenshots, and temp profile cleanup",
  { skip: !hasUsableBrowser() },
  async () => {
    const httpServer = await startFixtureHttpServer();
    const tmpOut = makeTempDir("formforge-cdp-out-");
    let backend = null;
    let userDataDir = null;

    try {
      backend = await createBrowserBackend({
        url: httpServer.baseUrl,
        backend: "cdp",
      });
      userDataDir = backend.userDataDir;

      assert.equal(backend.tier, VERIFICATION_TIERS.LIVE_CDP);
      assert.equal(backend.transport, "cdp");
      assert.equal(backend.transportDegraded, false);
      assert.equal(backend.ownsBrowser, true);
      assert.ok(userDataDir && fs.existsSync(userDataDir));

      const page = await backend.openPage();
      assert.equal(page.url(), "about:blank");

      await page.navigate(httpServer.baseUrl);
      assert.equal(page.url(), `${httpServer.baseUrl}/`);

      await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
      const dims = await page.evaluate(() => ({
        w: window.innerWidth,
        h: window.innerHeight,
        dpr: window.devicePixelRatio,
      }));
      assert.deepEqual(dims, { w: 390, h: 844, dpr: 2 });

      // Function evaluation with arg + async Promise
      const asyncSum = await page.evaluate(
        async ({ a, b }) => {
          await new Promise((r) => setTimeout(r, 10));
          return a + b;
        },
        { a: 19, b: 23 },
      );
      assert.equal(asyncSum, 42);
      assert.equal(await page.evaluate("6 * 7"), 42);

      // Reduced motion emulation
      await page.setReducedMotion(true);
      assert.equal(
        await page.evaluate(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches),
        true,
      );
      await page.setReducedMotion(false);
      assert.equal(
        await page.evaluate(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches),
        false,
      );

      // Input & DOM interactions
      await page.fillSelector("#name", "Ada");
      await page.selectOption("#role", "admin");
      await page.clickSelector("#btn");
      await page.pressKey("Enter");

      const domState = await page.evaluate(() => ({
        out: document.getElementById("out")?.textContent,
        events: window.__events,
      }));
      assert.equal(domState.out, "Ada|admin");
      assert.equal(domState.events.includes("input:Ada"), true);
      assert.equal(domState.events.includes("change:admin"), true);
      assert.equal(domState.events.includes("key:Enter"), true);

      // Direct CDP call
      const docRes = await page.sendCdp("DOM.getDocument", { depth: 1 });
      assert.ok(docRes?.root?.nodeId > 0);

      // Screenshots (viewport + fullPage) & skill-root immutability guard
      const shotPath = path.join(tmpOut, "viewport.png");
      const fullShotPath = path.join(tmpOut, "full.png");
      const shotRes = await page.captureScreenshot(shotPath, { fullPage: false });
      const fullShotRes = await page.captureScreenshot(fullShotPath, { fullPage: true });
      assert.ok(shotRes.bytes > 100);
      assert.ok(fullShotRes.bytes > 100);
      assert.deepEqual(
        Array.from(fs.readFileSync(shotPath).subarray(0, 4)),
        [0x89, 0x50, 0x4e, 0x47],
      );

      await assert.rejects(
        () => page.captureScreenshot(path.join(SKILL_ROOT, "forbidden-shot.png")),
        (err) => err instanceof FormforgeError && err.code === "SKILL_IMMUTABILITY_VIOLATION" && err.exitCode === 3,
      );

      // Navigation to /next & collector reset
      assert.ok(page.getConsoleEntries().some((c) => c.text.includes("fixture-ready")));
      assert.ok(page.getNetworkEntries().some((n) => n.url.endsWith("/style.css") && n.status === 200));

      page.clearCollectors();
      assert.equal(page.getConsoleEntries().length, 0);
      assert.equal(page.getNetworkEntries().length, 0);

      await page.navigate(`${httpServer.baseUrl}/next`);
      assert.equal(page.url(), `${httpServer.baseUrl}/next`);

      await page.close();
      await backend.close();
      backend = null;

      assert.equal(fs.existsSync(userDataDir), false, "Temp user-data-dir must be cleaned up on close()");
    } finally {
      if (backend) await backend.close();
      fs.rmSync(tmpOut, { recursive: true, force: true });
      await httpServer.close();
    }
  },
);

test(
  "external --cdp-url auto-resolves /json/version, operates isolated targets, and NEVER terminates external browser",
  { skip: !hasUsableBrowser() },
  async () => {
    const launched = await launchChromiumCdp();
    const httpServer = await startFixtureHttpServer();
    try {
      const wsParsed = new URL(launched.wsUrl);
      const httpEndpoint = `http://${wsParsed.host}`;
      const resolved = await resolveCdpWebSocketUrl(httpEndpoint);
      assert.equal(resolved, launched.wsUrl);

      const backend = await createBrowserBackend({
        cdpUrl: httpEndpoint,
        url: httpServer.baseUrl,
        forceFallbackWebSocket: true, // Also exercises RFC 6455 fallback against real Chromium!
      });
      assert.equal(backend.ownsBrowser, false);
      assert.equal(backend.tier, VERIFICATION_TIERS.LIVE_CDP);
      assert.equal(backend.wsTransportType, "rfc6455-net-fallback");

      const page = await backend.openPage();
      await page.navigate(httpServer.baseUrl);
      assert.equal(await page.evaluate(() => document.title), "Verify Backend Test Page");

      await backend.close();

      // External Chromium MUST still be running and answering /json/version!
      assert.equal(launched.process.exitCode, null);
      const stillAliveWs = await resolveCdpWebSocketUrl(httpEndpoint);
      assert.equal(stillAliveWs, launched.wsUrl);
    } finally {
      await launched.cleanup();
      await httpServer.close();
    }
  },
);

test(
  "degraded-file-url reports honestly for --dir without HTTP server when browser is available",
  { skip: !hasUsableBrowser() },
  async () => {
    const tmpSite = makeTempDir("formforge-file-site-");
    let backend = null;
    try {
      const htmlPath = path.join(tmpSite, "index.html");
      fs.writeFileSync(htmlPath, "<!doctype html><html><head><title>File Mode</title></head><body>Hi</body></html>");

      backend = await createBrowserBackend({
        dir: tmpSite,
        backend: "cdp",
      });
      assert.equal(backend.tier, VERIFICATION_TIERS.DEGRADED_FILE_URL);
      assert.equal(backend.transportDegraded, true);
      assert.ok(backend.degradedReason && backend.degradedReason.includes("file://"));

      const page = await backend.openPage();
      await page.navigate(`file://${htmlPath}`);
      assert.equal(await page.evaluate(() => document.title), "File Mode");
      await page.close();
    } finally {
      if (backend) await backend.close();
      fs.rmSync(tmpSite, { recursive: true, force: true });
    }
  },
);
