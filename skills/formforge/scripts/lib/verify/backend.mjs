/**
 * Formforge v6.0.0-alpha.5 Browser Runtime, CDP & Environment Integration (`verify/backend.mjs`).
 *
 * - Pure ESM compatible with Node.js >=18.18.0 (uses fileURLToPath(import.meta.url)).
 * - Zero eager third-party dependencies (`playwright-core` / `playwright` are optional & lazily resolved).
 * - Built-in CDP WebSocket client using `globalThis.WebSocket` (Node 21+) with a minimal
 *   RFC 6455 `node:net` fallback for Node 18.18–20.x.
 * - Strict read-only invariant on project source files and `skills/formforge/`.
 */
import fs from "node:fs";
import http from "node:http";
import https from "node:https";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import tls from "node:tls";
import { spawn } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { EventEmitter } from "node:events";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

import { EXIT_CODES, FormforgeError, badArgs, redactSensitiveText } from "../core/errors.mjs";
import { ArgParseError, parseArgs } from "../core/args.mjs";
import { buildEnvelope, buildErrorEnvelope, createTimer } from "../core/contract.mjs";
import { ensureDir, readJson, writeJsonAtomic } from "../core/io.mjs";
import { POLICY_ROOT, assertNotInSkillRoot, assertWritableProjectPath, getRuntimePaths, isPathInside, resolveProjectRoot, routeSlug, safeSlug } from "../core/paths.mjs";
import { validateSchema } from "../core/schema.mjs";
import { detectBrowser } from "../doctor/env-check.mjs";
import {
  discoverAndPrioritizeRoutes,
  inspectResponsiveMatrix,
  runProbeV3,
  validateMaxRoutes,
  validateSettleTimeoutMs,
} from "./probe-v3.mjs";
import { evaluateDomContrastSamples, runA11yVerification } from "./a11y.mjs";
import { verifyRenderedFonts } from "./fonts-cdp.mjs";
import { collectPerformanceMetrics } from "./perf.mjs";
import { verifyReferenceUtilization } from "./ruv.mjs";
import { evaluateVisualSubstance } from "./substance.mjs";
import { lintCopy } from "./copy-lint.mjs";
import { buildSarifReport, runStaticVerification } from "./sarif.mjs";
import { generateContactSheet } from "./contact-sheet.mjs";
import { exportPatchProposal } from "../handoff/protect.mjs";

export const VERIFICATION_TIERS = Object.freeze({
  LIVE_PLAYWRIGHT: "live-playwright",
  LIVE_CDP: "live-cdp",
  DEGRADED_FILE_URL: "degraded-file-url",
  STATIC_ONLY: "static-only",
});

export const NETWORK_TIERS = Object.freeze({
  FIRST_PARTY_REQUIRED: "first-party-required",
  FIRST_PARTY_OPTIONAL: "first-party-optional",
  THIRD_PARTY: "third-party",
  BENIGN_ABORTED: "benign-aborted",
});

export const CONSOLE_TIERS = Object.freeze({
  BLOCKING_ERROR: "BLOCKING_ERROR",
  FUNCTIONAL_ERROR: "FUNCTIONAL_ERROR",
  RELEVANT_WARNING: "RELEVANT_WARNING",
  INFORMATIONAL: "INFORMATIONAL",
  EXPECTED_OR_BENIGN: "EXPECTED_OR_BENIGN",
});

export const ALLOWED_EXPERIMENT_VIEWPORTS = Object.freeze([
  Object.freeze({ width: 1440, height: 900, label: "desktop-1440" }),
  Object.freeze({ width: 768, height: 1024, label: "tablet-768" }),
  Object.freeze({ width: 320, height: 568, label: "mobile-320" }),
]);

export const VALID_SELECTION_STATUSES = Object.freeze([
  "SELECTED",
  "NO_IMPROVEMENT",
  "REQUIRES_FURTHER_EXPERIMENT",
  "VISUAL_REVIEW_BLOCKED",
  "FUNCTIONAL_REGRESSION",
]);

export const SUPPORTED_EXPERIMENT_CHANGE_KINDS = Object.freeze([
  "css",
  "image-crop",
  "image-candidate",
  "motion",
]);

const WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
const DEFAULT_TIMEOUT_MS = 15000;

const OPTIONAL_FIRST_PARTY_TYPES = new Set(["Favicon", "Ping"]);

const BENIGN_CONSOLE_PATTERNS = [
  /favicon\.ico/i,
  /ResizeObserver loop (?:completed with undelivered notifications|limit exceeded)/i,
  /Download the React DevTools/i,
  /\[HMR\]/i,
  /\[vite\]\s*(?:connecting|connected)/i,
  /\[webpack-dev-server\]/i,
  /net::ERR_ABORTED/i,
  /The user aborted a request/i,
];

const BLOCKING_CONSOLE_PATTERNS = [
  /\bUncaught\b/i,
  /\bUnhandled(?:Promise)?Rejection\b/i,
  /\bChunkLoadError\b/i,
  /Loading chunk [\w-]+ failed/i,
  /Failed to load module script/i,
  /Minified React error/i,
  /Hydration failed/i,
  /Refused to execute script/i,
  /\bSyntaxError\b/,
  /\bReferenceError\b/,
];

/**
 * Minimal RFC 6455 WebSocket client over `node:net` / `node:tls` for Node 18.18–20.x.
 * Supports client-side masking, 7/16/64-bit payload lengths, fragmented frames, Ping/Pong, and Close.
 */
export class MinimalRfc6455WebSocket extends EventEmitter {
  /**
   * @param {string} urlStr
   * @param {{ timeoutMs?: number }} [opts]
   */
  constructor(urlStr, opts = {}) {
    super();
    const parsed = new URL(urlStr);
    if (parsed.protocol !== "ws:" && parsed.protocol !== "wss:") {
      throw badArgs(`Unsupported WebSocket protocol: ${parsed.protocol}`, { url: urlStr });
    }
    this.url = urlStr;
    this.parsedUrl = parsed;
    this.readyState = 0; // CONNECTING
    this.timeoutMs = typeof opts.timeoutMs === "number" && opts.timeoutMs > 0 ? opts.timeoutMs : 10000;

    this._socket = null;
    this._handshakeDone = false;
    this._handshakeBuffer = Buffer.alloc(0);
    this._frameBuffer = Buffer.alloc(0);
    this._fragments = [];
    this._fragmentOpcode = null;
    this._expectedKey = randomBytes(16).toString("base64");
    this._connectTimer = null;
    this._closed = false;

    this._connect();
  }

  _connect() {
    const isTls = this.parsedUrl.protocol === "wss:";
    const port = this.parsedUrl.port ? Number(this.parsedUrl.port) : isTls ? 443 : 80;
    const rawHost = this.parsedUrl.hostname.replace(/^\[|\]$/g, "");
    const hostHeader = this.parsedUrl.host;
    const pathAndQuery = `${this.parsedUrl.pathname || "/"}${this.parsedUrl.search || ""}`;

    const socket = isTls
      ? tls.connect({ host: rawHost, port, servername: rawHost })
      : net.createConnection({ host: rawHost, port });

    this._socket = socket;

    this._connectTimer = setTimeout(() => {
      if (!this._handshakeDone && !this._closed) {
        const err = new Error(`WebSocket handshake timed out after ${this.timeoutMs}ms: ${this.url}`);
        this.emit("error", err);
        this.terminate();
      }
    }, this.timeoutMs);
    if (typeof this._connectTimer.unref === "function") {
      this._connectTimer.unref();
    }

    socket.on("connect", () => {
      const reqLines = [
        `GET ${pathAndQuery} HTTP/1.1`,
        `Host: ${hostHeader}`,
        "Upgrade: websocket",
        "Connection: Upgrade",
        `Sec-WebSocket-Key: ${this._expectedKey}`,
        "Sec-WebSocket-Version: 13",
        "",
        "",
      ];
      socket.write(reqLines.join("\r\n"));
    });

    socket.on("data", (chunk) => {
      if (!this._handshakeDone) {
        this._handleHandshakeChunk(chunk);
      } else {
        this._frameBuffer = Buffer.concat([this._frameBuffer, chunk]);
        this._drainFrames();
      }
    });

    socket.on("error", (err) => {
      clearTimeout(this._connectTimer);
      if (!this._closed) {
        this.emit("error", err);
      }
    });

    socket.on("close", () => {
      clearTimeout(this._connectTimer);
      if (!this._closed) {
        this._closed = true;
        this.readyState = 3; // CLOSED
        this.emit("close", { code: 1006, reason: "" });
      }
    });
  }

  _handleHandshakeChunk(chunk) {
    this._handshakeBuffer = Buffer.concat([this._handshakeBuffer, chunk]);
    const headerEnd = this._handshakeBuffer.indexOf("\r\n\r\n");
    if (headerEnd === -1) {
      if (this._handshakeBuffer.length > 16384) {
        clearTimeout(this._connectTimer);
        this.emit("error", new Error("WebSocket upgrade response headers exceeded 16KB"));
        this.terminate();
      }
      return;
    }

    clearTimeout(this._connectTimer);
    const headerText = this._handshakeBuffer.subarray(0, headerEnd).toString("latin1");
    const remainder = this._handshakeBuffer.subarray(headerEnd + 4);
    this._handshakeBuffer = Buffer.alloc(0);

    const lines = headerText.split("\r\n");
    const statusLine = lines[0] || "";
    if (!/^HTTP\/1\.1\s+101\b/i.test(statusLine)) {
      this.emit("error", new Error(`WebSocket upgrade failed: ${statusLine}`));
      this.terminate();
      return;
    }

    const headers = new Map();
    for (let i = 1; i < lines.length; i += 1) {
      const idx = lines[i].indexOf(":");
      if (idx > 0) {
        headers.set(lines[i].slice(0, idx).trim().toLowerCase(), lines[i].slice(idx + 1).trim());
      }
    }

    const expectedAccept = createHash("sha1")
      .update(`${this._expectedKey}${WS_GUID}`)
      .digest("base64");
    const actualAccept = headers.get("sec-websocket-accept");
    if (actualAccept !== expectedAccept) {
      this.emit("error", new Error("Invalid Sec-WebSocket-Accept header in WebSocket handshake"));
      this.terminate();
      return;
    }

    this._handshakeDone = true;
    this.readyState = 1; // OPEN
    this.emit("open");

    if (remainder.length > 0) {
      this._frameBuffer = Buffer.concat([this._frameBuffer, remainder]);
      this._drainFrames();
    }
  }

  _sendFrame(opcode, payloadBuffer) {
    if (!this._socket || this._socket.destroyed || this.readyState !== 1) {
      return;
    }
    const payload = Buffer.isBuffer(payloadBuffer) ? payloadBuffer : Buffer.from(payloadBuffer);
    const len = payload.length;
    const maskKey = randomBytes(4);

    let headerLen = 2;
    if (len >= 126 && len <= 65535) {
      headerLen = 4;
    } else if (len > 65535) {
      headerLen = 10;
    }

    const frame = Buffer.allocUnsafe(headerLen + 4 + len);
    frame[0] = 0x80 | (opcode & 0x0f); // FIN=1

    if (len < 126) {
      frame[1] = 0x80 | len; // MASK=1
    } else if (len <= 65535) {
      frame[1] = 0x80 | 126;
      frame.writeUInt16BE(len, 2);
    } else {
      frame[1] = 0x80 | 127;
      frame.writeBigUInt64BE(BigInt(len), 2);
    }

    maskKey.copy(frame, headerLen);
    const dataOffset = headerLen + 4;
    for (let i = 0; i < len; i += 1) {
      frame[dataOffset + i] = payload[i] ^ maskKey[i & 3];
    }

    this._socket.write(frame);
  }

  send(data) {
    if (this.readyState !== 1) {
      throw new Error("WebSocket is not open");
    }
    const payload = typeof data === "string" ? Buffer.from(data, "utf8") : Buffer.from(data);
    this._sendFrame(0x1, payload);
  }

  close(code = 1000, reason = "") {
    if (this._closed || this.readyState >= 2) return;
    this.readyState = 2; // CLOSING
    try {
      const reasonBuf = Buffer.from(String(reason || ""), "utf8");
      const buf = Buffer.allocUnsafe(2 + reasonBuf.length);
      buf.writeUInt16BE(code, 0);
      reasonBuf.copy(buf, 2);
      if (this._socket && !this._socket.destroyed && this._handshakeDone) {
        // Temporarily allow close frame write while CLOSING
        const prev = this.readyState;
        this.readyState = 1;
        this._sendFrame(0x8, buf);
        this.readyState = prev;
      }
    } catch {
      // Ignore write errors during shutdown
    }
    this._closed = true;
    this.readyState = 3;
    if (this._socket && !this._socket.destroyed) {
      this._socket.end();
    }
    this.emit("close", { code, reason });
  }

  terminate() {
    clearTimeout(this._connectTimer);
    if (!this._closed) {
      this._closed = true;
      this.readyState = 3;
      if (this._socket && !this._socket.destroyed) {
        this._socket.destroy();
      }
      this.emit("close", { code: 1006, reason: "" });
    }
  }

  _drainFrames() {
    while (this._frameBuffer.length >= 2) {
      const firstByte = this._frameBuffer[0];
      const secondByte = this._frameBuffer[1];
      const fin = (firstByte & 0x80) !== 0;
      const opcode = firstByte & 0x0f;
      const masked = (secondByte & 0x80) !== 0;
      let payloadLen = secondByte & 0x7f;
      let offset = 2;

      if (payloadLen === 126) {
        if (this._frameBuffer.length < offset + 2) return;
        payloadLen = this._frameBuffer.readUInt16BE(offset);
        offset += 2;
      } else if (payloadLen === 127) {
        if (this._frameBuffer.length < offset + 8) return;
        const bigLen = this._frameBuffer.readBigUInt64BE(offset);
        if (bigLen > BigInt(Number.MAX_SAFE_INTEGER)) {
          this.emit("error", new Error("WebSocket frame exceeds MAX_SAFE_INTEGER"));
          this.terminate();
          return;
        }
        payloadLen = Number(bigLen);
        offset += 8;
      }

      let maskKey = null;
      if (masked) {
        if (this._frameBuffer.length < offset + 4) return;
        maskKey = this._frameBuffer.subarray(offset, offset + 4);
        offset += 4;
      }

      if (this._frameBuffer.length < offset + payloadLen) return;

      const rawPayload = Buffer.from(this._frameBuffer.subarray(offset, offset + payloadLen));
      this._frameBuffer = this._frameBuffer.subarray(offset + payloadLen);

      if (masked && maskKey) {
        for (let i = 0; i < rawPayload.length; i += 1) {
          rawPayload[i] ^= maskKey[i & 3];
        }
      }

      if (opcode === 0x8) {
        // Close frame
        const closeCode = rawPayload.length >= 2 ? rawPayload.readUInt16BE(0) : 1000;
        const closeReason = rawPayload.length > 2 ? rawPayload.subarray(2).toString("utf8") : "";
        this.close(closeCode, closeReason);
        return;
      }

      if (opcode === 0x9) {
        // Ping -> reply with Pong
        this._sendFrame(0xa, rawPayload);
        continue;
      }

      if (opcode === 0xa) {
        // Pong -> ignore
        continue;
      }

      if (opcode === 0x1 || opcode === 0x2) {
        if (fin) {
          this.emit("message", opcode === 0x1 ? rawPayload.toString("utf8") : rawPayload);
        } else {
          this._fragmentOpcode = opcode;
          this._fragments = [rawPayload];
        }
      } else if (opcode === 0x0) {
        this._fragments.push(rawPayload);
        if (fin) {
          const combined = Buffer.concat(this._fragments);
          const msgOpcode = this._fragmentOpcode;
          this._fragments = [];
          this._fragmentOpcode = null;
          this.emit("message", msgOpcode === 0x1 ? combined.toString("utf8") : combined);
        }
      }
    }
  }
}

/**
 * Connect to a WebSocket endpoint using `globalThis.WebSocket` (Node 21+) or
 * `MinimalRfc6455WebSocket` (Node 18.18–20.x fallback).
 *
 * @param {string} wsUrl
 * @param {{ timeoutMs?: number, forceFallback?: boolean }} [opts]
 */
export async function connectWebSocket(wsUrl, opts = {}) {
  const timeoutMs = typeof opts.timeoutMs === "number" && opts.timeoutMs > 0 ? opts.timeoutMs : 10000;
  const useNative = !opts.forceFallback && typeof globalThis.WebSocket === "function";

  if (useNative) {
    return new Promise((resolve, reject) => {
      let settled = false;
      const ws = new globalThis.WebSocket(wsUrl);
      const messageHandlers = new Set();
      const closeHandlers = new Set();
      const errorHandlers = new Set();

      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          try {
            ws.close();
          } catch {
            // Ignore close errors
          }
          reject(
            new FormforgeError(
              `Timed out connecting to CDP WebSocket: ${wsUrl}`,
              "ENVIRONMENT_BLOCKED",
              EXIT_CODES.BLOCKED,
              { wsUrl, timeoutMs },
            ),
          );
        }
      }, timeoutMs);
      if (typeof timer.unref === "function") timer.unref();

      const adapter = {
        transportType: "global-websocket",
        send(text) {
          ws.send(text);
        },
        close() {
          try {
            ws.close();
          } catch {
            // Ignore close errors
          }
        },
        onMessage(fn) {
          messageHandlers.add(fn);
        },
        onClose(fn) {
          closeHandlers.add(fn);
        },
        onError(fn) {
          errorHandlers.add(fn);
        },
      };

      ws.addEventListener("open", () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(adapter);
      });

      ws.addEventListener("message", async (event) => {
        let text;
        if (typeof event.data === "string") {
          text = event.data;
        } else if (event.data instanceof ArrayBuffer) {
          text = Buffer.from(event.data).toString("utf8");
        } else if (event.data && typeof event.data.arrayBuffer === "function") {
          text = Buffer.from(await event.data.arrayBuffer()).toString("utf8");
        } else {
          text = String(event.data ?? "");
        }
        for (const fn of messageHandlers) fn(text);
      });

      ws.addEventListener("close", (event) => {
        clearTimeout(timer);
        if (!settled) {
          settled = true;
          reject(
            new FormforgeError(
              `CDP WebSocket closed before opening: ${wsUrl}`,
              "ENVIRONMENT_BLOCKED",
              EXIT_CODES.BLOCKED,
              { wsUrl, code: event?.code },
            ),
          );
          return;
        }
        for (const fn of closeHandlers) fn(event);
      });

      ws.addEventListener("error", (event) => {
        clearTimeout(timer);
        const err = event?.error instanceof Error ? event.error : new Error(`WebSocket error on ${wsUrl}`);
        if (!settled) {
          settled = true;
          reject(
            new FormforgeError(
              `Failed connecting to CDP WebSocket ${wsUrl}: ${err.message}`,
              "ENVIRONMENT_BLOCKED",
              EXIT_CODES.BLOCKED,
              { wsUrl, cause: err.message },
            ),
          );
          return;
        }
        for (const fn of errorHandlers) fn(err);
      });
    });
  }

  return new Promise((resolve, reject) => {
    let settled = false;
    const ws = new MinimalRfc6455WebSocket(wsUrl, { timeoutMs });
    const messageHandlers = new Set();
    const closeHandlers = new Set();
    const errorHandlers = new Set();

    const adapter = {
      transportType: "rfc6455-net-fallback",
      send(text) {
        ws.send(text);
      },
      close() {
        ws.close();
      },
      onMessage(fn) {
        messageHandlers.add(fn);
      },
      onClose(fn) {
        closeHandlers.add(fn);
      },
      onError(fn) {
        errorHandlers.add(fn);
      },
    };

    ws.on("open", () => {
      if (settled) return;
      settled = true;
      resolve(adapter);
    });

    ws.on("message", (data) => {
      const text = typeof data === "string" ? data : Buffer.from(data).toString("utf8");
      for (const fn of messageHandlers) fn(text);
    });

    ws.on("close", (info) => {
      if (!settled) {
        settled = true;
        reject(
          new FormforgeError(
            `CDP WebSocket closed before opening: ${wsUrl}`,
            "ENVIRONMENT_BLOCKED",
            EXIT_CODES.BLOCKED,
            { wsUrl, code: info?.code },
          ),
        );
        return;
      }
      for (const fn of closeHandlers) fn(info);
    });

    ws.on("error", (err) => {
      if (!settled) {
        settled = true;
        reject(
          new FormforgeError(
            `Failed connecting to CDP WebSocket ${wsUrl}: ${err.message}`,
            "ENVIRONMENT_BLOCKED",
            EXIT_CODES.BLOCKED,
            { wsUrl, cause: err.message },
          ),
        );
        return;
      }
      for (const fn of errorHandlers) fn(err);
    });
  });
}

/**
 * Resolve an HTTP or WS `--cdp-url` into a `ws://` / `wss://` WebSocket debugger URL.
 * When given an `http://` or `https://` URL, fetches `/json/version` to discover `webSocketDebuggerUrl`.
 *
 * @param {string} cdpUrl
 * @param {{ timeoutMs?: number }} [opts]
 * @returns {Promise<string>}
 */
export async function resolveCdpWebSocketUrl(cdpUrl, opts = {}) {
  if (typeof cdpUrl !== "string" || cdpUrl.trim().length === 0) {
    throw badArgs("CDP URL must be a non-empty string", { cdpUrl });
  }
  const trimmed = cdpUrl.trim();
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch (err) {
    throw badArgs(`Invalid --cdp-url: ${trimmed}`, {
      cdpUrl: trimmed,
      cause: err instanceof Error ? err.message : String(err),
    });
  }

  if (parsed.protocol === "ws:" || parsed.protocol === "wss:") {
    return parsed.href;
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw badArgs(`Unsupported --cdp-url scheme "${parsed.protocol}" (expected ws://, wss://, http://, or https://)`, {
      cdpUrl: trimmed,
    });
  }

  const versionUrl = new URL("/json/version", parsed.origin);
  const timeoutMs = typeof opts.timeoutMs === "number" && opts.timeoutMs > 0 ? opts.timeoutMs : 5000;
  const requester = versionUrl.protocol === "https:" ? https : http;

  const body = await new Promise((resolve, reject) => {
    const req = requester.get(versionUrl, { timeout: timeoutMs }, (res) => {
      if (res.statusCode && res.statusCode >= 400) {
        res.resume();
        reject(
          new FormforgeError(
            `CDP /json/version endpoint returned HTTP ${res.statusCode}`,
            "ENVIRONMENT_BLOCKED",
            EXIT_CODES.BLOCKED,
            { url: versionUrl.href, statusCode: res.statusCode },
          ),
        );
        return;
      }
      const chunks = [];
      res.on("data", (c) => chunks.push(c));
      res.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    });

    req.on("timeout", () => {
      req.destroy();
      reject(
        new FormforgeError(
          `Timed out resolving CDP endpoint ${versionUrl.href}`,
          "ENVIRONMENT_BLOCKED",
          EXIT_CODES.BLOCKED,
          { url: versionUrl.href, timeoutMs },
        ),
      );
    });

    req.on("error", (err) => {
      reject(
        new FormforgeError(
          `Unable to reach CDP endpoint ${versionUrl.href}: ${err.message}`,
          "ENVIRONMENT_BLOCKED",
          EXIT_CODES.BLOCKED,
          { url: versionUrl.href, cause: err.message },
        ),
      );
    });
  });

  let info;
  try {
    info = JSON.parse(body);
  } catch (err) {
    throw new FormforgeError(
      `Invalid JSON from CDP /json/version at ${versionUrl.href}`,
      "ENVIRONMENT_BLOCKED",
      EXIT_CODES.BLOCKED,
      { url: versionUrl.href, cause: err instanceof Error ? err.message : String(err) },
    );
  }

  if (!info || typeof info.webSocketDebuggerUrl !== "string" || !info.webSocketDebuggerUrl.startsWith("ws")) {
    throw new FormforgeError(
      `CDP /json/version did not provide a valid webSocketDebuggerUrl`,
      "ENVIRONMENT_BLOCKED",
      EXIT_CODES.BLOCKED,
      { url: versionUrl.href, info },
    );
  }

  return info.webSocketDebuggerUrl;
}

/**
 * Create a lightweight multiplexed CDP JSON-RPC client over a WebSocket connection.
 *
 * @param {string} wsUrl
 * @param {{ timeoutMs?: number, forceFallback?: boolean }} [opts]
 */
export async function createCdpClient(wsUrl, opts = {}) {
  const ws = await connectWebSocket(wsUrl, opts);
  let nextId = 1;
  let closed = false;
  const pending = new Map();
  const globalListeners = new Map();
  const sessionListeners = new Map();

  const rejectAllPending = (reason) => {
    for (const [id, entry] of pending.entries()) {
      clearTimeout(entry.timer);
      pending.delete(id);
      entry.reject(new Error(reason));
    }
  };

  ws.onMessage((raw) => {
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }

    if (typeof msg.id === "number") {
      const entry = pending.get(msg.id);
      if (!entry) return;
      clearTimeout(entry.timer);
      pending.delete(msg.id);
      if (msg.error) {
        const err = new Error(`CDP ${entry.method} failed: ${msg.error.message || JSON.stringify(msg.error)}`);
        err.cdpCode = msg.error.code;
        err.cdpMethod = entry.method;
        entry.reject(err);
      } else {
        entry.resolve(msg.result ?? {});
      }
      return;
    }

    if (typeof msg.method === "string") {
      const sid = msg.sessionId || "__root__";
      const sMap = sessionListeners.get(sid);
      if (sMap) {
        const handlers = sMap.get(msg.method);
        if (handlers) {
          for (const h of [...handlers]) {
            try {
              h(msg.params ?? {}, msg.sessionId);
            } catch {
              // Isolate listener errors
            }
          }
        }
      }
      const gHandlers = globalListeners.get(msg.method);
      if (gHandlers) {
        for (const h of [...gHandlers]) {
          try {
            h(msg.params ?? {}, msg.sessionId);
          } catch {
            // Isolate listener errors
          }
        }
      }
    }
  });

  ws.onClose(() => {
    closed = true;
    rejectAllPending("CDP WebSocket closed");
  });

  ws.onError((err) => {
    rejectAllPending(`CDP WebSocket error: ${err?.message || String(err)}`);
  });

  return {
    transportType: ws.transportType,
    wsUrl,
    isClosed() {
      return closed;
    },
    send(method, params = {}, sessionId = undefined, timeoutMs = DEFAULT_TIMEOUT_MS) {
      if (closed) {
        return Promise.reject(new Error(`CDP client is closed (cannot send ${method})`));
      }
      const id = nextId;
      nextId += 1;
      const payload = { id, method, params };
      if (sessionId) {
        payload.sessionId = sessionId;
      }

      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          pending.delete(id);
          reject(new Error(`CDP ${method} timed out after ${timeoutMs}ms`));
        }, timeoutMs);
        if (typeof timer.unref === "function") timer.unref();

        pending.set(id, { method, resolve, reject, timer });
        try {
          ws.send(JSON.stringify(payload));
        } catch (err) {
          clearTimeout(timer);
          pending.delete(id);
          reject(err);
        }
      });
    },
    on(method, handler) {
      if (!globalListeners.has(method)) globalListeners.set(method, new Set());
      globalListeners.get(method).add(handler);
    },
    off(method, handler) {
      globalListeners.get(method)?.delete(handler);
    },
    onSession(sessionId, method, handler) {
      const sid = sessionId || "__root__";
      if (!sessionListeners.has(sid)) sessionListeners.set(sid, new Map());
      const sMap = sessionListeners.get(sid);
      if (!sMap.has(method)) sMap.set(method, new Set());
      sMap.get(method).add(handler);
    },
    offSession(sessionId, method, handler) {
      const sid = sessionId || "__root__";
      const sMap = sessionListeners.get(sid);
      if (!sMap) return;
      if (!method) {
        sessionListeners.delete(sid);
        return;
      }
      if (!handler) {
        sMap.delete(method);
        return;
      }
      sMap.get(method)?.delete(handler);
    },
    close() {
      if (closed) return;
      closed = true;
      rejectAllPending("CDP client closed");
      ws.close();
    },
  };
}

/**
 * Spawn Chromium detected via `env-check.mjs` with isolated `--user-data-dir` and
 * `--remote-debugging-port=0`, returning the parsed DevTools WebSocket URL and cleanup handler.
 *
 * @param {{
 *   executablePath?: string | null,
 *   env?: Record<string, string | undefined>,
 *   platform?: string,
 *   timeoutMs?: number,
 *   userDataDir?: string,
 *   extraArgs?: string[],
 * }} [opts]
 */
export async function launchChromiumCdp(opts = {}) {
  const env = opts.env ?? process.env;
  const platform = opts.platform ?? process.platform;
  const timeoutMs = typeof opts.timeoutMs === "number" && opts.timeoutMs > 0 ? opts.timeoutMs : DEFAULT_TIMEOUT_MS;

  let executablePath = typeof opts.executablePath === "string" && opts.executablePath.trim().length > 0
    ? opts.executablePath.trim()
    : null;
  let browserDetection = null;

  if (!executablePath) {
    const warnings = [];
    browserDetection = detectBrowser({ env, platform, warnings });
    if (
      browserDetection.executablePath &&
      (browserDetection.status === "FOUND_BUT_UNVERIFIED" || browserDetection.status === "AVAILABLE")
    ) {
      executablePath = browserDetection.executablePath;
    }
  }

  if (!executablePath) {
    throw new FormforgeError(
      "No Chromium/Chrome executable found for live browser verification",
      "ENVIRONMENT_BLOCKED",
      EXIT_CODES.BLOCKED,
      {
        browserStatus: browserDetection?.status || "NOT_FOUND",
        checkedSources: browserDetection?.checkedSources || ["CHROME_PATH", "platform-paths", "playwright-cache"],
      },
    );
  }

  const ownsProfileDir = !opts.userDataDir;
  const profileDir = opts.userDataDir || fs.mkdtempSync(path.join(os.tmpdir(), "formforge-cdp-"));

  const args = [
    "--headless=new",
    "--disable-gpu",
    "--no-sandbox",
    "--remote-debugging-port=0",
    `--user-data-dir=${profileDir}`,
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-background-networking",
    "--disable-default-apps",
    "--mute-audio",
    ...(Array.isArray(opts.extraArgs) ? opts.extraArgs : []),
    "about:blank",
  ];

  const child = spawn(executablePath, args, {
    stdio: ["ignore", "pipe", "pipe"],
    env,
  });

  let cleaned = false;
  const syncKillChild = () => {
    if (child.exitCode === null && child.signalCode === null) {
      try {
        child.kill("SIGTERM");
      } catch {
        // Best-effort shutdown on parent exit
      }
      try {
        child.kill("SIGKILL");
      } catch {
        // Ignore if already exited
      }
    }
  };
  process.once("exit", syncKillChild);

  const cleanup = async () => {
    if (cleaned) return;
    cleaned = true;
    process.removeListener("exit", syncKillChild);

    if (child.exitCode === null && child.signalCode === null) {
      await new Promise((resolve) => {
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          clearTimeout(killTimer);
          resolve();
        };
        const killTimer = setTimeout(() => {
          try {
            child.kill("SIGKILL");
          } catch {
            // Ignore kill errors
          }
          setTimeout(finish, 150);
        }, 1200);
        if (typeof killTimer.unref === "function") killTimer.unref();

        child.once("exit", finish);
        try {
          child.kill("SIGTERM");
        } catch {
          finish();
        }
      });
    }

    if (ownsProfileDir) {
      try {
        fs.rmSync(profileDir, { recursive: true, force: true });
      } catch {
        // Best-effort profile cleanup
      }
    }
  };

  let outputTail = "";
  const appendOutput = (chunk) => {
    outputTail += chunk.toString("utf8");
    if (outputTail.length > 8192) {
      outputTail = outputTail.slice(-8192);
    }
  };

  const wsUrl = await new Promise((resolve, reject) => {
    let settled = false;

    const fail = async (message, details = {}) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      await cleanup();
      reject(
        new FormforgeError(message, "ENVIRONMENT_BLOCKED", EXIT_CODES.BLOCKED, {
          executablePath,
          ...details,
        }),
      );
    };

    const timer = setTimeout(() => {
      fail(`Timed out waiting for Chromium DevTools endpoint after ${timeoutMs}ms`, {
        stderrTail: outputTail.slice(-1000),
      });
    }, timeoutMs);
    if (typeof timer.unref === "function") timer.unref();

    const inspectChunk = (chunk) => {
      appendOutput(chunk);
      const match = outputTail.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (match && !settled) {
        settled = true;
        clearTimeout(timer);
        resolve(match[1]);
      }
    };

    child.stderr?.on("data", inspectChunk);
    child.stdout?.on("data", inspectChunk);

    child.once("error", (err) => {
      fail(`Failed to spawn Chromium (${executablePath}): ${err.message}`, {
        cause: err.message,
      });
    });

    child.once("exit", (code, signal) => {
      if (!settled) {
        fail(`Chromium exited before exposing DevTools endpoint (code=${code}, signal=${signal})`, {
          code,
          signal,
          stderrTail: outputTail.slice(-1000),
        });
      }
    });
  });

  return {
    wsUrl,
    executablePath,
    userDataDir: profileDir,
    process: child,
    cleanup,
  };
}

/**
 * Attempt to lazily resolve `playwright-core` or `playwright` without eagerly importing either.
 *
 * @param {{ projectDir?: string }} [opts]
 * @returns {{ packageName: string, resolvedPath: string } | null}
 */
export function tryResolvePlaywright(opts = {}) {
  const projectDir = typeof opts.projectDir === "string" && opts.projectDir.trim()
    ? opts.projectDir
    : process.cwd();

  const anchors = [path.join(path.resolve(projectDir), "package.json"), import.meta.url];
  for (const anchor of anchors) {
    let req;
    try {
      req = createRequire(anchor);
    } catch {
      continue;
    }
    for (const pkgName of ["playwright-core", "playwright"]) {
      try {
        const resolvedPath = req.resolve(pkgName);
        return { packageName: pkgName, resolvedPath };
      } catch {
        // Not resolvable from this anchor
      }
    }
  }
  return null;
}

/**
 * Normalize an origin string for first-party vs third-party network comparison.
 *
 * @param {string | null | undefined} rawUrl
 * @returns {{ valid: boolean, scheme: string | null, origin: string | null }}
 */
function parseUrlOrigin(rawUrl) {
  if (typeof rawUrl !== "string" || rawUrl.trim().length === 0) {
    return { valid: false, scheme: null, origin: null };
  }
  try {
    const parsed = new URL(rawUrl);
    const scheme = parsed.protocol.replace(/:$/, "").toLowerCase();
    if (scheme === "data" || scheme === "blob" || scheme === "about") {
      return { valid: true, scheme, origin: scheme };
    }
    if (scheme === "file") {
      return { valid: true, scheme, origin: "file://" };
    }
    return { valid: true, scheme, origin: parsed.origin };
  } catch {
    return { valid: false, scheme: null, origin: null };
  }
}

function isOptionalFirstPartyUrl(urlStr, resourceType) {
  if (OPTIONAL_FIRST_PARTY_TYPES.has(resourceType)) return true;
  if (typeof urlStr !== "string") return false;
  let pathname = "";
  try {
    pathname = new URL(urlStr).pathname.toLowerCase();
  } catch {
    pathname = urlStr.toLowerCase();
  }
  if (
    pathname.endsWith("/favicon.ico") ||
    pathname.endsWith("/favicon.svg") ||
    pathname.endsWith("/favicon.png") ||
    /\/apple-touch-icon[^/]*\.png$/i.test(pathname) ||
    pathname.endsWith(".map")
  ) {
    return true;
  }
  if (resourceType === "Media" || resourceType === "Other") {
    if (/(?:analytics|telemetry|metrics|beacon)/i.test(pathname)) {
      return true;
    }
  }
  return false;
}

/**
 * Classify a single CDP/Playwright network entry into one of 4 canonical tiers:
 * `first-party-required`, `first-party-optional`, `third-party`, `benign-aborted`.
 *
 * @param {Record<string, any>} entry
 * @param {string | null | undefined} [pageUrl]
 * @returns {Record<string, any>}
 */
export function classifyNetworkEntry(entry, pageUrl = null) {
  const url = String(entry?.url || "");
  const resourceType = String(entry?.resourceType || entry?.type || "Other");
  const status = typeof entry?.status === "number" ? entry.status : null;
  const errorText = typeof entry?.errorText === "string" ? entry.errorText : null;
  const canceled = Boolean(entry?.canceled);

  const pageOriginInfo = parseUrlOrigin(pageUrl);
  const reqOriginInfo = parseUrlOrigin(url);

  let isFirstParty = true;
  if (reqOriginInfo.scheme === "data" || reqOriginInfo.scheme === "blob" || reqOriginInfo.scheme === "about") {
    isFirstParty = true;
  } else if (pageOriginInfo.valid && reqOriginInfo.valid) {
    isFirstParty = pageOriginInfo.origin === reqOriginInfo.origin;
  }

  let tier;
  const hasHttpErrorStatus = status !== null && status >= 400;
  if (!hasHttpErrorStatus && (canceled || errorText === "net::ERR_ABORTED")) {
    tier = NETWORK_TIERS.BENIGN_ABORTED;
  } else if (!isFirstParty) {
    tier = NETWORK_TIERS.THIRD_PARTY;
  } else if (entry?.optional === true || isOptionalFirstPartyUrl(url, resourceType)) {
    tier = NETWORK_TIERS.FIRST_PARTY_OPTIONAL;
  } else {
    tier = NETWORK_TIERS.FIRST_PARTY_REQUIRED;
  }

  const failed =
    tier !== NETWORK_TIERS.BENIGN_ABORTED &&
    (Boolean(entry?.failed) || (status !== null && status >= 400));

  const blockingFailure = tier === NETWORK_TIERS.FIRST_PARTY_REQUIRED && failed;

  return {
    requestId: entry?.requestId ?? null,
    url,
    method: entry?.method || "GET",
    resourceType,
    status,
    statusText: entry?.statusText ?? null,
    mimeType: entry?.mimeType ?? null,
    failed,
    canceled,
    errorText,
    blockedReason: entry?.blockedReason ?? null,
    timestamp: entry?.timestamp ?? null,
    origin: reqOriginInfo.origin,
    isFirstParty,
    tier,
    blockingFailure,
  };
}

/**
 * Summarize classified network entries across the 4 canonical network tiers.
 *
 * @param {Array<Record<string, any>>} entries
 * @param {string | null | undefined} [pageUrl]
 */
export function summarizeNetworkEntries(entries = [], pageUrl = null) {
  const countsByTier = {
    [NETWORK_TIERS.FIRST_PARTY_REQUIRED]: 0,
    [NETWORK_TIERS.FIRST_PARTY_OPTIONAL]: 0,
    [NETWORK_TIERS.THIRD_PARTY]: 0,
    [NETWORK_TIERS.BENIGN_ABORTED]: 0,
  };
  const failuresByTier = {
    [NETWORK_TIERS.FIRST_PARTY_REQUIRED]: 0,
    [NETWORK_TIERS.FIRST_PARTY_OPTIONAL]: 0,
    [NETWORK_TIERS.THIRD_PARTY]: 0,
    [NETWORK_TIERS.BENIGN_ABORTED]: 0,
  };

  const classified = [];
  const blockingFailures = [];

  for (const raw of entries) {
    const item = classifyNetworkEntry(raw, pageUrl);
    classified.push(item);
    countsByTier[item.tier] += 1;
    if (item.failed) {
      failuresByTier[item.tier] += 1;
    }
    if (item.blockingFailure) {
      blockingFailures.push(item);
    }
  }

  return {
    total: classified.length,
    countsByTier,
    failuresByTier,
    blockingFailures,
    entries: classified,
  };
}

/**
 * Format a CDP RemoteObject into a human-readable string.
 * @param {Record<string, any>} remoteObj
 * @returns {string}
 */
function formatRemoteObject(remoteObj) {
  if (!remoteObj || typeof remoteObj !== "object") return String(remoteObj ?? "");
  if (Object.prototype.hasOwnProperty.call(remoteObj, "value")) {
    if (typeof remoteObj.value === "string") return remoteObj.value;
    try {
      return JSON.stringify(remoteObj.value);
    } catch {
      return String(remoteObj.value);
    }
  }
  if (typeof remoteObj.description === "string" && remoteObj.description.length > 0) {
    return remoteObj.description;
  }
  if (typeof remoteObj.unserializableValue === "string") {
    return remoteObj.unserializableValue;
  }
  return `[${remoteObj.type || "object"}]`;
}

/**
 * Classify a single console or runtime exception entry into one of 5 canonical tiers:
 * `BLOCKING_ERROR`, `FUNCTIONAL_ERROR`, `RELEVANT_WARNING`, `INFORMATIONAL`, `EXPECTED_OR_BENIGN`.
 *
 * @param {Record<string, any>} entry
 * @returns {Record<string, any>}
 */
export function classifyConsoleEntry(entry) {
  const source = entry?.source === "exception" ? "exception" : "console";
  const level = String(entry?.level || entry?.type || (source === "exception" ? "error" : "log")).toLowerCase();
  const text = String(entry?.text ?? "").trim();
  const url = typeof entry?.url === "string" ? entry.url : null;

  let tier;
  if (entry?.benign === true || BENIGN_CONSOLE_PATTERNS.some((re) => re.test(text))) {
    tier = CONSOLE_TIERS.EXPECTED_OR_BENIGN;
  } else if (source === "exception" || BLOCKING_CONSOLE_PATTERNS.some((re) => re.test(text))) {
    tier = CONSOLE_TIERS.BLOCKING_ERROR;
  } else if (level === "error" || level === "assert") {
    tier = CONSOLE_TIERS.FUNCTIONAL_ERROR;
  } else if (level === "warning" || level === "warn") {
    tier = CONSOLE_TIERS.RELEVANT_WARNING;
  } else {
    tier = CONSOLE_TIERS.INFORMATIONAL;
  }

  return {
    source,
    level,
    text,
    url,
    lineNumber: typeof entry?.lineNumber === "number" ? entry.lineNumber : null,
    columnNumber: typeof entry?.columnNumber === "number" ? entry.columnNumber : null,
    timestamp: entry?.timestamp ?? null,
    tier,
  };
}

/**
 * Normalize a console message for deduplication.
 * @param {string} text
 * @returns {string}
 */
function normalizeConsoleKeyText(text) {
  return String(text || "")
    .replace(/\s+/g, " ")
    .replace(/:\d+:\d+/g, ":<line>:<col>")
    .replace(/\b\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z\b/g, "<iso-ts>")
    .trim();
}

/**
 * Classify and deduplicate console/exception entries across the 5 canonical tiers.
 *
 * @param {Array<Record<string, any>>} entries
 */
export function classifyConsoleEntries(entries = []) {
  const countsByTier = {
    [CONSOLE_TIERS.BLOCKING_ERROR]: 0,
    [CONSOLE_TIERS.FUNCTIONAL_ERROR]: 0,
    [CONSOLE_TIERS.RELEVANT_WARNING]: 0,
    [CONSOLE_TIERS.INFORMATIONAL]: 0,
    [CONSOLE_TIERS.EXPECTED_OR_BENIGN]: 0,
  };
  const rawCountsByTier = { ...countsByTier };

  const dedupMap = new Map();

  for (const raw of entries) {
    const classified = classifyConsoleEntry(raw);
    rawCountsByTier[classified.tier] += 1;

    const key = `${classified.tier}|${classified.level}|${normalizeConsoleKeyText(classified.text)}|${classified.url || ""}`;
    const existing = dedupMap.get(key);
    if (existing) {
      existing.count += 1;
      existing.lastSeenAt = classified.timestamp ?? existing.lastSeenAt;
    } else {
      countsByTier[classified.tier] += 1;
      dedupMap.set(key, {
        ...classified,
        count: 1,
        firstSeenAt: classified.timestamp ?? null,
        lastSeenAt: classified.timestamp ?? null,
      });
    }
  }

  const deduplicated = Array.from(dedupMap.values());
  return {
    totalRaw: entries.length,
    totalUnique: deduplicated.length,
    countsByTier,
    rawCountsByTier,
    blockingCount: countsByTier[CONSOLE_TIERS.BLOCKING_ERROR],
    functionalCount: countsByTier[CONSOLE_TIERS.FUNCTIONAL_ERROR],
    blockingErrors: deduplicated.filter((e) => e.tier === CONSOLE_TIERS.BLOCKING_ERROR),
    entries: deduplicated,
  };
}

/**
 * Map a key name to CDP `Input.dispatchKeyEvent` parameters.
 * @param {string} key
 */
function resolveKeySpec(key) {
  const special = {
    Enter: { key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, text: "\r" },
    Tab: { key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 },
    Escape: { key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 },
    Backspace: { key: "Backspace", code: "Backspace", windowsVirtualKeyCode: 8 },
    Delete: { key: "Delete", code: "Delete", windowsVirtualKeyCode: 46 },
    Space: { key: " ", code: "Space", windowsVirtualKeyCode: 32, text: " " },
    " ": { key: " ", code: "Space", windowsVirtualKeyCode: 32, text: " " },
    ArrowUp: { key: "ArrowUp", code: "ArrowUp", windowsVirtualKeyCode: 38 },
    ArrowDown: { key: "ArrowDown", code: "ArrowDown", windowsVirtualKeyCode: 40 },
    ArrowLeft: { key: "ArrowLeft", code: "ArrowLeft", windowsVirtualKeyCode: 37 },
    ArrowRight: { key: "ArrowRight", code: "ArrowRight", windowsVirtualKeyCode: 39 },
    Home: { key: "Home", code: "Home", windowsVirtualKeyCode: 36 },
    End: { key: "End", code: "End", windowsVirtualKeyCode: 35 },
    PageUp: { key: "PageUp", code: "PageUp", windowsVirtualKeyCode: 33 },
    PageDown: { key: "PageDown", code: "PageDown", windowsVirtualKeyCode: 34 },
  };
  if (Object.prototype.hasOwnProperty.call(special, key)) {
    return special[key];
  }
  if (typeof key === "string" && key.length === 1) {
    const upper = key.toUpperCase();
    const charCode = upper.charCodeAt(0);
    const code = /^[A-Z]$/.test(upper)
      ? `Key${upper}`
      : /^[0-9]$/.test(upper)
        ? `Digit${upper}`
        : key;
    return { key, code, windowsVirtualKeyCode: charCode, text: key };
  }
  return { key: String(key), code: String(key), windowsVirtualKeyCode: 0 };
}

/**
 * Create a canonical Page Handle backed by a CDP target/session.
 *
 * @param {ReturnType<typeof createCdpClient> extends Promise<infer T> ? T : never} client
 * @param {{ targetId: string | null, sessionId: string | undefined, closeTargetOnClose: boolean }} targetInfo
 */
async function createCdpPageHandle(client, { targetId, sessionId, closeTargetOnClose }) {
  let currentUrl = "about:blank";
  let closed = false;

  const networkById = new Map();
  const networkRecords = [];
  const consoleRecords = [];

  const handleRequestWillBeSent = (params) => {
    if (params.redirectResponse && params.requestId) {
      const prev = networkById.get(params.requestId);
      if (prev) {
        prev.status = params.redirectResponse.status;
        prev.statusText = params.redirectResponse.statusText;
        prev.mimeType = params.redirectResponse.mimeType;
      }
    }
    const record = {
      requestId: params.requestId,
      url: params.request?.url || "",
      method: params.request?.method || "GET",
      resourceType: params.type || "Other",
      status: null,
      statusText: null,
      mimeType: null,
      failed: false,
      canceled: false,
      errorText: null,
      blockedReason: null,
      timestamp: params.wallTime ? params.wallTime * 1000 : Date.now(),
    };
    networkById.set(params.requestId, record);
    networkRecords.push(record);
  };

  const handleResponseReceived = (params) => {
    const existing = networkById.get(params.requestId);
    if (existing) {
      existing.url = params.response?.url || existing.url;
      existing.status = typeof params.response?.status === "number" ? params.response.status : existing.status;
      existing.statusText = params.response?.statusText ?? existing.statusText;
      existing.mimeType = params.response?.mimeType ?? existing.mimeType;
      if (params.type) existing.resourceType = params.type;
    } else {
      const record = {
        requestId: params.requestId,
        url: params.response?.url || "",
        method: "GET",
        resourceType: params.type || "Other",
        status: typeof params.response?.status === "number" ? params.response.status : null,
        statusText: params.response?.statusText ?? null,
        mimeType: params.response?.mimeType ?? null,
        failed: false,
        canceled: false,
        errorText: null,
        blockedReason: null,
        timestamp: Date.now(),
      };
      networkById.set(params.requestId, record);
      networkRecords.push(record);
    }
  };

  const handleLoadingFailed = (params) => {
    const existing = networkById.get(params.requestId);
    if (existing) {
      existing.failed = true;
      existing.canceled = Boolean(params.canceled);
      existing.errorText = params.errorText ?? null;
      existing.blockedReason = params.blockedReason ?? null;
      if (params.type) existing.resourceType = params.type;
    } else {
      const record = {
        requestId: params.requestId,
        url: "",
        method: "GET",
        resourceType: params.type || "Other",
        status: null,
        statusText: null,
        mimeType: null,
        failed: true,
        canceled: Boolean(params.canceled),
        errorText: params.errorText ?? null,
        blockedReason: params.blockedReason ?? null,
        timestamp: Date.now(),
      };
      networkById.set(params.requestId, record);
      networkRecords.push(record);
    }
  };

  const handleConsoleApi = (params) => {
    const args = Array.isArray(params.args) ? params.args : [];
    const text = args.map(formatRemoteObject).join(" ");
    const frame = params.stackTrace?.callFrames?.[0];
    consoleRecords.push({
      source: "console",
      level: params.type || "log",
      text,
      url: frame?.url || null,
      lineNumber: typeof frame?.lineNumber === "number" ? frame.lineNumber + 1 : null,
      columnNumber: typeof frame?.columnNumber === "number" ? frame.columnNumber + 1 : null,
      timestamp: typeof params.timestamp === "number" ? params.timestamp : Date.now(),
    });
  };

  const handleExceptionThrown = (params) => {
    const details = params.exceptionDetails || {};
    const text =
      details.exception?.description ||
      details.exception?.value ||
      details.text ||
      "Uncaught exception";
    consoleRecords.push({
      source: "exception",
      level: "error",
      text: String(text),
      url: details.url || null,
      lineNumber: typeof details.lineNumber === "number" ? details.lineNumber + 1 : null,
      columnNumber: typeof details.columnNumber === "number" ? details.columnNumber + 1 : null,
      timestamp: typeof params.timestamp === "number" ? params.timestamp : Date.now(),
    });
  };

  const handleFrameNavigated = (params) => {
    if (params.frame && !params.frame.parentId && typeof params.frame.url === "string") {
      currentUrl = params.frame.url;
    }
  };

  const handleNavigatedWithinDocument = (params) => {
    if (typeof params.url === "string") {
      currentUrl = params.url;
    }
  };

  client.onSession(sessionId, "Network.requestWillBeSent", handleRequestWillBeSent);
  client.onSession(sessionId, "Network.responseReceived", handleResponseReceived);
  client.onSession(sessionId, "Network.loadingFailed", handleLoadingFailed);
  client.onSession(sessionId, "Runtime.consoleAPICalled", handleConsoleApi);
  client.onSession(sessionId, "Runtime.exceptionThrown", handleExceptionThrown);
  client.onSession(sessionId, "Page.frameNavigated", handleFrameNavigated);
  client.onSession(sessionId, "Page.navigatedWithinDocument", handleNavigatedWithinDocument);

  await client.send("Page.enable", {}, sessionId);
  await client.send("Runtime.enable", {}, sessionId);
  await client.send("Network.enable", {}, sessionId);

  const sendCdp = async (method, params = {}, timeoutMs = DEFAULT_TIMEOUT_MS) => {
    if (closed) {
      throw new Error("Page handle is closed");
    }
    return client.send(method, params, sessionId, timeoutMs);
  };

  const evaluate = async (fnOrExpression, arg) => {
    let expression;
    if (typeof fnOrExpression === "function") {
      const fnStr = fnOrExpression.toString();
      expression = arg === undefined ? `(${fnStr})()` : `(${fnStr})(${JSON.stringify(arg)})`;
    } else if (typeof fnOrExpression === "string") {
      expression = fnOrExpression;
    } else {
      throw badArgs("evaluate() requires a function or JavaScript expression string");
    }

    const res = await sendCdp("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });

    if (res.exceptionDetails) {
      const msg =
        res.exceptionDetails.exception?.description ||
        res.exceptionDetails.text ||
        "Evaluation threw an exception";
      throw new Error(msg);
    }

    return res.result?.value;
  };

  const navigate = async (targetUrl, { timeoutMs = DEFAULT_TIMEOUT_MS } = {}) => {
    if (typeof targetUrl !== "string" || targetUrl.trim().length === 0) {
      throw badArgs("navigate() requires a non-empty URL string", { url: targetUrl });
    }

    let loadWaitTimer = null;
    let loadResolve;
    let loadReject;
    const loadPromise = new Promise((resolve, reject) => {
      loadResolve = resolve;
      loadReject = reject;
    });
    // Prevent unhandled-rejection crash if timeout fires while sendCdp("Page.navigate") is still awaiting.
    loadPromise.catch(() => {});

    const onLoad = () => {
      cleanupLoadWaiters();
      loadResolve();
    };
    const onWithinDoc = () => {
      cleanupLoadWaiters();
      loadResolve();
    };

    const cleanupLoadWaiters = () => {
      clearTimeout(loadWaitTimer);
      client.offSession(sessionId, "Page.loadEventFired", onLoad);
      client.offSession(sessionId, "Page.navigatedWithinDocument", onWithinDoc);
    };

    client.onSession(sessionId, "Page.loadEventFired", onLoad);
    client.onSession(sessionId, "Page.navigatedWithinDocument", onWithinDoc);

    loadWaitTimer = setTimeout(() => {
      cleanupLoadWaiters();
      loadReject(new Error(`Navigation to ${targetUrl} timed out after ${timeoutMs}ms`));
    }, timeoutMs);
    if (typeof loadWaitTimer.unref === "function") loadWaitTimer.unref();

    let navRes;
    try {
      navRes = await sendCdp("Page.navigate", { url: targetUrl }, timeoutMs);
    } catch (err) {
      cleanupLoadWaiters();
      throw err;
    }

    if (navRes?.errorText) {
      cleanupLoadWaiters();
      throw new Error(`Navigation to ${targetUrl} failed: ${navRes.errorText}`);
    }

    if (!navRes?.loaderId) {
      // Same-document (e.g., hash) navigation does not always fire loadEventFired
      cleanupLoadWaiters();
    } else {
      await loadPromise;
    }

    try {
      const href = await evaluate(() => window.location.href);
      if (typeof href === "string" && href.length > 0) {
        currentUrl = href;
      }
    } catch {
      currentUrl = targetUrl;
    }

    return {
      url: currentUrl,
      frameId: navRes?.frameId ?? null,
      loaderId: navRes?.loaderId ?? null,
    };
  };

  const setViewport = async ({ width, height, deviceScaleFactor = 1, mobile = false } = {}) => {
    if (!Number.isFinite(width) || width <= 0 || !Number.isFinite(height) || height <= 0) {
      throw badArgs("setViewport() requires positive finite width and height", { width, height });
    }
    const dpr = Number.isFinite(deviceScaleFactor) && deviceScaleFactor > 0 ? deviceScaleFactor : 1;
    await sendCdp("Emulation.setDeviceMetricsOverride", {
      width: Math.round(width),
      height: Math.round(height),
      deviceScaleFactor: dpr,
      mobile: Boolean(mobile),
    });
  };

  const captureScreenshot = async (outputPath, { fullPage = false } = {}) => {
    if (typeof outputPath !== "string" || outputPath.trim().length === 0) {
      throw badArgs("captureScreenshot() requires a non-empty outputPath", { outputPath });
    }
    const safeOut = assertNotInSkillRoot(outputPath);

    const params = {
      format: "png",
      fromSurface: true,
    };

    if (fullPage) {
      const metrics = await sendCdp("Page.getLayoutMetrics", {});
      const size = metrics?.cssContentSize || metrics?.contentSize;
      params.captureBeyondViewport = true;
      if (size && size.width > 0 && size.height > 0) {
        params.clip = {
          x: 0,
          y: 0,
          width: Math.ceil(size.width),
          height: Math.ceil(size.height),
          scale: 1,
        };
      }
    }

    const res = await sendCdp("Page.captureScreenshot", params, 30000);
    const buffer = Buffer.from(res.data || "", "base64");
    fs.mkdirSync(path.dirname(safeOut), { recursive: true });
    fs.writeFileSync(safeOut, buffer);
    return { path: safeOut, bytes: buffer.length };
  };

  const setReducedMotion = async (enabled) => {
    await sendCdp("Emulation.setEmulatedMedia", {
      features: [
        {
          name: "prefers-reduced-motion",
          value: enabled ? "reduce" : "no-preference",
        },
      ],
    });
  };

  const clickSelector = async (selector) => {
    const info = await evaluate((sel) => {
      const el = document.querySelector(sel);
      if (!el) return { found: false };
      if (typeof el.scrollIntoView === "function") {
        el.scrollIntoView({ block: "center", inline: "center", behavior: "instant" });
      }
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        return {
          found: true,
          clickablePoint: {
            x: rect.left + rect.width / 2,
            y: rect.top + rect.height / 2,
          },
        };
      }
      if (typeof el.click === "function") {
        el.click();
        return { found: true, fallbackClicked: true };
      }
      return { found: true, fallbackClicked: false };
    }, selector);

    if (!info?.found) {
      throw new Error(`Selector not found for clickSelector: ${selector}`);
    }

    if (info.clickablePoint) {
      const { x, y } = info.clickablePoint;
      await sendCdp("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
      await sendCdp("Input.dispatchMouseEvent", {
        type: "mousePressed",
        x,
        y,
        button: "left",
        clickCount: 1,
      });
      await sendCdp("Input.dispatchMouseEvent", {
        type: "mouseReleased",
        x,
        y,
        button: "left",
        clickCount: 1,
      });
    }
  };

  const fillSelector = async (selector, value) => {
    const result = await evaluate(
      ({ sel, val }) => {
        const el = document.querySelector(sel);
        if (!el) return { found: false };
        if (typeof el.focus === "function") el.focus();

        const tag = el.tagName ? el.tagName.toUpperCase() : "";
        if (tag === "INPUT" || tag === "TEXTAREA") {
          const proto = tag === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
          const desc = Object.getOwnPropertyDescriptor(proto, "value");
          if (desc && typeof desc.set === "function") {
            desc.set.call(el, val);
          } else {
            el.value = val;
          }
        } else if (el.isContentEditable) {
          el.textContent = val;
        } else {
          el.value = val;
        }

        el.dispatchEvent(new Event("input", { bubbles: true }));
        el.dispatchEvent(new Event("change", { bubbles: true }));
        return { found: true };
      },
      { sel: selector, val: String(value ?? "") },
    );

    if (!result?.found) {
      throw new Error(`Selector not found for fillSelector: ${selector}`);
    }
  };

  const selectOption = async (selector, value) => {
    const result = await evaluate(
      ({ sel, val }) => {
        const el = document.querySelector(sel);
        if (!el) return { found: false, matched: false };
        const options = Array.from(el.options || []);
        const match =
          options.find((opt) => opt.value === val) ||
          options.find((opt) => (opt.textContent || "").trim() === val);
        if (!match) return { found: true, matched: false };
        match.selected = true;
        el.value = match.value;
        el.dispatchEvent(new Event("input", { bubbles: true }));
        el.dispatchEvent(new Event("change", { bubbles: true }));
        return { found: true, matched: true, value: match.value };
      },
      { sel: selector, val: String(value ?? "") },
    );

    if (!result?.found) {
      throw new Error(`Selector not found for selectOption: ${selector}`);
    }
    if (!result?.matched) {
      throw new Error(`Option "${value}" not found in select "${selector}"`);
    }
  };

  const pressKey = async (key) => {
    const spec = resolveKeySpec(key);
    await sendCdp("Input.dispatchKeyEvent", {
      type: spec.text ? "keyDown" : "rawKeyDown",
      key: spec.key,
      code: spec.code,
      windowsVirtualKeyCode: spec.windowsVirtualKeyCode,
      nativeVirtualKeyCode: spec.windowsVirtualKeyCode,
      ...(spec.text ? { text: spec.text, unmodifiedText: spec.text } : {}),
    });
    await sendCdp("Input.dispatchKeyEvent", {
      type: "keyUp",
      key: spec.key,
      code: spec.code,
      windowsVirtualKeyCode: spec.windowsVirtualKeyCode,
      nativeVirtualKeyCode: spec.windowsVirtualKeyCode,
    });
  };

  return {
    url() {
      return currentUrl;
    },
    navigate,
    setViewport,
    evaluate,
    captureScreenshot,
    sendCdp,
    setReducedMotion,
    clickSelector,
    fillSelector,
    selectOption,
    pressKey,
    getConsoleEntries() {
      return consoleRecords.map((entry) => classifyConsoleEntry(entry));
    },
    getNetworkEntries() {
      return networkRecords.map((entry) => classifyNetworkEntry(entry, currentUrl));
    },
    clearCollectors() {
      networkById.clear();
      networkRecords.length = 0;
      consoleRecords.length = 0;
    },
    async close() {
      if (closed) return;
      closed = true;
      client.offSession(sessionId);
      if (closeTargetOnClose && targetId && !client.isClosed()) {
        try {
          await client.send("Target.closeTarget", { targetId }, undefined, 3000);
        } catch {
          // Ignore if target/browser already closed
        }
      }
    },
  };
}

/**
 * Create a canonical Page Handle backed by Playwright (`live-playwright`).
 *
 * @param {any} browser
 * @param {any} pageOpts
 */
async function createPlaywrightPageHandle(browser, pageOpts = {}) {
  const context = await browser.newContext(pageOpts.contextOptions || {});
  const page = await context.newPage();
  const networkRecords = [];
  const consoleRecords = [];
  let cdpSession = null;
  let cdpUnavailable = false;
  let closed = false;

  const ensureCdpSession = async () => {
    if (cdpUnavailable) return null;
    if (cdpSession) return cdpSession;
    try {
      cdpSession = await context.newCDPSession(page);
      return cdpSession;
    } catch {
      cdpUnavailable = true;
      return null;
    }
  };

  page.on("request", (req) => {
    networkRecords.push({
      requestId: req._guid || `${Date.now()}-${networkRecords.length}`,
      url: req.url(),
      method: req.method(),
      resourceType: req.resourceType(),
      status: null,
      statusText: null,
      mimeType: null,
      failed: false,
      canceled: false,
      errorText: null,
      timestamp: Date.now(),
      _req: req,
    });
  });

  page.on("response", (res) => {
    const req = res.request();
    const rec = networkRecords.find((r) => r._req === req);
    if (rec) {
      rec.status = res.status();
      rec.statusText = res.statusText();
      rec.mimeType = res.headers()["content-type"] || null;
    }
  });

  page.on("requestfailed", (req) => {
    const rec = networkRecords.find((r) => r._req === req);
    const errorText = req.failure()?.errorText || "net::ERR_FAILED";
    if (rec) {
      rec.failed = true;
      rec.canceled = errorText === "net::ERR_ABORTED";
      rec.errorText = errorText;
    }
  });

  page.on("console", (msg) => {
    const loc = msg.location?.() || {};
    consoleRecords.push({
      source: "console",
      level: msg.type(),
      text: msg.text(),
      url: loc.url || null,
      lineNumber: typeof loc.lineNumber === "number" ? loc.lineNumber + 1 : null,
      columnNumber: typeof loc.columnNumber === "number" ? loc.columnNumber + 1 : null,
      timestamp: Date.now(),
    });
  });

  page.on("pageerror", (err) => {
    consoleRecords.push({
      source: "exception",
      level: "error",
      text: err instanceof Error ? err.stack || err.message : String(err),
      url: null,
      lineNumber: null,
      columnNumber: null,
      timestamp: Date.now(),
    });
  });

  return {
    url() {
      return page.url();
    },
    async navigate(targetUrl, { timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
      const response = await page.goto(targetUrl, { waitUntil: "load", timeout: timeoutMs });
      return {
        url: page.url(),
        status: response ? response.status() : null,
      };
    },
    async setViewport({ width, height, deviceScaleFactor = 1, mobile = false } = {}) {
      if (!Number.isFinite(width) || width <= 0 || !Number.isFinite(height) || height <= 0) {
        throw badArgs("setViewport() requires positive finite width and height", { width, height });
      }
      if (deviceScaleFactor && deviceScaleFactor !== 1) {
        const cdp = await ensureCdpSession();
        if (cdp) {
          await cdp.send("Emulation.setDeviceMetricsOverride", {
            width: Math.round(width),
            height: Math.round(height),
            deviceScaleFactor,
            mobile: Boolean(mobile),
          });
          return;
        }
      }
      await page.setViewportSize({ width: Math.round(width), height: Math.round(height) });
    },
    async evaluate(fnOrExpression, arg) {
      if (typeof fnOrExpression === "function") {
        return arg === undefined ? page.evaluate(fnOrExpression) : page.evaluate(fnOrExpression, arg);
      }
      return page.evaluate(fnOrExpression);
    },
    async captureScreenshot(outputPath, { fullPage = false } = {}) {
      if (typeof outputPath !== "string" || outputPath.trim().length === 0) {
        throw badArgs("captureScreenshot() requires a non-empty outputPath", { outputPath });
      }
      const safeOut = assertNotInSkillRoot(outputPath);
      fs.mkdirSync(path.dirname(safeOut), { recursive: true });
      const buf = await page.screenshot({ path: safeOut, fullPage: Boolean(fullPage) });
      return { path: safeOut, bytes: buf.length };
    },
    async sendCdp(method, params = {}) {
      const cdp = await ensureCdpSession();
      if (!cdp) return null;
      return cdp.send(method, params);
    },
    async setReducedMotion(enabled) {
      await page.emulateMedia({ reducedMotion: enabled ? "reduce" : "no-preference" });
    },
    async clickSelector(selector) {
      await page.locator(selector).first().click();
    },
    async fillSelector(selector, value) {
      await page.locator(selector).first().fill(String(value ?? ""));
    },
    async selectOption(selector, value) {
      await page.locator(selector).first().selectOption(String(value ?? ""));
    },
    async pressKey(key) {
      await page.keyboard.press(key);
    },
    getConsoleEntries() {
      return consoleRecords.map((entry) => classifyConsoleEntry(entry));
    },
    getNetworkEntries() {
      const current = page.url();
      return networkRecords.map((entry) => classifyNetworkEntry(entry, current));
    },
    clearCollectors() {
      networkRecords.length = 0;
      consoleRecords.length = 0;
    },
    async close() {
      if (closed) return;
      closed = true;
      try {
        await context.close();
      } catch {
        // Ignore already-closed context
      }
    },
  };
}

/**
 * Create a browser verification backend supporting:
 * - `static-only` (`--static-only`)
 * - `live-cdp` (`--cdp-url` or spawned Chromium via `env-check.mjs`)
 * - `live-playwright` (optional lazy `playwright-core` / `playwright`)
 * - `degraded-file-url` (`--dir` without HTTP server or `file://` URL when browser is available)
 *
 * @param {{
 *   url?: string | null,
 *   dir?: string | null,
 *   staticOnly?: boolean,
 *   cdpUrl?: string | null,
 *   backend?: "auto" | "cdp" | "playwright",
 *   executablePath?: string | null,
 *   projectDir?: string,
 *   env?: Record<string, string | undefined>,
 *   platform?: string,
 *   forceFallbackWebSocket?: boolean,
 *   timeoutMs?: number,
 * }} [options]
 */
export async function createBrowserBackend(options = {}) {
  const staticOnly = options.staticOnly === true;
  const isFileTarget =
    Boolean(options.dir && !options.url) ||
    (typeof options.url === "string" && options.url.trim().toLowerCase().startsWith("file://"));

  const degradedReason = isFileTarget
    ? "Target loaded via file:// without a local HTTP server; ES modules, CORS, absolute root paths, and history routing may behave differently."
    : null;

  if (staticOnly) {
    return {
      tier: VERIFICATION_TIERS.STATIC_ONLY,
      verificationTier: VERIFICATION_TIERS.STATIC_ONLY,
      transport: "none",
      transportDegraded: false,
      degradedReason: null,
      ownsBrowser: false,
      executablePath: null,
      browserVersion: null,
      cdpUrl: null,
      async openPage() {
        throw new FormforgeError(
          "Browser page cannot be opened in static-only verification tier",
          "ENVIRONMENT_BLOCKED",
          EXIT_CODES.BLOCKED,
          { tier: VERIFICATION_TIERS.STATIC_ONLY },
        );
      },
      async close() {},
    };
  }

  const backendPreference = options.backend || "auto";
  if (!["auto", "cdp", "playwright"].includes(backendPreference)) {
    throw badArgs(`Invalid backend preference "${backendPreference}"`, { backend: backendPreference });
  }

  // 1. Explicit --cdp-url connects to an externally owned Chromium/CDP endpoint
  if (options.cdpUrl) {
    const wsUrl = await resolveCdpWebSocketUrl(options.cdpUrl, { timeoutMs: options.timeoutMs });
    const client = await createCdpClient(wsUrl, {
      timeoutMs: options.timeoutMs,
      forceFallback: options.forceFallbackWebSocket,
    });
    const isPageEndpoint = /\/devtools\/page\//.test(wsUrl);
    const openPages = new Set();
    let closed = false;
    const tier = isFileTarget ? VERIFICATION_TIERS.DEGRADED_FILE_URL : VERIFICATION_TIERS.LIVE_CDP;

    let browserVersion = null;
    try {
      const ver = await client.send("Browser.getVersion", {}, undefined, 2000);
      browserVersion = ver?.product || ver?.userAgent || null;
    } catch {
      browserVersion = null;
    }

    return {
      tier,
      verificationTier: tier,
      transport: "cdp",
      transportDegraded: isFileTarget,
      degradedReason,
      ownsBrowser: false,
      executablePath: null,
      browserVersion,
      cdpUrl: wsUrl,
      wsTransportType: client.transportType,
      async openPage() {
        if (closed) {
          throw new Error("Browser backend is closed");
        }
        let targetId = null;
        let sessionId;
        let closeTargetOnClose = false;

        if (!isPageEndpoint) {
          try {
            const created = await client.send("Target.createTarget", { url: "about:blank" });
            targetId = created.targetId;
            const attached = await client.send("Target.attachToTarget", {
              targetId,
              flatten: true,
            });
            sessionId = attached.sessionId;
            closeTargetOnClose = true;
          } catch (err) {
            // Fall back to direct session if the connected endpoint is page-scoped
            if (!/Target\.createTarget|not allowed|not found/i.test(err.message)) {
              throw err;
            }
          }
        }

        const page = await createCdpPageHandle(client, {
          targetId,
          sessionId,
          closeTargetOnClose,
        });
        openPages.add(page);
        const origClose = page.close;
        page.close = async () => {
          openPages.delete(page);
          await origClose();
        };
        return page;
      },
      async close() {
        if (closed) return;
        closed = true;
        for (const page of [...openPages]) {
          await page.close();
        }
        // NEVER terminate externally owned browser; only close our WebSocket client
        client.close();
      },
    };
  }

  // 2. Optional lazy Playwright (`live-playwright`) when requested or resolvable in auto mode
  if (backendPreference === "playwright" || backendPreference === "auto") {
    const pwInfo = tryResolvePlaywright({ projectDir: options.projectDir });
    if (pwInfo) {
      let pwModule;
      try {
        pwModule = await import(pathToFileURL(pwInfo.resolvedPath).href);
      } catch (err) {
        if (backendPreference === "playwright") {
          throw new FormforgeError(
            `Failed loading ${pwInfo.packageName}: ${err instanceof Error ? err.message : String(err)}`,
            "ENVIRONMENT_BLOCKED",
            EXIT_CODES.BLOCKED,
            { packageName: pwInfo.packageName },
          );
        }
        pwModule = null;
      }

      const chromiumLauncher = pwModule?.chromium || pwModule?.default?.chromium;
      if (chromiumLauncher) {
        let execPath = options.executablePath || null;
        if (!execPath) {
          const detected = detectBrowser({ env: options.env, platform: options.platform });
          if (detected.executablePath) {
            execPath = detected.executablePath;
          }
        }

        try {
          const browser = await chromiumLauncher.launch({
            headless: true,
            ...(execPath ? { executablePath: execPath } : {}),
            args: ["--no-sandbox", "--disable-gpu"],
          });
          const openPages = new Set();
          let closed = false;
          const tier = isFileTarget
            ? VERIFICATION_TIERS.DEGRADED_FILE_URL
            : VERIFICATION_TIERS.LIVE_PLAYWRIGHT;

          return {
            tier,
            verificationTier: tier,
            transport: "playwright",
            transportDegraded: isFileTarget,
            degradedReason,
            ownsBrowser: true,
            executablePath: execPath,
            browserVersion: typeof browser.version === "function" ? browser.version() : null,
            cdpUrl: null,
            async openPage(pageOpts = {}) {
              if (closed) {
                throw new Error("Browser backend is closed");
              }
              const page = await createPlaywrightPageHandle(browser, pageOpts);
              openPages.add(page);
              const origClose = page.close;
              page.close = async () => {
                openPages.delete(page);
                await origClose();
              };
              return page;
            },
            async close() {
              if (closed) return;
              closed = true;
              for (const page of [...openPages]) {
                await page.close();
              }
              await browser.close();
            },
          };
        } catch (err) {
          if (backendPreference === "playwright") {
            throw new FormforgeError(
              `Playwright failed to launch Chromium: ${err instanceof Error ? err.message : String(err)}`,
              "ENVIRONMENT_BLOCKED",
              EXIT_CODES.BLOCKED,
              { packageName: pwInfo.packageName },
            );
          }
          // In "auto" mode, fall through to zero-dep Chromium CDP launch
        }
      }
    } else if (backendPreference === "playwright") {
      throw new FormforgeError(
        "Playwright backend requested, but neither playwright-core nor playwright is installed",
        "ENVIRONMENT_BLOCKED",
        EXIT_CODES.BLOCKED,
        { backend: "playwright" },
      );
    }
  }

  // 3. Zero-dep Chromium spawn + direct CDP WebSocket (`live-cdp` or `degraded-file-url`)
  const launched = await launchChromiumCdp({
    executablePath: options.executablePath,
    env: options.env,
    platform: options.platform,
    timeoutMs: options.timeoutMs,
  });

  let client;
  try {
    client = await createCdpClient(launched.wsUrl, {
      timeoutMs: options.timeoutMs,
      forceFallback: options.forceFallbackWebSocket,
    });
  } catch (err) {
    await launched.cleanup();
    throw err;
  }

  const openPages = new Set();
  let closed = false;
  const tier = isFileTarget ? VERIFICATION_TIERS.DEGRADED_FILE_URL : VERIFICATION_TIERS.LIVE_CDP;

  let browserVersion = null;
  try {
    const ver = await client.send("Browser.getVersion", {}, undefined, 2000);
    browserVersion = ver?.product || ver?.userAgent || null;
  } catch {
    browserVersion = null;
  }

  return {
    tier,
    verificationTier: tier,
    transport: "cdp",
    transportDegraded: isFileTarget,
    degradedReason,
    ownsBrowser: true,
    executablePath: launched.executablePath,
    browserVersion,
    cdpUrl: launched.wsUrl,
    userDataDir: launched.userDataDir,
    wsTransportType: client.transportType,
    async openPage() {
      if (closed) {
        throw new Error("Browser backend is closed");
      }
      const created = await client.send("Target.createTarget", { url: "about:blank" });
      const attached = await client.send("Target.attachToTarget", {
        targetId: created.targetId,
        flatten: true,
      });
      const page = await createCdpPageHandle(client, {
        targetId: created.targetId,
        sessionId: attached.sessionId,
        closeTargetOnClose: true,
      });
      openPages.add(page);
      const origClose = page.close;
      page.close = async () => {
        openPages.delete(page);
        await origClose();
      };
      return page;
    },
    async close() {
      if (closed) return;
      closed = true;
      for (const page of [...openPages]) {
        await page.close();
      }
      if (!client.isClosed()) {
        try {
          await client.send("Browser.close", {}, undefined, 2000);
        } catch {
          // Ignore if already shutting down
        }
      }
      client.close();
      await launched.cleanup();
    },
  };
}

function browserExtractDomSnapshot(params = {}) {
  const doc = globalThis.document;
  const win = globalThis.window;
  const route = params.route || "/";

  const cssPath = (el) => {
    if (!el || el.nodeType !== 1) return null;
    if (el.id) return `#${el.id}`;
    const tag = el.tagName ? el.tagName.toLowerCase() : "el";
    if (tag === "body" || tag === "html") return tag;
    const cls = typeof el.className === "string"
      ? el.className.trim().split(/\s+/).filter(Boolean).slice(0, 2).join(".")
      : "";
    return cls ? `${tag}.${cls}` : tag;
  };

  const isVisibleEl = (el) => {
    if (!el || typeof el.getBoundingClientRect !== "function") return false;
    const style = win.getComputedStyle(el);
    if (!style || style.display === "none" || style.visibility === "hidden" || style.opacity === "0") {
      return false;
    }
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  };

  const images = [...doc.querySelectorAll("img")].map((img) => {
    const rect = img.getBoundingClientRect();
    const role = img.getAttribute("role");
    const ariaHidden = img.getAttribute("aria-hidden") === "true";
    const alt = img.getAttribute("alt");
    const decorative = ariaHidden || role === "presentation" || role === "none" || alt === "";
    return {
      selector: cssPath(img),
      src: img.currentSrc || img.getAttribute("src") || "",
      alt: alt === null ? null : alt,
      role,
      decorative,
      ariaHidden,
      complete: Boolean(img.complete),
      naturalWidth: Number.isFinite(img.naturalWidth) ? img.naturalWidth : 0,
      naturalHeight: Number.isFinite(img.naturalHeight) ? img.naturalHeight : 0,
      renderedWidth: Math.round(rect.width),
      renderedHeight: Math.round(rect.height),
      broken: Boolean(img.complete && img.naturalWidth === 0),
      visible: isVisibleEl(img),
      critical: Boolean(img.closest("main, header, [role='main'], section")),
    };
  });

  const svgs = [...doc.querySelectorAll("svg")].map((svg) => {
    const rect = svg.getBoundingClientRect();
    const shapes = svg.querySelectorAll("path, circle, rect, line, polygon, polyline, ellipse, text, use");
    return {
      selector: cssPath(svg),
      role: svg.getAttribute("role"),
      visible: isVisibleEl(svg),
      ariaHidden: svg.getAttribute("aria-hidden") === "true",
      shapeCount: shapes.length,
      pathCount: svg.querySelectorAll("path").length,
      childCount: svg.children ? svg.children.length : 0,
      width: Math.round(rect.width),
      height: Math.round(rect.height),
      isPlaceholder: svg.getAttribute("data-placeholder") === "true",
    };
  });

  const chartNodes = [...doc.querySelectorAll("[data-chart], [role='figure'][data-chart], .chart, [data-testid*='chart' i]")];
  const charts = chartNodes.map((node) => {
    const canvas = node.querySelector("canvas");
    const svg = node.querySelector("svg");
    const svgShapes = svg ? svg.querySelectorAll("path, rect, circle, line, polygon, polyline").length : 0;
    const explicitCount = node.getAttribute("data-points");
    const dataPointCount = explicitCount !== null ? Number(explicitCount) : svgShapes;
    return {
      selector: cssPath(node),
      hasCanvas: Boolean(canvas),
      hasSvg: Boolean(svg),
      svgElementCount: svgShapes,
      dataPointCount: Number.isFinite(dataPointCount) ? dataPointCount : 0,
      intentionalEmptyState: node.getAttribute("data-empty-state") === "intentional",
      isPlaceholder: node.getAttribute("data-placeholder") === "true",
    };
  });

  const skeletonNodes = [...doc.querySelectorAll("[data-skeleton], [data-loading='true'], .skeleton, [aria-busy='true']")];
  const skeletons = skeletonNodes.map((node) => ({
    selector: cssPath(node),
    visible: isVisibleEl(node),
    ariaHidden: node.getAttribute("aria-hidden") === "true",
    ariaBusy: node.getAttribute("aria-busy") === "true",
    resolved: node.getAttribute("data-resolved") === "true",
  }));

  const sectionNodes = [...doc.querySelectorAll("main > section, [data-required-section]")];
  const sections = sectionNodes.map((sec) => ({
    selector: cssPath(sec),
    tagName: sec.tagName ? sec.tagName.toLowerCase() : "section",
    role: sec.getAttribute("role") || "region",
    label: sec.getAttribute("aria-label") || sec.getAttribute("data-section-name") || null,
    required: sec.getAttribute("data-required-section") === "true",
    expectsMedia: sec.getAttribute("data-expects-media") === "true",
    textLength: (sec.innerText || sec.textContent || "").trim().length,
    mediaCount: sec.querySelectorAll("img, svg, canvas, video, picture").length,
    interactiveCount: sec.querySelectorAll("a[href], button, input, select, textarea").length,
    visible: isVisibleEl(sec),
  }));

  const textBlocks = [];
  const textEls = [...doc.querySelectorAll("h1, h2, h3, h4, h5, h6, p, li, blockquote, label, caption, figcaption, summary")];
  for (const el of textEls.slice(0, 300)) {
    if (!isVisibleEl(el)) continue;
    const insideCode = Boolean(el.closest("pre, code, kbd, samp"));
    let txt;
    if (!insideCode && el.querySelector && el.querySelector("pre, code, kbd, samp")) {
      const cleanEl = el.cloneNode(true);
      for (const codeNode of cleanEl.querySelectorAll("pre, code, kbd, samp")) {
        codeNode.remove();
      }
      txt = (cleanEl.textContent || "").replace(/\s+/g, " ").trim();
    } else {
      txt = (el.innerText || el.textContent || "").trim();
    }
    if (!txt) continue;
    textBlocks.push({
      selector: cssPath(el),
      tagName: el.tagName.toLowerCase(),
      text: txt,
      insideCode,
      dir: el.getAttribute("dir") || doc.documentElement?.getAttribute("dir") || null,
      lang: el.getAttribute("lang") || doc.documentElement?.getAttribute("lang") || null,
    });
  }

  const controlEls = [...doc.querySelectorAll("a[href], button, input:not([type='hidden']), select, textarea, [role='button'], [role='link']")];
  const controls = controlEls.slice(0, 200).map((el) => {
    const visibleText = (el.innerText || el.value || "").trim();
    const ariaLabel = (el.getAttribute("aria-label") || "").trim();
    const labelledBy = el.getAttribute("aria-labelledby");
    let labelledText = "";
    if (labelledBy) {
      labelledText = labelledBy
        .split(/\s+/)
        .map((id) => doc.getElementById(id)?.textContent?.trim() || "")
        .filter(Boolean)
        .join(" ");
    }
    const accessibleName = ariaLabel || labelledText || el.getAttribute("title") || visibleText || el.getAttribute("placeholder") || "";
    return {
      selector: cssPath(el),
      tagName: el.tagName.toLowerCase(),
      role: el.getAttribute("role") || null,
      visible: isVisibleEl(el),
      disabled: Boolean(el.disabled) || el.getAttribute("aria-disabled") === "true",
      ariaHidden: el.getAttribute("aria-hidden") === "true",
      visibleText,
      accessibleName,
      isCTA: Boolean(el.matches("a[href], button[type='submit'], [data-cta]")),
    };
  });

  const cssUrls = [...doc.querySelectorAll("link[rel~='stylesheet'][href]")].map((l) => l.href).filter(Boolean);
  const domImages = images.map((i) => ({ src: i.src, selector: i.selector })).filter((i) => i.src);
  const paletteSet = new Set();
  for (const el of [doc.body, doc.querySelector("header"), doc.querySelector("main"), doc.querySelector("button, a")]) {
    if (!el) continue;
    const st = win.getComputedStyle(el);
    if (st?.backgroundColor && st.backgroundColor !== "rgba(0, 0, 0, 0)" && st.backgroundColor !== "transparent") {
      paletteSet.add(st.backgroundColor);
    }
    if (st?.color) {
      paletteSet.add(st.color);
    }
  }

  const bodyClone = doc.body ? doc.body.cloneNode(true) : null;
  if (bodyClone) {
    for (const codeEl of bodyClone.querySelectorAll("pre, code, kbd, samp, script, style, noscript, template")) {
      codeEl.remove();
    }
  }

  return {
    route,
    title: doc.title || "",
    url: win.location?.href || "",
    isRtl: (doc.documentElement?.getAttribute("dir") || "").toLowerCase() === "rtl",
    images,
    svgs,
    charts,
    skeletons,
    sections,
    textBlocks,
    controls,
    bodyText: ((bodyClone ? (bodyClone.textContent || "") : "")).replace(/\s+/g, " ").trim().slice(0, 40000),
    cssUrls,
    domImages,
    renderedPalette: [...paletteSet],
    renderedCopy: textBlocks.map((b) => b.text).join(" "),
  };
}

function summarizeVerifyPayload(data) {
  if (data.mode === "inspect") {
    return {
      summary: true,
      command: "verify",
      mode: "inspect",
      inspectionId: data.inspectionId,
      verificationTier: data.verificationTier,
      transport: data.transport,
      route: data.route,
      target: data.target,
      diagnosticIssueCount: Array.isArray(data.diagnosticIssues) ? data.diagnosticIssues.length : 0,
      browserEvidencePointers: data.browserEvidencePointers || [],
      annotatedEvidencePointers: data.annotatedEvidencePointers || [],
      artifactPath: data.artifactPath || null,
      limitations: data.limitations || [],
    };
  }
  if (data.mode === "experiment") {
    return {
      summary: true,
      command: "verify",
      mode: "experiment",
      experimentId: data.experimentId,
      verificationTier: data.verificationTier,
      transport: data.transport,
      route: data.route,
      variantCount: Array.isArray(data.variants) ? data.variants.length : 0,
      revertAllClean: Boolean(data.revertAllClean),
      sessionStatus: data.sessionStatus || null,
      contactSheetPath: data.contactSheetPath || null,
      experimentArtifactPath: data.experimentArtifactPath || null,
      selectionArtifactPath: data.selectionArtifactPath || null,
      patchability: data.patchability || null,
      patchProposalPath: data.patchProposalPath || null,
      limitations: data.limitations || [],
    };
  }
  if (data.mode === "contact-sheet") {
    return {
      summary: true,
      command: "verify",
      mode: "contact-sheet",
      verificationTier: data.verificationTier,
      transport: data.transport,
      contactSheetPath: data.contactSheetPath || null,
      rowCount: data.rowCount ?? 0,
      cellCount: data.cellCount ?? 0,
      fullResolutionPointers: data.fullResolutionPointers || [],
      limitations: data.limitations || [],
    };
  }

  const issues = Array.isArray(data.issues) ? data.issues : [];
  const counts = {
    total: issues.length,
    blocker: 0,
    critical: 0,
    major: 0,
    minor: 0,
    informational: 0,
    confirmed: 0,
    incomplete: 0,
    unverified: 0,
    reviewSignal: 0,
  };
  for (const item of issues) {
    if (!item || typeof item !== "object") continue;
    const sev = String(item.severity || "").toUpperCase();
    if (sev === "BLOCKER") counts.blocker += 1;
    else if (sev === "CRITICAL") counts.critical += 1;
    else if (sev === "MAJOR") counts.major += 1;
    else if (sev === "MINOR") counts.minor += 1;
    else counts.informational += 1;

    const st = String(item.status || "").toUpperCase();
    if (st === "CONFIRMED") counts.confirmed += 1;
    else if (st === "INCOMPLETE") counts.incomplete += 1;
    else if (st === "UNVERIFIED") counts.unverified += 1;
    else if (st === "REVIEW_SIGNAL") counts.reviewSignal += 1;
  }

  const topIssues = issues
    .filter((i) => i.status === "CONFIRMED" && ["BLOCKER", "CRITICAL", "MAJOR"].includes(i.severity))
    .slice(0, 15)
    .map((i) => ({
      id: i.id,
      ruleId: i.ruleId,
      category: i.category,
      severity: i.severity,
      status: i.status,
      route: i.route,
      observed: i.observed,
    }));

  return {
    summary: true,
    command: "verify",
    verificationTier: data.verificationTier,
    transport: data.transport,
    transportDegraded: data.transportDegraded,
    degradedReason: data.degradedReason,
    targetUrl: data.targetUrl,
    routesDiscovered: data.routesDiscovered,
    routesTested: data.routesTested,
    untestedRoutes: data.untestedRoutes,
    untestedCriticalRequirements: data.untestedCriticalRequirements,
    coverage: data.coverage,
    issueCounts: counts,
    topIssues,
    browserEvidencePointers: data.browserEvidencePointers,
    sarifPath: data.sarifPath,
    limitations: data.limitations,
  };
}

function buildNetworkAndConsoleIssues({ route, viewport, networkSummary, consoleSummary, nextIndex }) {
  const out = [];
  let idx = nextIndex;
  for (const failure of networkSummary?.blockingFailures || []) {
    out.push({
      id: `network-${String(idx++).padStart(3, "0")}`,
      ruleId: "NETWORK_BLOCKING_FAILURE",
      category: "network",
      severity: "CRITICAL",
      status: "CONFIRMED",
      route,
      viewport,
      target: {
        role: "network-resource",
        accessibleName: failure.resourceType || null,
        selector: failure.url || null,
        tagName: null,
      },
      expected: "First-party required network requests complete with HTTP < 400 and no network failure",
      observed: `First-party required resource failed (${failure.status ?? failure.errorText ?? "failed"}): ${failure.url}`,
      reproduction: [`Navigate to ${route}`],
      evidence: [{ url: failure.url, status: failure.status ?? null, errorText: failure.errorText ?? null }],
      sourceLocations: [],
      criticalRequirement: true,
      recommendedCorrection: "Restore the missing/failing asset or endpoint or fix incorrect route/resource path.",
    });
  }
  for (const errItem of consoleSummary?.blockingErrors || []) {
    out.push({
      id: `console-${String(idx++).padStart(3, "0")}`,
      ruleId: "CONSOLE_RUNTIME_ERROR",
      category: "console",
      severity: "CRITICAL",
      status: "CONFIRMED",
      route,
      viewport,
      target: null,
      expected: "Page executes without blocking uncaught runtime or hydration errors",
      observed: errItem.text || "Blocking console error observed",
      reproduction: [`Navigate to ${route}`],
      evidence: [{ level: errItem.level || "error", count: errItem.count ?? 1 }],
      sourceLocations: [],
      criticalRequirement: true,
      recommendedCorrection: "Resolve the uncaught runtime error in page/application code.",
    });
  }
  return out;
}

/**
 * CLI handler for `ff verify` (v6.0.0-alpha.6).
 * Executes browser/static verification, live inspection (`--inspect`), bounded browser
 * experimentation (`--experiment`), composite contact sheets (`--contact-sheet`),
 * patch proposal export (`--export-patch`), and SARIF 2.1.0 output while keeping
 * target application source files strictly read-only.
 *
 * @param {string[]} [argv]
 */
export async function runVerifyCommand(argv = []) {
  const timer = createTimer();

  try {
    const gates = readJson(path.join(POLICY_ROOT, "quality-gates.json"));
    const defaultSettleMs = gates?.probe?.defaultSettleTimeoutMs ?? 2500;
    const defaultMaxRoutes = gates?.probe?.defaultMaxRoutes ?? 8;

    const parsed = parseArgs(argv, {
      options: {
        url: { type: "string" },
        dir: { type: "string" },
        project: { type: "string" },
        direction: { type: "string" },
        manifest: { type: "string" },
        "settle-timeout-ms": { type: "number" },
        "max-routes": { type: "number" },
        routes: { type: "string", multiple: true },
        "full-matrix": { type: "boolean", default: false },
        "static-only": { type: "boolean", default: false },
        sarif: { type: "boolean", default: false },
        "cdp-url": { type: "string" },
        backend: { type: "enum", values: ["auto", "playwright", "cdp"], default: "auto" },
        screenshots: { type: "boolean", default: true },
        inspect: { type: "boolean", default: false },
        target: { type: "string" },
        overlays: { type: "boolean", default: false },
        experiment: { type: "string" },
        "contact-sheet": { type: "boolean", default: false },
        "export-patch": { type: "string" },
        selection: { type: "string" },
        json: { type: "boolean", default: true },
      },
      positionals: { min: 0, max: 0 },
    });

    const opts = parsed.options;
    const staticOnly = Boolean(opts["static-only"]);
    const urlInput = parsed.provided.has("url") ? String(opts.url || "").trim() : null;
    const dirInput = parsed.provided.has("dir") ? String(opts.dir || "").trim() : null;
    const cdpUrlInput = parsed.provided.has("cdp-url") ? String(opts["cdp-url"] || "").trim() : null;
    const projectInput = parsed.provided.has("project") ? String(opts.project || "").trim() : null;

    const inspectMode = Boolean(opts.inspect);
    const overlaysFlag = Boolean(opts.overlays);
    const contactSheetFlag = Boolean(opts["contact-sheet"]);

    const targetSelector = parsed.provided.has("target") ? String(opts.target || "").trim() : null;
    if (parsed.provided.has("target") && !targetSelector) {
      throw badArgs("--target requires a non-empty CSS selector string", { flag: "--target" });
    }

    const experimentInput = parsed.provided.has("experiment") ? String(opts.experiment || "").trim() : null;
    if (parsed.provided.has("experiment") && !experimentInput) {
      throw badArgs("--experiment requires a non-empty file path", { flag: "--experiment" });
    }

    const exportPatchVariantId = parsed.provided.has("export-patch") ? String(opts["export-patch"] || "").trim() : null;
    if (parsed.provided.has("export-patch") && !exportPatchVariantId) {
      throw badArgs("--export-patch requires a non-empty variantId", { flag: "--export-patch" });
    }

    const selectionInput = parsed.provided.has("selection") ? String(opts.selection || "").trim() : null;
    if (parsed.provided.has("selection") && !selectionInput) {
      throw badArgs("--selection requires a non-empty file path", { flag: "--selection" });
    }

    if (staticOnly && (inspectMode || experimentInput || contactSheetFlag || exportPatchVariantId)) {
      throw badArgs("--static-only cannot be combined with --inspect, --experiment, --contact-sheet, or --export-patch", {
        flag: "--static-only",
      });
    }

    if (exportPatchVariantId && !experimentInput) {
      throw badArgs("--export-patch requires --experiment <variants.json>", {
        flag: "--export-patch",
      });
    }

    if (selectionInput && !experimentInput) {
      throw badArgs("--selection requires --experiment <variants.json>", {
        flag: "--selection",
      });
    }

    if (inspectMode && experimentInput) {
      throw badArgs("--inspect cannot be combined with --experiment", {
        flag: "--inspect",
      });
    }

    if ((targetSelector || overlaysFlag) && !inspectMode) {
      throw badArgs("--target and --overlays require --inspect", {
        flag: targetSelector ? "--target" : "--overlays",
      });
    }

    if (staticOnly && (urlInput || cdpUrlInput)) {
      throw badArgs("--static-only cannot be combined with --url or --cdp-url", {
        flag: "--static-only",
      });
    }

    if (!urlInput && !dirInput && !cdpUrlInput && !staticOnly) {
      throw badArgs("ff verify requires one of --url <url>, --dir <directory>, --cdp-url <wsUrl>, or --static-only", {
        expected: "--url | --dir | --cdp-url | --static-only",
      });
    }

    const settleTimeoutMs = parsed.provided.has("settle-timeout-ms")
      ? validateSettleTimeoutMs(opts["settle-timeout-ms"])
      : validateSettleTimeoutMs(defaultSettleMs);

    const maxRoutes = parsed.provided.has("max-routes")
      ? validateMaxRoutes(opts["max-routes"])
      : validateMaxRoutes(defaultMaxRoutes);

    const explicitRoutes = [];
    if (Array.isArray(opts.routes)) {
      for (const rawEntry of opts.routes) {
        for (const piece of String(rawEntry).split(",")) {
          const trimmed = piece.trim();
          if (trimmed) explicitRoutes.push(trimmed);
        }
      }
    }

    const resolvedDir = dirInput ? path.resolve(dirInput) : null;
    if (resolvedDir && (!fs.existsSync(resolvedDir) || !fs.statSync(resolvedDir).isDirectory())) {
      throw badArgs(`Directory does not exist for --dir: ${resolvedDir}`, {
        flag: "--dir",
        dir: resolvedDir,
      });
    }

    const explicitProject = projectInput ? path.resolve(projectInput) : null;
    if (explicitProject && (!fs.existsSync(explicitProject) || !fs.statSync(explicitProject).isDirectory())) {
      throw badArgs(`Project directory does not exist for --project: ${explicitProject}`, {
        flag: "--project",
        projectDir: explicitProject,
      });
    }

    const projectDir = resolveProjectRoot(explicitProject || resolvedDir || process.cwd());
    const hasLocalSourceTarget = Boolean(resolvedDir || explicitProject || staticOnly);

    let parsedEntryUrl = null;
    if (urlInput) {
      try {
        parsedEntryUrl = new URL(urlInput);
      } catch {
        const safeUrl = redactSensitiveText(urlInput);
        throw badArgs(`Invalid URL passed to --url: ${safeUrl}`, { flag: "--url", url: safeUrl });
      }
      if (!["http:", "https:", "file:"].includes(parsedEntryUrl.protocol)) {
        throw badArgs(`Unsupported URL scheme "${parsedEntryUrl.protocol}" for --url`, {
          flag: "--url",
          protocol: parsedEntryUrl.protocol,
        });
      }
      if (parsedEntryUrl.username || parsedEntryUrl.password) {
        throw badArgs("URL passed to --url must not contain embedded credentials", {
          flag: "--url",
          url: redactSensitiveText(urlInput),
        });
      }
    }

    let direction = null;
    if (parsed.provided.has("direction")) {
      const dirFile = path.resolve(String(opts.direction || ""));
      if (!fs.existsSync(dirFile)) {
        throw badArgs(`Direction file not found: ${dirFile}`, { flag: "--direction", path: dirFile });
      }
      try {
        direction = readJson(dirFile);
      } catch (err) {
        throw badArgs(`Invalid JSON in --direction file: ${err instanceof Error ? err.message : String(err)}`, {
          flag: "--direction",
          path: dirFile,
        });
      }
    }

    let visualManifest = null;
    if (parsed.provided.has("manifest")) {
      const manifestFile = path.resolve(String(opts.manifest || ""));
      if (!fs.existsSync(manifestFile)) {
        throw badArgs(`Visual manifest file not found: ${manifestFile}`, { flag: "--manifest", path: manifestFile });
      }
      try {
        visualManifest = readJson(manifestFile);
      } catch (err) {
        throw badArgs(`Invalid JSON in --manifest file: ${err instanceof Error ? err.message : String(err)}`, {
          flag: "--manifest",
          path: manifestFile,
        });
      }
    }

    // Check --dir entry HTML presence before browser launch
    let entryUrl = parsedEntryUrl ? parsedEntryUrl.href : null;
    if (!entryUrl && resolvedDir && !staticOnly && !cdpUrlInput) {
      const candidateHtml = path.join(resolvedDir, "index.html");
      if (!fs.existsSync(candidateHtml)) {
        throw new FormforgeError(
          `Directory "${resolvedDir}" does not contain index.html. Start the native development server and pass --url, point --dir at a built static output, or pass --static-only.`,
          "ENVIRONMENT_BLOCKED",
          EXIT_CODES.BLOCKED,
          { dir: resolvedDir, hint: "ff verify --url http://127.0.0.1:<port>" },
        );
      }
      entryUrl = pathToFileURL(candidateHtml).href;
    }

    let rawExperiment = null;
    let validatedExperiment = null;
    if (experimentInput) {
      const expFile = path.resolve(experimentInput);
      if (!fs.existsSync(expFile)) {
        throw badArgs(`Experiment file not found: ${expFile}`, { flag: "--experiment", path: expFile });
      }
      try {
        rawExperiment = readJson(expFile);
      } catch (err) {
        throw badArgs(`Invalid JSON in --experiment file: ${err instanceof Error ? err.message : String(err)}`, {
          flag: "--experiment",
          path: expFile,
        });
      }
      validatedExperiment = validateExperimentInput(rawExperiment);
      if (exportPatchVariantId) {
        const matched = validatedExperiment.variants.find((v) => v.id === exportPatchVariantId);
        if (!matched) {
          throw badArgs(`Variant "${exportPatchVariantId}" not found in experiment "${validatedExperiment.experimentId}"`, {
            flag: "--export-patch",
            variantId: exportPatchVariantId,
            availableVariants: validatedExperiment.variants.map((v) => v.id),
          });
        }
      }
    }

    let selectionRecord = null;
    if (selectionInput) {
      const selFile = path.resolve(selectionInput);
      if (!fs.existsSync(selFile)) {
        throw badArgs(`Selection file not found: ${selFile}`, { flag: "--selection", path: selFile });
      }
      let rawSelection;
      try {
        rawSelection = readJson(selFile);
      } catch (err) {
        throw badArgs(`Invalid JSON in --selection file: ${err instanceof Error ? err.message : String(err)}`, {
          flag: "--selection",
          path: selFile,
        });
      }
      selectionRecord = createVariantSelectionRecord(rawSelection);
    }

    const runtimePaths = getRuntimePaths(projectDir);
    const warnings = [];
    const limitations = [];
    const allIssues = [];
    const browserEvidencePointers = [];

    if (staticOnly) {
      const staticRes = runStaticVerification({
        projectDir,
        outDir: opts.sarif ? runtimePaths.artifacts : null,
        sarif: Boolean(opts.sarif),
        toolVersion: "6.0.0-rc.1",
      });
      allIssues.push(...staticRes.issues);

      if (direction || visualManifest) {
        const ruvStatic = verifyReferenceUtilization({
          route: "/",
          viewport: null,
          siteOrigin: null,
          direction,
          visualManifest,
        });
        allIssues.push(...ruvStatic.issues);
      }

      limitations.push(
        "Static-only verification executed; browser rendering, Probe v3 interactions, responsive geometry, rendered contrast, WebFont glyph checks, and performance timings were not verified.",
      );

      const hasBlockingIssue = allIssues.some(
        (i) => i.status === "CONFIRMED" && ["BLOCKER", "CRITICAL", "MAJOR"].includes(i.severity),
      );
      const exitCode = hasBlockingIssue ? EXIT_CODES.CHECK_FAILED : EXIT_CODES.OK;

      const data = {
        verificationTier: VERIFICATION_TIERS.STATIC_ONLY,
        transport: "none",
        transportDegraded: false,
        degradedReason: null,
        targetUrl: null,
        projectDir,
        routesDiscovered: [],
        routesTested: [],
        untestedRoutes: [],
        untestedCriticalRequirements: [],
        coverage: {
          routesDiscoveredCount: 0,
          routesTestedCount: 0,
          interactiveDiscoveredCount: 0,
          interactiveProbedCount: 0,
          interactiveVerifiedCount: 0,
          viewportsTested: [],
        },
        staticVerification: {
          filesScanned: staticRes.filesScanned,
          errorCount: staticRes.errorCount,
          warningCount: staticRes.warningCount,
          noteCount: staticRes.noteCount,
        },
        issues: allIssues,
        browserEvidencePointers: [],
        sarifPath: staticRes.sarifPath || null,
        limitations,
      };

      const envelope = await buildEnvelope({
        command: "verify",
        ok: exitCode === EXIT_CODES.OK,
        exitCode,
        durationMs: timer.elapsedMs(),
        data,
        warnings,
        projectDir,
        summaryProjector: summarizeVerifyPayload,
      });
      return { envelope, exitCode: envelope.exitCode };
    }

    // Live browser verification (Playwright, direct CDP, or degraded file://)
    const backend = await createBrowserBackend({
      url: entryUrl,
      dir: resolvedDir,
      cdpUrl: cdpUrlInput,
      backend: opts.backend,
      projectDir,
    });

    const isFileTarget = backend.verificationTier === VERIFICATION_TIERS.DEGRADED_FILE_URL;
    if (backend.degradedReason) {
      limitations.push(backend.degradedReason);
      warnings.push(backend.degradedReason);
    }

    // Alpha.6 Mode 1: --inspect (targeted or full-route live inspection, read-only)
    if (inspectMode) {
      let page = null;
      let inspectResult = null;
      try {
        page = await backend.openPage();
        await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
        const inspectRoute = explicitRoutes[0] || "/";
        let targetUrl = entryUrl || "about:blank";
        if (entryUrl && inspectRoute !== "/" && !isFileTarget) {
          try {
            targetUrl = new URL(inspectRoute, entryUrl).href;
          } catch {
            targetUrl = entryUrl;
          }
        }
        if (targetUrl && targetUrl !== "about:blank") {
          try {
            await page.navigate(targetUrl);
          } catch (err) {
            throw new FormforgeError(
              `Failed navigating browser to ${targetUrl}: ${err instanceof Error ? err.message : String(err)}`,
              "ENVIRONMENT_BLOCKED",
              EXIT_CODES.BLOCKED,
              { url: targetUrl },
            );
          }
        }

        inspectResult = await inspectLivePage(page, {
          url: targetUrl,
          route: inspectRoute,
          target: targetSelector || null,
          viewports: opts["full-matrix"] ? [1440, 768, 320] : undefined,
          overlays: overlaysFlag,
          captureScreenshots: Boolean(opts.screenshots),
          projectDir,
          verificationTier: backend.verificationTier,
          writeArtifact: true,
        });
      } finally {
        try {
          if (page) await page.close();
        } catch {
          // Ignore page close errors
        }
        try {
          await backend.close();
        } catch {
          // Ignore backend close errors
        }
      }

      const combinedLimitations = [...new Set([...limitations, ...(inspectResult.limitations || [])])];
      const data = {
        mode: "inspect",
        verificationTier: backend.verificationTier,
        transport: backend.transport,
        transportDegraded: backend.transportDegraded,
        degradedReason: backend.degradedReason,
        executablePath: backend.executablePath || null,
        targetUrl: entryUrl,
        projectDir,
        ...inspectResult,
        limitations: combinedLimitations,
      };

      const envelope = await buildEnvelope({
        command: "verify",
        ok: true,
        exitCode: EXIT_CODES.OK,
        durationMs: timer.elapsedMs(),
        data,
        warnings,
        projectDir,
        summaryProjector: summarizeVerifyPayload,
      });
      return { envelope, exitCode: envelope.exitCode };
    }

    // Alpha.6 Mode 2: --experiment <variants.json> (+ composite contact sheet + optional --selection + --export-patch)
    if (experimentInput && rawExperiment && validatedExperiment) {
      let page = null;
      let expResult = null;
      let sheetResult = null;
      try {
        page = await backend.openPage();
        await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
        if (entryUrl && entryUrl !== "about:blank") {
          try {
            await page.navigate(entryUrl);
          } catch (err) {
            throw new FormforgeError(
              `Failed navigating browser to ${entryUrl}: ${err instanceof Error ? err.message : String(err)}`,
              "ENVIRONMENT_BLOCKED",
              EXIT_CODES.BLOCKED,
              { url: entryUrl },
            );
          }
        }

        expResult = await runBrowserExperiment(page, rawExperiment, {
          baseUrl: entryUrl || undefined,
          projectDir,
          verificationTier: backend.verificationTier,
          buildIdentity: rawExperiment.buildIdentity ?? null,
          testedRevision: rawExperiment.testedRevision ?? null,
          settleTimeoutMs,
          probeFunctional: true,
          checkAccessibility: true,
          visualManifest,
        });

        const baselineCells = (expResult.baselineEvidence?.screenshots || []).map((s) => ({
          viewportWidth: s.width,
          label: s.label || `${s.width}px`,
          imagePath: s.path,
          fullResolutionPath: s.path,
        }));
        const variantRows = expResult.variants
          .filter((v) => Array.isArray(v.screenshots) && v.screenshots.length > 0)
          .map((v) => ({
            id: v.variantId,
            label: v.label || v.variantId,
            cells: v.screenshots.map((s) => ({
              viewportWidth: s.width,
              label: s.label || `${s.width}px`,
              imagePath: s.path,
              fullResolutionPath: s.path,
            })),
          }));

        if (opts.screenshots !== false && baselineCells.length > 0 && variantRows.length > 0) {
          sheetResult = await generateContactSheet(
            backend,
            {
              title: rawExperiment.objective || `Experiment ${expResult.experimentId}`,
              experimentId: expResult.experimentId,
              route: expResult.route,
              mode: "experiment",
              rows: [
                { id: "baseline", label: "Baseline", cells: baselineCells },
                ...variantRows,
              ],
            },
            { projectDir },
          );
          expResult.contactSheetPath = sheetResult.contactSheetPath;
        }
      } finally {
        try {
          if (page) await page.close();
        } catch {
          // Ignore page close errors
        }
        try {
          await backend.close();
        } catch {
          // Ignore backend close errors
        }
      }

      ensureDir(runtimePaths.artifacts, { projectDir });
      const expArtifactWritten = writeJsonAtomic(
        path.join(runtimePaths.artifacts, `experiment-${safeSlug(expResult.experimentId, "exp")}.json`),
        expResult,
        { projectDir },
      );

      let selectionArtifactPath = null;
      if (selectionRecord) {
        const selWritten = writeJsonAtomic(
          path.join(runtimePaths.artifacts, `selection-${safeSlug(selectionRecord.experimentId, "sel")}.json`),
          selectionRecord,
          { projectDir },
        );
        selectionArtifactPath = selWritten.path;
      }

      let patchProposal = null;
      if (exportPatchVariantId) {
        const selectedVariantEvidence =
          expResult.variants.find((v) => v.variantId === exportPatchVariantId) || null;
        patchProposal = exportPatchProposal({
          projectDir,
          experiment: rawExperiment,
          variantId: exportPatchVariantId,
          buildIdentity: expResult.buildIdentity,
          testedRevision: expResult.testedRevision,
          baselineVerification: expResult.baselineEvidence,
          selectedVariantEvidence,
          selectionEvidence: selectionRecord,
          writeArtifact: true,
        });
      }

      const exitCode = expResult.revertAllClean ? EXIT_CODES.OK : EXIT_CODES.CHECK_FAILED;
      const combinedLimitations = [
        ...new Set([
          ...limitations,
          ...(expResult.limitations || []),
          ...(sheetResult?.limitations || []),
        ]),
      ];

      const data = {
        mode: "experiment",
        verificationTier: backend.verificationTier,
        transport: backend.transport,
        transportDegraded: backend.transportDegraded,
        degradedReason: backend.degradedReason,
        executablePath: backend.executablePath || null,
        targetUrl: entryUrl,
        projectDir,
        ...expResult,
        experimentArtifactPath: expArtifactWritten.path,
        ...(sheetResult ? { contactSheet: sheetResult } : {}),
        ...(selectionRecord ? { selectionRecord, selectionArtifactPath } : {}),
        ...(patchProposal
          ? {
              patchability: patchProposal.patchability,
              patchProposalPath: patchProposal.artifactPath,
              patchProposal,
            }
          : {}),
        limitations: combinedLimitations,
      };

      const envelope = await buildEnvelope({
        command: "verify",
        ok: exitCode === EXIT_CODES.OK,
        exitCode,
        durationMs: timer.elapsedMs(),
        data,
        warnings,
        projectDir,
        summaryProjector: summarizeVerifyPayload,
      });
      return { envelope, exitCode: envelope.exitCode };
    }

    // Alpha.6 Mode 3: Standalone --contact-sheet responsive filmstrip
    if (contactSheetFlag) {
      let page = null;
      let sheetResult = null;
      const routesToCapture = explicitRoutes.length > 0 ? explicitRoutes : ["/"];
      const testedRoutes = [];
      const responsiveIssues = [];
      try {
        page = await backend.openPage();
        await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
        const rows = [];
        for (const route of routesToCapture) {
          let routeUrl = entryUrl;
          if (entryUrl && route !== "/" && !isFileTarget) {
            try {
              routeUrl = new URL(route, entryUrl).href;
            } catch {
              routeUrl = entryUrl;
            }
          }
          if (routeUrl && routeUrl !== "about:blank") {
            try {
              await page.navigate(routeUrl);
            } catch (err) {
              throw new FormforgeError(
                `Failed navigating browser to ${routeUrl}: ${err instanceof Error ? err.message : String(err)}`,
                "ENVIRONMENT_BLOCKED",
                EXIT_CODES.BLOCKED,
                { route, url: routeUrl },
              );
            }
          }
          testedRoutes.push(route);
          const resp = await inspectResponsiveMatrix(page, {
            route,
            fullMatrix: Boolean(opts["full-matrix"]),
            viewports: opts["full-matrix"] ? undefined : ALLOWED_EXPERIMENT_VIEWPORTS,
            captureScreenshots: true,
            projectDir,
          });
          responsiveIssues.push(...(resp.issues || []));
          if (resp.screenshots.length > 0) {
            rows.push({
              id: routeSlug(route),
              label: route,
              cells: resp.screenshots.map((s) => ({
                viewportWidth: s.width,
                label: s.label || `${s.width}px`,
                imagePath: s.path,
                fullResolutionPath: s.path,
              })),
            });
          }
        }

        if (rows.length === 0) {
          throw new FormforgeError(
            "Unable to capture screenshots for responsive contact sheet",
            "ENVIRONMENT_BLOCKED",
            EXIT_CODES.BLOCKED,
            { routes: routesToCapture },
          );
        }

        sheetResult = await generateContactSheet(
          backend,
          {
            title: "Formforge Responsive Contact Sheet",
            route: testedRoutes[0] || "/",
            mode: "responsive",
            rows,
          },
          { projectDir },
        );
      } finally {
        try {
          if (page) await page.close();
        } catch {
          // Ignore page close errors
        }
        try {
          await backend.close();
        } catch {
          // Ignore backend close errors
        }
      }

      const combinedLimitations = [...new Set([...limitations, ...(sheetResult.limitations || [])])];
      const data = {
        ...sheetResult,
        contactSheetMode: sheetResult.mode,
        mode: "contact-sheet",
        verificationTier: backend.verificationTier,
        transport: backend.transport,
        transportDegraded: backend.transportDegraded,
        degradedReason: backend.degradedReason,
        executablePath: backend.executablePath || null,
        targetUrl: entryUrl,
        projectDir,
        routesTested: testedRoutes,
        issues: responsiveIssues,
        limitations: combinedLimitations,
      };

      const envelope = await buildEnvelope({
        command: "verify",
        ok: true,
        exitCode: EXIT_CODES.OK,
        durationMs: timer.elapsedMs(),
        data,
        warnings,
        projectDir,
        summaryProjector: summarizeVerifyPayload,
      });
      return { envelope, exitCode: envelope.exitCode };
    }

    const desktopViewport = { width: 1440, height: 900, deviceScaleFactor: 1 };
    let page = null;
    const routeReports = [];
    let discoveredSummary = {
      routesDiscovered: [],
      routesToTest: [],
      untestedRoutes: [],
      untestedCriticalRequirements: [],
    };
    const totalCounts = {
      interactiveDiscovered: 0,
      interactiveProbed: 0,
      interactiveVerified: 0,
    };
    const viewportsTestedSet = new Set();

    try {
      page = await backend.openPage();
      await page.setViewport(desktopViewport);

      const initialTargetUrl = entryUrl || "about:blank";
      if (initialTargetUrl !== "about:blank") {
        try {
          await page.navigate(initialTargetUrl);
        } catch (err) {
          throw new FormforgeError(
            `Failed navigating browser to ${initialTargetUrl}: ${err instanceof Error ? err.message : String(err)}`,
            "ENVIRONMENT_BLOCKED",
            EXIT_CODES.BLOCKED,
            { url: initialTargetUrl },
          );
        }
      }

      const routePlan = await discoverAndPrioritizeRoutes(page, {
        maxRoutes,
        explicitRoutes,
        baseUrl: entryUrl || undefined,
      });
      discoveredSummary = {
        routesDiscovered: routePlan.routesDiscovered,
        routesToTest: [...routePlan.routesToTest],
        untestedRoutes: [...routePlan.untestedRoutes],
        untestedCriticalRequirements: [...routePlan.untestedCriticalRequirements],
      };

      const routesToExecute =
        routePlan.routesToTest.length > 0 ? routePlan.routesToTest : ["/"];

      const testedRoutes = [];
      let netConsoleIssueIdx = 1;

      for (const route of routesToExecute) {
        let routeUrl = entryUrl;
        if (entryUrl) {
          if (isFileTarget) {
            if (route !== "/" && route !== "/index.html") {
              const relCandidate = path.resolve(resolvedDir || path.dirname(fileURLToPath(entryUrl)), route.replace(/^\/+/, ""));
              if (fs.existsSync(relCandidate) && fs.statSync(relCandidate).isFile() && /\.(html?|xhtml)$/i.test(relCandidate)) {
                routeUrl = pathToFileURL(relCandidate).href;
              } else {
                discoveredSummary.untestedRoutes.push({
                  route,
                  reason: "FILE_URL_ROUTE_UNSUPPORTED",
                });
                continue;
              }
            }
          } else {
            try {
              routeUrl = new URL(route, entryUrl).href;
            } catch {
              routeUrl = entryUrl;
            }
          }
        }

        if (typeof page.clearCollectors === "function") {
          page.clearCollectors();
        }
        if (routeUrl && routeUrl !== "about:blank") {
          try {
            await page.navigate(routeUrl);
          } catch (err) {
            throw new FormforgeError(
              `Failed navigating to route ${route} (${routeUrl}): ${err instanceof Error ? err.message : String(err)}`,
              "ENVIRONMENT_BLOCKED",
              EXIT_CODES.BLOCKED,
              { route, url: routeUrl },
            );
          }
        }

        testedRoutes.push(route);
        await page.setViewport(desktopViewport);

        const domObs = await page.evaluate(browserExtractDomSnapshot, { route });
        const a11yRes = await runA11yVerification(page, {
          projectDir,
          route,
          viewport: desktopViewport,
          includeReducedMotion: true,
        });
        const fontsRes = await verifyRenderedFonts(page, {
          route,
          viewport: desktopViewport,
        });
        const perfRes = await collectPerformanceMetrics(page, {
          route,
          browser: `${backend.verificationTier}:${backend.transport}`,
          viewport: desktopViewport,
          observeWindowMs: 80,
          frameSampleCount: 4,
        });
        const substanceRes = evaluateVisualSubstance(domObs, {
          route,
          direction,
          visualManifest,
        });
        const copyRes = lintCopy(domObs, {
          route,
          isRtl: Boolean(domObs?.isRtl),
        });

        let siteOrigin = null;
        if (routeUrl && (routeUrl.startsWith("http://") || routeUrl.startsWith("https://"))) {
          siteOrigin = new URL(routeUrl).origin;
        }
        const netEntriesForRuv = typeof page.getNetworkEntries === "function" ? page.getNetworkEntries() : [];
        const networkUrls = netEntriesForRuv.map((n) => n?.url).filter(Boolean);
        const ruvRes = verifyReferenceUtilization({
          route,
          viewport: desktopViewport,
          siteOrigin,
          direction,
          visualManifest,
          observedUrls: networkUrls,
          cssUrls: domObs?.cssUrls || [],
          domImages: domObs?.domImages || [],
          projectPalette: domObs?.renderedPalette || null,
          projectCopy: domObs?.renderedCopy || null,
        });

        const responsiveRes = await inspectResponsiveMatrix(page, {
          route,
          fullMatrix: Boolean(opts["full-matrix"]),
          captureScreenshots: Boolean(opts.screenshots && projectDir),
          projectDir,
        });
        for (const w of responsiveRes.viewportsTested || []) {
          viewportsTestedSet.add(w);
        }
        for (const shot of responsiveRes.screenshots || []) {
          if (shot?.pointer) browserEvidencePointers.push(shot.pointer);
        }

        await page.setViewport(desktopViewport);
        const probeRes = await runProbeV3(page, {
          route,
          viewport: desktopViewport,
          settleTimeoutMs,
        });
        totalCounts.interactiveDiscovered += probeRes.discoveredCount ?? 0;
        totalCounts.interactiveProbed += probeRes.probedCount ?? 0;
        totalCounts.interactiveVerified +=
          (probeRes.interactions || []).filter((i) => i.status === "VERIFIED_TRANSITION").length;

        const netSummary = summarizeNetworkEntries(
          typeof page.getNetworkEntries === "function" ? page.getNetworkEntries() : [],
          routeUrl,
        );
        const conSummary = classifyConsoleEntries(
          typeof page.getConsoleEntries === "function" ? page.getConsoleEntries() : [],
        );
        const netConIssues = buildNetworkAndConsoleIssues({
          route,
          viewport: desktopViewport,
          networkSummary: netSummary,
          consoleSummary: conSummary,
          nextIndex: netConsoleIssueIdx,
        });
        netConsoleIssueIdx += netConIssues.length;

        if (!fontsRes.cdpAvailable) {
          limitations.push(`Route ${route}: CDP platform font inspection unavailable in current browser transport.`);
        }
        if (a11yRes.axeStatus && a11yRes.axeStatus !== "AVAILABLE") {
          limitations.push(`Route ${route}: Optional axe-core not installed; used built-in DOM/WCAG/focus/reduced-motion inspection (${a11yRes.axeStatus}).`);
        }

        const routeIssues = [
          ...netConIssues,
          ...(probeRes.issues || []),
          ...(responsiveRes.issues || []),
          ...(a11yRes.issues || []),
          ...(fontsRes.issues || []),
          ...(perfRes.issues || []),
          ...(ruvRes.issues || []),
          ...(substanceRes.issues || []),
          ...(copyRes.issues || []),
        ];
        allIssues.push(...routeIssues);

        routeReports.push({
          route,
          url: routeUrl,
          probe: {
            discoveredCount: probeRes.discoveredCount,
            probedCount: probeRes.probedCount,
            skippedCount: probeRes.skippedCount,
            issueCount: (probeRes.issues || []).length,
          },
          responsive: {
            viewportsTested: responsiveRes.viewportsTested,
            issueCount: (responsiveRes.issues || []).length,
          },
          accessibility: {
            axeStatus: a11yRes.axeStatus,
            ok: a11yRes.ok,
            wcagFailedCount: a11yRes.contrast?.wcagNormative?.failedCount ?? 0,
          },
          fonts: {
            status: fontsRes.status,
            cdpAvailable: fontsRes.cdpAvailable,
            declaredFamilies: fontsRes.declaredFamilies,
            actuallyRenderedFamilies: fontsRes.actuallyRenderedFamilies,
          },
          performance: {
            ttfbMs: perfRes.navigation?.ttfbMs ?? null,
            firstContentfulPaintMs: perfRes.paint?.firstContentfulPaintMs ?? null,
            cls: perfRes.observers?.cls?.value ?? null,
          },
          ruv: {
            ok: ruvRes.ok,
            hardFailCount: ruvRes.hardFailCount,
            reviewSignalCount: ruvRes.reviewSignalCount,
          },
          substance: substanceRes.summary,
          copy: copyRes.counts,
        });
      }

      discoveredSummary.routesToTest = testedRoutes;
    } finally {
      try {
        if (page) await page.close();
      } catch {
        // Ignore page close errors
      }
      try {
        await backend.close();
      } catch {
        // Ignore backend close errors
      }
    }

    if (hasLocalSourceTarget) {
      const staticRes = runStaticVerification({
        projectDir,
        outDir: null,
        sarif: false,
        toolVersion: "6.0.0-rc.1",
      });
      allIssues.push(...staticRes.issues);
    }

    // Validate issues cleanly against issue.schema.json when present
    for (const issue of allIssues) {
      const check = validateSchema("issue.schema.json", issue);
      if (!check.valid) {
        warnings.push(`Issue "${issue.id || issue.ruleId}" schema warning: ${check.errors[0]?.message || "invalid"}`);
      }
    }

    let sarifPath = null;
    if (opts.sarif && projectDir) {
      const sarifReport = buildSarifReport({
        issues: allIssues,
        toolVersion: "6.0.0-rc.1",
        baseDir: projectDir,
      });
      ensureDir(runtimePaths.artifacts, { projectDir });
      const writtenSarif = writeJsonAtomic(
        path.join(runtimePaths.artifacts, "verify-report.sarif.json"),
        sarifReport,
        { projectDir },
      );
      sarifPath = writtenSarif.path;
    }

    const dedupLimitations = [...new Set(limitations)];
    const hasBlockingFailure = allIssues.some(
      (i) => i.status === "CONFIRMED" && ["BLOCKER", "CRITICAL", "MAJOR"].includes(i.severity),
    );
    const exitCode = hasBlockingFailure ? EXIT_CODES.CHECK_FAILED : EXIT_CODES.OK;

    const data = {
      verificationTier: backend.verificationTier,
      transport: backend.transport,
      transportDegraded: backend.transportDegraded,
      degradedReason: backend.degradedReason,
      executablePath: backend.executablePath || null,
      targetUrl: entryUrl,
      projectDir,
      routesDiscovered: discoveredSummary.routesDiscovered,
      routesTested: discoveredSummary.routesToTest,
      untestedRoutes: discoveredSummary.untestedRoutes,
      untestedCriticalRequirements: discoveredSummary.untestedCriticalRequirements,
      coverage: {
        routesDiscoveredCount: discoveredSummary.routesDiscovered.length,
        routesTestedCount: discoveredSummary.routesToTest.length,
        interactiveDiscoveredCount: totalCounts.interactiveDiscovered,
        interactiveProbedCount: totalCounts.interactiveProbed,
        interactiveVerifiedCount: totalCounts.interactiveVerified,
        viewportsTested: [...viewportsTestedSet],
      },
      routeReports,
      issues: allIssues,
      browserEvidencePointers,
      sarifPath,
      limitations: dedupLimitations,
    };

    const envelope = await buildEnvelope({
      command: "verify",
      ok: exitCode === EXIT_CODES.OK,
      exitCode,
      durationMs: timer.elapsedMs(),
      data,
      warnings,
      projectDir,
      summaryProjector: summarizeVerifyPayload,
    });
    return { envelope, exitCode: envelope.exitCode };
  } catch (err) {
    if (err instanceof ArgParseError) {
      const envelope = buildErrorEnvelope({
        command: "verify",
        code: err.code,
        message: err.message,
        exitCode: EXIT_CODES.BAD_ARGS,
        durationMs: timer.elapsedMs(),
        details: err.details,
      });
      return { envelope, exitCode: envelope.exitCode };
    }

    if (err instanceof FormforgeError) {
      const envelope = buildErrorEnvelope({
        command: "verify",
        code: err.code,
        message: err.message,
        exitCode: err.exitCode,
        durationMs: timer.elapsedMs(),
        details: err.details,
      });
      return { envelope, exitCode: envelope.exitCode };
    }

    const envelope = buildErrorEnvelope({
      command: "verify",
      code: "INTERNAL_ERROR",
      message: err instanceof Error ? err.message : String(err),
      exitCode: EXIT_CODES.INTERNAL_ERROR,
      durationMs: timer.elapsedMs(),
    });
    return { envelope, exitCode: envelope.exitCode };
  }
}

// ============================================================================
// Formforge v6.0.0-alpha.6 Live Visual Inspection, Browser Experiments & Selection
// ============================================================================

const SAFE_ID_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/;
const CSS_PROP_NAME_RE = /^(?:--[a-zA-Z0-9_-]+|[a-z][a-z0-9-]*)$/;
const WHITELISTED_RUNTIME_FONT_HOSTS = new Set([
  "fonts.googleapis.com",
  "fonts.gstatic.com",
  "api.fontshare.com",
  "cdn.fontshare.com",
]);

const UNSAFE_CSS_JS_PATTERNS = [
  { re: /<\s*script\b/i, reason: "Inline <script tag is forbidden in experiment payloads" },
  { re: /<\/\s*style\b/i, reason: "Closing </style tag is forbidden in experiment payloads" },
  { re: /javascript\s*:/i, reason: "javascript: URI scheme is forbidden" },
  { re: /vbscript\s*:/i, reason: "vbscript: URI scheme is forbidden" },
  { re: /expression\s*\(/i, reason: "CSS expression() is forbidden" },
  { re: /\bon[a-z0-9_]+\s*=/i, reason: "Inline event handler attributes (on*=) are forbidden" },
  { re: /\beval\s*\(/i, reason: "eval() is forbidden in experiment payloads" },
  { re: /\bFunction\s*\(/i, reason: "Function() constructor is forbidden in experiment payloads" },
  { re: /-moz-binding\s*:/i, reason: "-moz-binding is forbidden" },
  { re: /\bbehavior\s*:/i, reason: "CSS behavior property is forbidden" },
  { re: /@import\b/i, reason: "@import rules are forbidden in experiment stylesheets" },
];

function sanitizeExperimentId(rawId, label = "id") {
  if (typeof rawId !== "string" || rawId.trim().length === 0) {
    throw badArgs(`${label} must be a non-empty string`, { field: label, received: rawId });
  }
  const trimmed = rawId.trim();
  if (!SAFE_ID_RE.test(trimmed) || trimmed.includes("..")) {
    throw badArgs(
      `${label} must match /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/ without path traversal`,
      { field: label, received: rawId },
    );
  }
  return trimmed;
}

function defaultViewportHeightForWidth(width) {
  if (width === 1440) return 900;
  if (width === 768) return 1024;
  if (width === 320) return 568;
  if (width === 390) return 844;
  if (width === 1024) return 768;
  if (width === 1920) return 1080;
  return 900;
}

function normalizeExperimentViewports(rawViewports) {
  if (rawViewports === undefined || rawViewports === null) {
    return ALLOWED_EXPERIMENT_VIEWPORTS.map((vp) => ({ ...vp }));
  }
  if (!Array.isArray(rawViewports) || rawViewports.length === 0) {
    throw badArgs("viewports must be a non-empty array when provided", { viewports: rawViewports });
  }

  const normalized = [];
  const seen = new Set();
  for (const item of rawViewports) {
    let width;
    let height;
    let label;
    if (typeof item === "number") {
      width = item;
      height = defaultViewportHeightForWidth(width);
      label = `vp-${width}x${height}`;
    } else if (item && typeof item === "object") {
      width = item.width;
      height = item.height !== undefined ? item.height : defaultViewportHeightForWidth(width);
      label = typeof item.label === "string" && item.label.trim() ? item.label.trim() : `vp-${width}x${height}`;
    } else {
      throw badArgs("Each viewport entry must be a width number or { width, height } object", { item });
    }

    if (!Number.isInteger(width) || width < 320 || width > 3840) {
      throw badArgs(`Viewport width must be an integer between 320 and 3840 (received ${width})`, {
        width,
        allowedRange: "320..3840",
      });
    }
    if (!Number.isInteger(height) || height < 200 || height > 3840) {
      throw badArgs(`Viewport height must be an integer between 200 and 3840 (received ${height})`, {
        height,
        allowedRange: "200..3840",
      });
    }
    const key = `${width}x${height}`;
    if (!seen.has(key)) {
      seen.add(key);
      normalized.push({ width, height, label });
    }
  }
  return normalized;
}

function assertNoUnsafePatterns(text, fieldName) {
  for (const { re, reason } of UNSAFE_CSS_JS_PATTERNS) {
    if (re.test(text)) {
      throw badArgs(`Unsafe experiment payload in ${fieldName}: ${reason}`, {
        field: fieldName,
        reason,
      });
    }
  }
}

function isApprovedExperimentUrl(rawUrl, allowedOrigins = []) {
  const cleaned = String(rawUrl || "").trim().replace(/^(['"])(.*)\1$/, "$2").trim();
  if (!cleaned) return { ok: false, reason: "Empty URL is not allowed" };
  for (const { re, reason } of UNSAFE_CSS_JS_PATTERNS) {
    if (re.test(cleaned)) {
      return { ok: false, reason };
    }
  }
  if (cleaned.startsWith("//")) {
    return { ok: false, reason: "Protocol-relative external URLs (//...) are forbidden" };
  }
  if (/^data:/i.test(cleaned)) {
    const safeData = /^data:(?:image\/(?:png|jpeg|jpg|webp|avif|gif)|font\/(?:woff2|woff|ttf|otf));base64,[a-zA-Z0-9+/=]+$/i;
    if (!safeData.test(cleaned)) {
      return { ok: false, reason: "Only base64 raster image or font data: URIs are permitted" };
    }
    return { ok: true, url: cleaned };
  }
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(cleaned)) {
    let parsed;
    try {
      parsed = new URL(cleaned);
    } catch {
      return { ok: false, reason: `Malformed URL: ${cleaned}` };
    }
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return { ok: false, reason: `Disallowed URL scheme "${parsed.protocol}"` };
    }
    const host = parsed.hostname.toLowerCase();
    const isLoopback = host === "127.0.0.1" || host === "localhost" || host === "::1" || host === "[::1]";
    const isWhitelistedFont = WHITELISTED_RUNTIME_FONT_HOSTS.has(host);
    const isSameOrigin = allowedOrigins.includes(parsed.origin);
    if (!isLoopback && !isWhitelistedFont && !isSameOrigin) {
      return {
        ok: false,
        reason: `Unapproved external URL host "${parsed.hostname}" (only loopback, same-origin, or whitelisted runtime font CDNs are permitted)`,
      };
    }
    return { ok: true, url: cleaned };
  }
  // Relative URL path
  return { ok: true, url: cleaned };
}

function validateCssStringSafety(rawStr, fieldName, allowedOrigins = []) {
  if (typeof rawStr !== "string" || rawStr.trim().length === 0) {
    throw badArgs(`${fieldName} must be a non-empty string`, { field: fieldName, received: rawStr });
  }
  const str = rawStr.trim();
  assertNoUnsafePatterns(str, fieldName);

  // Validate every url(...) call before stripping them for delimiter checks
  const urlCallRe = /url\(\s*([^)]*?)\s*\)/gi;
  let match;
  while ((match = urlCallRe.exec(str)) !== null) {
    const check = isApprovedExperimentUrl(match[1], allowedOrigins);
    if (!check.ok) {
      throw badArgs(`Unsafe URL in ${fieldName}: ${check.reason}`, {
        field: fieldName,
        url: match[1],
        reason: check.reason,
      });
    }
  }

  const withoutUrls = str.replace(urlCallRe, "url()");
  if (/[{}<>]/.test(withoutUrls) || withoutUrls.includes(";")) {
    throw badArgs(
      `${fieldName} contains forbidden CSS block or statement delimiters ({, }, <, >, ;)`,
      { field: fieldName, value: str },
    );
  }
  return str;
}

function validateCssSelectorSafety(rawSelector, fieldName = "selector") {
  if (typeof rawSelector !== "string" || rawSelector.trim().length === 0) {
    throw badArgs(`${fieldName} must be a non-empty CSS selector string`, {
      field: fieldName,
      received: rawSelector,
    });
  }
  const sel = rawSelector.trim();
  assertNoUnsafePatterns(sel, fieldName);
  if (/[{}<>]/.test(sel) || sel.includes(";")) {
    throw badArgs(`${fieldName} contains forbidden characters ({, }, <, >, ;)`, {
      field: fieldName,
      selector: sel,
    });
  }
  return sel;
}

function validateCssPropertySafety(rawProp, fieldName = "property") {
  if (typeof rawProp !== "string" || rawProp.trim().length === 0) {
    throw badArgs(`${fieldName} must be a non-empty CSS property name`, {
      field: fieldName,
      received: rawProp,
    });
  }
  const prop = rawProp.trim();
  assertNoUnsafePatterns(prop, fieldName);
  if (!CSS_PROP_NAME_RE.test(prop)) {
    throw badArgs(`Invalid CSS property name "${prop}" in ${fieldName}`, {
      field: fieldName,
      property: prop,
    });
  }
  return prop;
}

/**
 * Validate an experiment specification before executing any browser mutations.
 *
 * @param {Record<string, any>} spec
 */
export function validateExperimentInput(spec) {
  if (!spec || typeof spec !== "object" || Array.isArray(spec)) {
    throw badArgs("Experiment spec must be a plain object", { received: typeof spec });
  }

  if (spec.schemaVersion !== "1.0.0") {
    throw badArgs(`Experiment schemaVersion must be "1.0.0" (received "${spec.schemaVersion}")`, {
      field: "schemaVersion",
      expected: "1.0.0",
      received: spec.schemaVersion,
    });
  }

  const experimentId = sanitizeExperimentId(spec.experimentId, "experimentId");

  if (typeof spec.route !== "string" || spec.route.trim().length === 0) {
    throw badArgs("Experiment route must be a non-empty string", { field: "route", received: spec.route });
  }
  const route = spec.route.trim();

  if (typeof spec.objective !== "string" || spec.objective.trim().length === 0) {
    throw badArgs("Experiment objective must be a non-empty string", {
      field: "objective",
      received: spec.objective,
    });
  }
  const objective = spec.objective.trim();

  let target = null;
  if (spec.target !== undefined && spec.target !== null) {
    if (typeof spec.target === "string") {
      target = { selector: validateCssSelectorSafety(spec.target, "target") };
    } else if (typeof spec.target === "object" && !Array.isArray(spec.target)) {
      const hasSelector = typeof spec.target.selector === "string" && spec.target.selector.trim().length > 0;
      const hasRole = typeof spec.target.role === "string" && spec.target.role.trim().length > 0;
      const hasSectionId = typeof spec.target.sectionId === "string" && spec.target.sectionId.trim().length > 0;
      if (!hasSelector && !hasRole && !hasSectionId) {
        throw badArgs("Experiment target object must specify selector, role, or sectionId", {
          field: "target",
          received: spec.target,
        });
      }
      target = {
        selector: hasSelector ? validateCssSelectorSafety(spec.target.selector, "target.selector") : null,
        role: hasRole ? spec.target.role.trim() : null,
        accessibleName:
          typeof spec.target.accessibleName === "string" && spec.target.accessibleName.trim()
            ? spec.target.accessibleName.trim()
            : null,
        sectionId: hasSectionId ? spec.target.sectionId.trim() : null,
      };
    } else {
      throw badArgs("Experiment target must be null, a selector string, or a target descriptor object", {
        field: "target",
      });
    }
  }

  const maxVariants = spec.maxVariants === undefined ? 3 : spec.maxVariants;
  if (!Number.isInteger(maxVariants) || maxVariants < 1 || maxVariants > 3) {
    throw badArgs(`Experiment maxVariants must be an integer between 1 and 3 (received ${maxVariants})`, {
      field: "maxVariants",
      expected: "1..3",
      received: maxVariants,
    });
  }

  if (!Array.isArray(spec.variants) || spec.variants.length === 0) {
    throw badArgs("Experiment variants must be a non-empty array", { field: "variants" });
  }
  if (spec.variants.length > 3 || spec.variants.length > maxVariants) {
    throw badArgs(
      `Experiment variants count (${spec.variants.length}) exceeds maximum allowed (${maxVariants})`,
      {
        field: "variants",
        maxVariants,
        receivedCount: spec.variants.length,
      },
    );
  }

  const viewports = normalizeExperimentViewports(spec.viewports);

  const allowedOrigins = [];
  if (typeof spec.baseUrl === "string" && spec.baseUrl.trim()) {
    try {
      allowedOrigins.push(new URL(spec.baseUrl.trim()).origin);
    } catch {
      throw badArgs(`Invalid baseUrl in experiment spec: ${spec.baseUrl}`, { field: "baseUrl" });
    }
  }
  if (Array.isArray(spec.allowedOrigins)) {
    for (const orig of spec.allowedOrigins) {
      if (typeof orig === "string" && orig.trim()) {
        allowedOrigins.push(orig.trim());
      }
    }
  }

  const seenVariantIds = new Set();
  const normalizedVariants = [];

  for (let vIdx = 0; vIdx < spec.variants.length; vIdx += 1) {
    const rawVariant = spec.variants[vIdx];
    if (!rawVariant || typeof rawVariant !== "object" || Array.isArray(rawVariant)) {
      throw badArgs(`Variant at index ${vIdx} must be an object`, { index: vIdx });
    }
    const variantId = sanitizeExperimentId(rawVariant.id, `variants[${vIdx}].id`);
    if (seenVariantIds.has(variantId)) {
      throw badArgs(`Duplicate variant.id "${variantId}" in experiment spec`, {
        field: `variants[${vIdx}].id`,
        variantId,
      });
    }
    seenVariantIds.add(variantId);

    if (!Array.isArray(rawVariant.changes) || rawVariant.changes.length === 0) {
      throw badArgs(`Variant "${variantId}" must include a non-empty changes array`, {
        variantId,
        field: `variants[${vIdx}].changes`,
      });
    }

    const normalizedChanges = [];
    for (let cIdx = 0; cIdx < rawVariant.changes.length; cIdx += 1) {
      const ch = rawVariant.changes[cIdx];
      const chPrefix = `variants[${vIdx}].changes[${cIdx}]`;
      if (!ch || typeof ch !== "object" || Array.isArray(ch)) {
        throw badArgs(`${chPrefix} must be an object`, { field: chPrefix });
      }

      const kind = ch.kind ? String(ch.kind).trim() : "css";
      if (!SUPPORTED_EXPERIMENT_CHANGE_KINDS.includes(kind)) {
        throw badArgs(
          `Unsupported experiment change kind "${kind}" in ${chPrefix} (expected one of: ${SUPPORTED_EXPERIMENT_CHANGE_KINDS.join(", ")})`,
          { field: `${chPrefix}.kind`, kind, supported: SUPPORTED_EXPERIMENT_CHANGE_KINDS },
        );
      }

      const selector = validateCssSelectorSafety(ch.selector, `${chPrefix}.selector`);

      if (kind === "css") {
        const property = validateCssPropertySafety(ch.property, `${chPrefix}.property`);
        const rawVal = typeof ch.value === "number" && Number.isFinite(ch.value) ? String(ch.value) : ch.value;
        const value = validateCssStringSafety(rawVal, `${chPrefix}.value`, allowedOrigins);
        normalizedChanges.push({ kind: "css", selector, property, value });
      } else if (kind === "image-crop") {
        const declarations = [];
        const addDecl = (propName, val) => {
          if (val !== undefined && val !== null) {
            const p = validateCssPropertySafety(propName, `${chPrefix}.${propName}`);
            const v = validateCssStringSafety(String(val), `${chPrefix}.${propName}`, allowedOrigins);
            declarations.push({ property: p, value: v });
          }
        };
        addDecl("object-fit", ch.objectFit);
        addDecl("object-position", ch.objectPosition);
        addDecl("aspect-ratio", ch.aspectRatio);
        if (ch.properties && typeof ch.properties === "object" && !Array.isArray(ch.properties)) {
          for (const [k, v] of Object.entries(ch.properties)) {
            addDecl(k, v);
          }
        }
        if (ch.property && ch.value !== undefined) {
          addDecl(ch.property, ch.value);
        }
        if (declarations.length === 0) {
          throw badArgs(
            `${chPrefix} (image-crop) must specify at least one of objectFit, objectPosition, aspectRatio, or properties`,
            { field: chPrefix },
          );
        }
        normalizedChanges.push({ kind: "image-crop", selector, declarations });
      } else if (kind === "image-candidate") {
        const rawSrc = ch.src ?? ch.candidateSrc ?? ch.value;
        if (typeof rawSrc !== "string" || rawSrc.trim().length === 0) {
          throw badArgs(`${chPrefix} (image-candidate) requires a non-empty src`, { field: `${chPrefix}.src` });
        }
        const urlCheck = isApprovedExperimentUrl(rawSrc.trim(), allowedOrigins);
        if (!urlCheck.ok) {
          throw badArgs(`Unsafe src in ${chPrefix}: ${urlCheck.reason}`, {
            field: `${chPrefix}.src`,
            src: rawSrc,
            reason: urlCheck.reason,
          });
        }
        const alt = ch.alt !== undefined && ch.alt !== null ? String(ch.alt) : undefined;
        if (alt !== undefined) assertNoUnsafePatterns(alt, `${chPrefix}.alt`);
        const declarations = [];
        if (ch.objectFit !== undefined) {
          declarations.push({
            property: "object-fit",
            value: validateCssStringSafety(String(ch.objectFit), `${chPrefix}.objectFit`, allowedOrigins),
          });
        }
        if (ch.objectPosition !== undefined) {
          declarations.push({
            property: "object-position",
            value: validateCssStringSafety(String(ch.objectPosition), `${chPrefix}.objectPosition`, allowedOrigins),
          });
        }
        normalizedChanges.push({
          kind: "image-candidate",
          selector,
          src: urlCheck.url,
          ...(alt !== undefined ? { alt } : {}),
          declarations,
        });
      } else if (kind === "motion") {
        const declarations = [];
        const addMotionDecl = (propName, val) => {
          if (val !== undefined && val !== null) {
            const p = validateCssPropertySafety(propName, `${chPrefix}.${propName}`);
            const v = validateCssStringSafety(String(val), `${chPrefix}.${propName}`, allowedOrigins);
            declarations.push({ property: p, value: v });
          }
        };
        if (ch.property && ch.value !== undefined) {
          addMotionDecl(ch.property, ch.value);
        }
        addMotionDecl("transition", ch.transition);
        addMotionDecl("transition-duration", ch.duration);
        addMotionDecl("transition-timing-function", ch.timingFunction);
        addMotionDecl("animation", ch.animation);
        addMotionDecl("transform", ch.transform);
        if (ch.properties && typeof ch.properties === "object" && !Array.isArray(ch.properties)) {
          for (const [k, v] of Object.entries(ch.properties)) {
            addMotionDecl(k, v);
          }
        }
        if (declarations.length === 0) {
          throw badArgs(`${chPrefix} (motion) must specify at least one CSS motion property/value`, {
            field: chPrefix,
          });
        }
        normalizedChanges.push({
          kind: "motion",
          selector,
          reducedMotionSafe: ch.reducedMotionSafe !== false,
          declarations,
        });
      }
    }

    normalizedVariants.push({
      id: variantId,
      label: typeof rawVariant.label === "string" && rawVariant.label.trim() ? rawVariant.label.trim() : variantId,
      hypothesis: typeof rawVariant.hypothesis === "string" ? rawVariant.hypothesis.trim() : null,
      changes: normalizedChanges,
    });
  }

  return {
    valid: true,
    schemaVersion: "1.0.0",
    experimentId,
    route,
    target,
    objective,
    viewports,
    maxVariants,
    variants: normalizedVariants,
  };
}

/**
 * Browser-side bounded diagnostic collector for `inspectLivePage`.
 * Must stay completely self-contained for `pageHandle.evaluate(...)`.
 */
function browserInspectLivePage(arg = {}) {
  const doc = globalThis.document;
  const win = globalThis.window;
  if (!doc || !win) {
    return { error: "NO_DOCUMENT", message: "Browser document/window unavailable" };
  }

  const cssPath = (el) => {
    if (!el || el.nodeType !== 1) return null;
    if (el.id) return `#${el.id}`;
    const tag = el.tagName ? el.tagName.toLowerCase() : "el";
    if (tag === "body" || tag === "html") return tag;
    const cls = typeof el.className === "string"
      ? el.className.trim().split(/\s+/).filter(Boolean).slice(0, 2).join(".")
      : "";
    const parent = el.parentElement;
    if (parent && parent.children) {
      const sameTag = Array.from(parent.children).filter((c) => c.tagName === el.tagName);
      if (sameTag.length > 1) {
        const idx = sameTag.indexOf(el) + 1;
        return cls ? `${tag}.${cls}:nth-of-type(${idx})` : `${tag}:nth-of-type(${idx})`;
      }
    }
    return cls ? `${tag}.${cls}` : tag;
  };

  const getAccessibleName = (el) => {
    if (!el) return "";
    const ariaLabel = (el.getAttribute("aria-label") || "").trim();
    if (ariaLabel) return ariaLabel;
    const labelledBy = (el.getAttribute("aria-labelledby") || "").trim();
    if (labelledBy) {
      const joined = labelledBy
        .split(/\s+/)
        .map((id) => doc.getElementById(id)?.textContent?.trim() || "")
        .filter(Boolean)
        .join(" ");
      if (joined) return joined;
    }
    const alt = (el.getAttribute("alt") || "").trim();
    if (alt) return alt;
    if (el.id) {
      const escapedId = typeof CSS !== "undefined" && typeof CSS.escape === "function"
        ? CSS.escape(el.id)
        : el.id.replace(/([^\w-])/g, "\\$1");
      const labelEl = doc.querySelector(`label[for="${escapedId}"]`);
      if (labelEl && labelEl.textContent?.trim()) return labelEl.textContent.trim();
    }
    const title = (el.getAttribute("title") || "").trim();
    if (title) return title;
    return (el.innerText || el.textContent || el.value || "").replace(/\s+/g, " ").trim();
  };

  const roleMatches = (el, role) => {
    const explicit = (el.getAttribute("role") || "").trim().toLowerCase();
    if (explicit) return explicit === role;
    const tag = el.tagName ? el.tagName.toLowerCase() : "";
    const type = (el.getAttribute("type") || "").toLowerCase();
    switch (role) {
      case "banner":
        return tag === "header" && !el.closest("article, aside, main, nav, section");
      case "navigation":
        return tag === "nav";
      case "main":
        return tag === "main";
      case "contentinfo":
        return tag === "footer" && !el.closest("article, aside, main, nav, section");
      case "complementary":
        return tag === "aside";
      case "region":
        return tag === "section" && Boolean(el.getAttribute("aria-label") || el.getAttribute("aria-labelledby"));
      case "heading":
        return /^h[1-6]$/.test(tag);
      case "button":
        return tag === "button" || (tag === "input" && ["button", "submit", "reset"].includes(type));
      case "link":
        return (tag === "a" || tag === "area") && el.hasAttribute("href");
      case "img":
        return tag === "img" && el.getAttribute("alt") !== "";
      case "list":
        return tag === "ul" || tag === "ol";
      case "listitem":
        return tag === "li";
      case "textbox":
        return tag === "textarea" || (tag === "input" && ["", "text", "email", "search", "tel", "url", "password"].includes(type));
      case "checkbox":
        return tag === "input" && type === "checkbox";
      case "radio":
        return tag === "input" && type === "radio";
      case "combobox":
        return tag === "select";
      case "article":
        return tag === "article";
      case "form":
        return tag === "form";
      case "dialog":
        return tag === "dialog";
      default:
        return false;
    }
  };

  // Overlay injection / cleanup mode
  if (arg.op === "injectOverlays") {
    for (const existing of doc.querySelectorAll("[data-formforge-overlay]")) {
      existing.remove();
    }
    const selectors = Array.isArray(arg.selectors) ? arg.selectors : [];
    const targetEls = [];
    for (const sel of selectors.slice(0, 12)) {
      try {
        const el = doc.querySelector(sel);
        if (el) targetEls.push({ sel, el });
      } catch {
        // Ignore invalid selector
      }
    }
    if (targetEls.length === 0 && doc.body) {
      for (const sec of Array.from(doc.querySelectorAll("header, main, section, footer")).slice(0, 8)) {
        targetEls.push({ sel: cssPath(sec) || sec.tagName.toLowerCase(), el: sec });
      }
    }
    let injected = 0;
    for (const item of targetEls) {
      const r = item.el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) continue;
      const box = doc.createElement("div");
      box.setAttribute("data-formforge-overlay", "true");
      box.style.cssText = [
        "position:fixed",
        `left:${Math.round(r.left)}px`,
        `top:${Math.round(r.top)}px`,
        `width:${Math.round(r.width)}px`,
        `height:${Math.round(r.height)}px`,
        "border:2px dashed #ff3b30",
        "background:rgba(255,59,48,0.06)",
        "pointer-events:none",
        "z-index:2147483647",
        "box-sizing:border-box",
      ].join(";");
      const tag = doc.createElement("span");
      tag.setAttribute("data-formforge-overlay", "badge");
      tag.textContent = `${item.sel} (${Math.round(r.width)}x${Math.round(r.height)})`;
      tag.style.cssText = "position:absolute;top:0;left:0;background:#ff3b30;color:#fff;font:11px/1.2 monospace;padding:2px 4px;";
      box.appendChild(tag);
      doc.body?.appendChild(box);
      injected += 1;
    }
    return {
      injected,
      overlayCount: doc.querySelectorAll("[data-formforge-overlay]").length,
    };
  }

  if (arg.op === "removeOverlays") {
    for (const existing of doc.querySelectorAll("[data-formforge-overlay]")) {
      existing.remove();
    }
    return {
      remainingOverlays: doc.querySelectorAll("[data-formforge-overlay]").length,
    };
  }

  if (arg.op === "countOverlays") {
    return {
      remainingOverlays: doc.querySelectorAll("[data-formforge-overlay]").length,
    };
  }

  // Resolve target query
  const targetQuery = arg.targetQuery || {};
  const isFullRoute = !targetQuery.selector && !targetQuery.role && !targetQuery.sectionId;
  let matched = [];

  if (!isFullRoute) {
    if (targetQuery.selector) {
      let nodeList;
      try {
        nodeList = doc.querySelectorAll(targetQuery.selector);
      } catch (err) {
        return {
          error: "INVALID_SELECTOR",
          message: err instanceof Error ? err.message : String(err),
        };
      }
      matched = Array.from(nodeList);
    } else if (targetQuery.sectionId) {
      const sid = targetQuery.sectionId;
      const set = new Set();
      const byId = doc.getElementById(sid);
      if (byId) set.add(byId);
      for (const el of doc.querySelectorAll("*")) {
        if (
          el.getAttribute("data-section-id") === sid ||
          el.getAttribute("data-section") === sid
        ) {
          set.add(el);
        }
      }
      matched = Array.from(set);
    } else if (targetQuery.role) {
      const wantedRole = String(targetQuery.role).trim().toLowerCase();
      const wantedName = targetQuery.accessibleName
        ? String(targetQuery.accessibleName).trim().toLowerCase()
        : null;
      const candidates = Array.from(doc.querySelectorAll("*")).filter((el) => roleMatches(el, wantedRole));
      matched = wantedName
        ? candidates.filter((el) => getAccessibleName(el).toLowerCase() === wantedName)
        : candidates;
    }

    if (matched.length === 0) {
      return {
        error: "TARGET_NOT_FOUND",
        matchCount: 0,
        matchedSelectors: [],
      };
    }
    if (matched.length > 1 && !arg.allowMultiple) {
      return {
        error: "AMBIGUOUS_TARGET",
        matchCount: matched.length,
        matchedSelectors: matched.slice(0, 20).map((el) => cssPath(el)),
      };
    }
  }

  const scopeRoots = isFullRoute
    ? [doc.body || doc.documentElement].filter(Boolean)
    : matched.slice(0, 25);

  const vw = win.innerWidth || doc.documentElement?.clientWidth || 0;
  const vh = win.innerHeight || doc.documentElement?.clientHeight || 0;
  const scrollWidth = doc.documentElement?.scrollWidth || vw;
  const scrollHeight = doc.documentElement?.scrollHeight || vh;
  const horizontalOverflowPx = Math.max(0, Math.round(scrollWidth - vw));

  const queryScope = (sel) => {
    const out = [];
    const seen = new Set();
    for (const root of scopeRoots) {
      if (root.matches && root.matches(sel) && !seen.has(root)) {
        seen.add(root);
        out.push(root);
      }
      if (root.querySelectorAll) {
        for (const el of root.querySelectorAll(sel)) {
          if (!seen.has(el)) {
            seen.add(el);
            out.push(el);
          }
        }
      }
    }
    return out;
  };

  const toRect = (r) => ({
    x: Math.round(r.x * 100) / 100,
    y: Math.round(r.y * 100) / 100,
    width: Math.round(r.width * 100) / 100,
    height: Math.round(r.height * 100) / 100,
    top: Math.round(r.top * 100) / 100,
    left: Math.round(r.left * 100) / 100,
    right: Math.round(r.right * 100) / 100,
    bottom: Math.round(r.bottom * 100) / 100,
  });

  const isClipped = (el, r) => {
    let cur = el.parentElement;
    while (cur && cur !== doc.documentElement) {
      const cs = win.getComputedStyle(cur);
      if (cs && ["hidden", "clip"].includes(cs.overflowX || cs.overflow)) {
        const pr = cur.getBoundingClientRect();
        if (r.right > pr.right + 1 || r.left < pr.left - 1) return true;
      }
      if (cs && ["hidden", "clip"].includes(cs.overflowY || cs.overflow)) {
        const pr = cur.getBoundingClientRect();
        if (r.bottom > pr.bottom + 1 || r.top < pr.top - 1) return true;
      }
      cur = cur.parentElement;
    }
    return false;
  };

  const aboveFoldRatio = (r) => {
    if (r.height <= 0 || vh <= 0) return 0;
    const visTop = Math.max(0, r.top);
    const visBottom = Math.min(vh, r.bottom);
    const visH = Math.max(0, visBottom - visTop);
    return Math.round((visH / r.height) * 1000) / 1000;
  };

  // Target bounding boxes
  const targetBoxes = (isFullRoute ? queryScope("main, header, section, footer").slice(0, 12) : scopeRoots).map((el) => {
    const r = el.getBoundingClientRect();
    const cs = win.getComputedStyle(el);
    return {
      selector: cssPath(el),
      tagName: el.tagName?.toLowerCase() || null,
      rect: toRect(r),
      visible: cs.display !== "none" && cs.visibility !== "hidden" && r.width > 0 && r.height > 0,
      clipped: isClipped(el, r),
      inViewport: r.bottom > 0 && r.top < vh && r.right > 0 && r.left < vw,
      aboveTheFoldRatio: aboveFoldRatio(r),
    };
  });

  // Composition
  const compositionRoots = isFullRoute
    ? queryScope("body, main, header, section, footer, [data-section], [data-section-id]").slice(0, 15)
    : scopeRoots;
  const composition = compositionRoots.map((el) => {
    const r = el.getBoundingClientRect();
    const cs = win.getComputedStyle(el);
    return {
      selector: cssPath(el),
      tagName: el.tagName?.toLowerCase() || null,
      display: cs.display || null,
      gridTemplateColumns: cs.gridTemplateColumns && cs.gridTemplateColumns !== "none" ? cs.gridTemplateColumns : null,
      flexDirection: cs.display?.includes("flex") ? cs.flexDirection : null,
      gap: cs.gap && cs.gap !== "normal" ? cs.gap : null,
      sectionHeight: Math.round(r.height * 100) / 100,
      aboveTheFoldRatio: aboveFoldRatio(r),
    };
  });

  // Overflow elements
  const overflowElements = [];
  for (const el of queryScope("*").slice(0, 250)) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0 && (r.right > vw + 1 || r.left < -1)) {
      overflowElements.push({
        selector: cssPath(el),
        right: Math.round(r.right),
        left: Math.round(r.left),
        overflowPx: Math.round(Math.max(r.right - vw, -r.left)),
      });
      if (overflowElements.length >= 15) break;
    }
  }

  // Typography & Heading hierarchy
  const textEls = queryScope("h1, h2, h3, h4, h5, h6, p, li, blockquote, label, a, button, span");
  const typographySamples = [];
  const rawContrastSamples = [];
  const seenTextSelectors = new Set();

  for (const el of textEls) {
    if (typographySamples.length >= 25) break;
    const r = el.getBoundingClientRect();
    const cs = win.getComputedStyle(el);
    if (cs.display === "none" || cs.visibility === "hidden" || r.width <= 0 || r.height <= 0) continue;
    const txt = (el.innerText || el.textContent || "").replace(/\s+/g, " ").trim();
    if (!txt) continue;
    const sel = cssPath(el);
    if (seenTextSelectors.has(sel)) continue;
    seenTextSelectors.add(sel);

    const fontSizePx = parseFloat(cs.fontSize) || 16;
    const rawLh = parseFloat(cs.lineHeight);
    const lineHeightPx = Number.isFinite(rawLh) ? rawLh : Math.round(fontSizePx * 1.2 * 100) / 100;
    const lineHeightRatio = fontSizePx > 0 ? Math.round((lineHeightPx / fontSizePx) * 1000) / 1000 : null;
    const lineCount = lineHeightPx > 0 ? Math.max(1, Math.round(r.height / lineHeightPx)) : 1;
    const estimatedCharsPerLine = fontSizePx > 0 ? Math.round((r.width / (fontSizePx * 0.52)) * 10) / 10 : null;

    typographySamples.push({
      selector: sel,
      tagName: el.tagName.toLowerCase(),
      fontFamily: cs.fontFamily || null,
      fontSize: cs.fontSize || null,
      fontSizePx: Math.round(fontSizePx * 100) / 100,
      fontWeight: cs.fontWeight || null,
      lineHeight: cs.lineHeight || null,
      lineHeightRatio,
      letterSpacing: cs.letterSpacing || null,
      measurePx: Math.round(r.width * 100) / 100,
      estimatedCharsPerLine,
      lineCount,
      isWrapped: lineCount > 1,
    });

    if (rawContrastSamples.length < 20) {
      const bgLayers = [];
      let cur = el;
      while (cur && cur.nodeType === 1 && bgLayers.length < 10) {
        const curStyle = win.getComputedStyle(cur);
        bgLayers.push({
          backgroundColor: curStyle.backgroundColor,
          backgroundImage: curStyle.backgroundImage,
        });
        cur = cur.parentElement;
      }
      bgLayers.push({ backgroundColor: "rgb(255, 255, 255)", backgroundImage: "none" });
      rawContrastSamples.push({
        id: `inspect-contrast-${rawContrastSamples.length + 1}`,
        selector: sel,
        tagName: el.tagName.toLowerCase(),
        textSample: txt.slice(0, 60),
        fg: cs.color,
        bg: cs.backgroundColor,
        backgroundImage: cs.backgroundImage,
        backgroundLayers: bgLayers,
        fontSizePx,
        fontWeight: cs.fontWeight,
      });
    }
  }

  const headingEls = queryScope("h1, h2, h3, h4, h5, h6");
  const headings = [];
  const skippedLevels = [];
  let prevLevel = 0;
  let h1Count = 0;
  for (const h of headingEls.slice(0, 30)) {
    const level = Number(h.tagName.slice(1));
    if (level === 1) h1Count += 1;
    const cs = win.getComputedStyle(h);
    headings.push({
      selector: cssPath(h),
      tagName: h.tagName.toLowerCase(),
      level,
      textSample: (h.innerText || h.textContent || "").replace(/\s+/g, " ").trim().slice(0, 80),
      fontSizePx: parseFloat(cs.fontSize) || null,
    });
    if (prevLevel > 0 && level > prevLevel + 1) {
      skippedLevels.push({ from: `h${prevLevel}`, to: `h${level}`, selector: cssPath(h) });
    }
    prevLevel = level;
  }

  // Media observations
  const mediaEls = queryScope("img, video, picture, svg").slice(0, 20);
  const mediaObservations = mediaEls.map((m) => {
    const tag = m.tagName.toLowerCase();
    const r = m.getBoundingClientRect();
    const cs = win.getComputedStyle(m);
    const nw = tag === "img" ? m.naturalWidth || 0 : tag === "video" ? m.videoWidth || 0 : 0;
    const nh = tag === "img" ? m.naturalHeight || 0 : tag === "video" ? m.videoHeight || 0 : 0;
    const rw = Math.round(r.width * 100) / 100;
    const rh = Math.round(r.height * 100) / 100;
    const naturalAspectRatio = nw > 0 && nh > 0 ? Math.round((nw / nh) * 1000) / 1000 : null;
    const renderedAspectRatio = rw > 0 && rh > 0 ? Math.round((rw / rh) * 1000) / 1000 : null;
    const aspectDistortionRatio =
      naturalAspectRatio && renderedAspectRatio
        ? Math.round(Math.max(naturalAspectRatio / renderedAspectRatio, renderedAspectRatio / naturalAspectRatio) * 1000) / 1000
        : null;
    return {
      selector: cssPath(m),
      tagName: tag,
      src: tag === "img" ? (m.currentSrc || m.getAttribute("src") || "") : null,
      complete: tag === "img" ? Boolean(m.complete) : null,
      broken: tag === "img" ? Boolean(m.complete && nw === 0) : false,
      naturalWidth: nw,
      naturalHeight: nh,
      naturalAspectRatio,
      renderedWidth: rw,
      renderedHeight: rh,
      renderedAspectRatio,
      aspectDistortionRatio,
      objectFit: cs.objectFit || null,
      objectPosition: cs.objectPosition || null,
      rect: toRect(r),
    };
  });

  // Interaction & animation observations
  const interactiveEls = queryScope(
    "a[href], button, input:not([type='hidden']), select, textarea, [role='button'], [role='link'], [tabindex]:not([tabindex='-1'])",
  ).slice(0, 25);
  const interactiveRects = interactiveEls.map((el) => ({
    el,
    sel: cssPath(el),
    rect: el.getBoundingClientRect(),
  }));
  const interactiveControls = interactiveRects.map(({ el, sel, rect }, idx) => {
    const cs = win.getComputedStyle(el);
    const minDim = Math.round(Math.min(rect.width, rect.height) * 100) / 100;
    const overlappingSiblings = [];
    for (let j = 0; j < interactiveRects.length; j += 1) {
      if (j === idx) continue;
      const other = interactiveRects[j].rect;
      const overlapX = Math.max(0, Math.min(rect.right, other.right) - Math.max(rect.left, other.left));
      const overlapY = Math.max(0, Math.min(rect.bottom, other.bottom) - Math.max(rect.top, other.top));
      if (overlapX > 2 && overlapY > 2) {
        overlappingSiblings.push(interactiveRects[j].sel);
      }
    }
    return {
      selector: sel,
      tagName: el.tagName.toLowerCase(),
      role: el.getAttribute("role") || null,
      accessibleName: getAccessibleName(el).slice(0, 80),
      visible: cs.display !== "none" && cs.visibility !== "hidden" && rect.width > 0 && rect.height > 0,
      rect: toRect(rect),
      minDimensionPx: minDim,
      meets24x24Target: rect.width >= 24 && rect.height >= 24,
      meets44x44Target: rect.width >= 44 && rect.height >= 44,
      clipped: isClipped(el, rect),
      overlappingSiblings,
    };
  });

  const animationDeclarations = [];
  for (const el of queryScope("*").slice(0, 150)) {
    const cs = win.getComputedStyle(el);
    const hasTransition = cs.transitionDuration && cs.transitionDuration !== "0s";
    const hasAnim = cs.animationName && cs.animationName !== "none" && cs.animationDuration !== "0s";
    if (hasTransition || hasAnim) {
      animationDeclarations.push({
        selector: cssPath(el),
        transitionProperty: cs.transitionProperty || null,
        transitionDuration: cs.transitionDuration || null,
        animationName: cs.animationName || null,
        animationDuration: cs.animationDuration || null,
      });
      if (animationDeclarations.length >= 20) break;
    }
  }

  // Bounded raw inventory (if requested to persist to artifacts)
  const rawInventory = arg.collectRawInventory
    ? queryScope("*").slice(0, 200).map((el) => {
        const r = el.getBoundingClientRect();
        const cs = win.getComputedStyle(el);
        return {
          selector: cssPath(el),
          tagName: el.tagName.toLowerCase(),
          rect: toRect(r),
          display: cs.display,
          fontSize: cs.fontSize,
          color: cs.color,
          backgroundColor: cs.backgroundColor,
        };
      })
    : [];

  return {
    error: null,
    resolvedCount: isFullRoute ? 1 : matched.length,
    resolvedSelectors: isFullRoute ? ["body"] : matched.slice(0, 25).map((el) => cssPath(el)),
    viewport: {
      width: vw,
      height: vh,
      scrollWidth,
      scrollHeight,
      horizontalOverflowPx,
      devicePixelRatio: win.devicePixelRatio || 1,
      aspectRatio: vh > 0 ? Math.round((vw / vh) * 1000) / 1000 : null,
    },
    targetBoxes,
    composition,
    overflowElements,
    typographySamples,
    headingHierarchy: {
      headings,
      skippedLevels,
      h1Count,
    },
    rawContrastSamples,
    mediaObservations,
    interactiveControls,
    animationDeclarations,
    activeAnimationCount: typeof doc.getAnimations === "function" ? doc.getAnimations().length : null,
    rawInventory,
  };
}

/**
 * Live browser inspection for full-route or targeted element/role/sectionId diagnostics.
 * - Rejects ambiguous targets (>1 match without `allowMultiple: true`) with `AMBIGUOUS_TARGET` (exit 2).
 * - Separates optional `[data-formforge-overlay]` annotated screenshots from clean screenshots
 *   and verifies overlays are 100% removed before clean capture.
 * - Never computes numeric beauty/aesthetic scores.
 * - Strictly read-only on target application source files.
 *
 * @param {Record<string, any>} pageHandle
 * @param {{
 *   url?: string,
 *   route?: string,
 *   target?: null | string | { selector?: string, role?: string, accessibleName?: string, sectionId?: string, allowMultiple?: boolean },
 *   selector?: string,
 *   role?: string,
 *   accessibleName?: string,
 *   sectionId?: string,
 *   allowMultiple?: boolean,
 *   viewports?: Array<number | { width: number, height?: number, label?: string }>,
 *   overlays?: boolean,
 *   captureScreenshots?: boolean,
 *   fullPageScreenshots?: boolean,
 *   saveRawInventory?: boolean,
 *   writeArtifact?: boolean,
 *   projectDir?: string,
 *   inspectionId?: string,
 *   buildIdentity?: string | null,
 *   testedRevision?: string | null,
 *   verificationTier?: string,
 * }} [options]
 */
export async function inspectLivePage(pageHandle, options = {}) {
  if (!pageHandle || typeof pageHandle.evaluate !== "function") {
    throw badArgs("inspectLivePage requires a valid pageHandle with evaluate()");
  }

  const inspectionId = options.inspectionId
    ? sanitizeExperimentId(options.inspectionId, "inspectionId")
    : `inspect-${Date.now()}-${randomBytes(3).toString("hex")}`;

  if (options.url && typeof pageHandle.navigate === "function") {
    const currentUrl = typeof pageHandle.url === "function" ? pageHandle.url() : null;
    if (currentUrl !== options.url) {
      await pageHandle.navigate(options.url);
    }
  }

  let route = typeof options.route === "string" && options.route.trim() ? options.route.trim() : null;
  if (!route && options.url) {
    try {
      route = new URL(options.url).pathname || "/";
    } catch {
      route = "/";
    }
  }
  route = route || "/";

  // Parse target query cleanly
  if (
    options.target !== undefined &&
    options.target !== null &&
    typeof options.target !== "string" &&
    (typeof options.target !== "object" || Array.isArray(options.target))
  ) {
    throw badArgs("inspectLivePage options.target must be null, a selector string, or a target object");
  }

  const targetObj = options.target && typeof options.target === "object" ? options.target : {};
  const selector = options.selector || targetObj.selector || (typeof options.target === "string" ? options.target : null);
  const role = options.role || targetObj.role || null;
  const accessibleName = options.accessibleName ?? targetObj.accessibleName ?? null;
  const sectionId = options.sectionId || targetObj.sectionId || null;
  const allowMultiple = Boolean(options.allowMultiple || targetObj.allowMultiple);

  if (options.target && typeof options.target === "object" && !selector && !role && !sectionId) {
    throw badArgs("inspectLivePage target object must specify selector, role, or sectionId");
  }

  const isFullRoute = !selector && !role && !sectionId;
  const targetQuery = { selector, role, accessibleName, sectionId };

  const projectDir = options.projectDir ? resolveProjectRoot(options.projectDir) : null;
  let inspectEvidenceDir = null;
  if (projectDir && options.captureScreenshots !== false && typeof pageHandle.captureScreenshot === "function") {
    const runtimePaths = getRuntimePaths(projectDir);
    inspectEvidenceDir = path.join(runtimePaths.evidence, "inspect");
    assertWritableProjectPath(projectDir, inspectEvidenceDir);
    ensureDir(inspectEvidenceDir, { projectDir });
  }

  const requestedViewports =
    Array.isArray(options.viewports) && options.viewports.length > 0
      ? normalizeExperimentViewports(options.viewports)
      : [null];

  const viewportSummaries = [];
  const allTypographySamples = [];
  let headingHierarchy = { headings: [], skippedLevels: [], h1Count: 0 };
  const allTargetBoxes = [];
  const allComposition = [];
  const allOverflowElements = [];
  const allMediaObservations = [];
  const allInteractiveControls = [];
  const allAnimationDeclarations = [];
  const contrastSampleList = [];
  const browserEvidencePointers = [];
  const annotatedEvidencePointers = [];
  const limitations = [];
  const rawInventories = [];
  let resolvedSelectors = [];
  let resolvedCount = 0;

  for (const vp of requestedViewports) {
    if (vp && typeof pageHandle.setViewport === "function") {
      await pageHandle.setViewport({ width: vp.width, height: vp.height, deviceScaleFactor: 1 });
    }

    const collectRawInventory = Boolean(projectDir && (options.saveRawInventory || options.writeArtifact));
    const snap = await pageHandle.evaluate(browserInspectLivePage, {
      op: "inspect",
      targetQuery,
      allowMultiple,
      collectRawInventory,
    });

    if (snap?.error === "INVALID_SELECTOR") {
      throw badArgs(`Invalid CSS selector "${selector}": ${snap.message}`, {
        selector,
        code: "INVALID_SELECTOR",
      });
    }
    if (snap?.error === "TARGET_NOT_FOUND") {
      throw new FormforgeError(
        `Inspection target matched 0 DOM elements`,
        "TARGET_NOT_FOUND",
        EXIT_CODES.BAD_ARGS,
        { targetQuery },
      );
    }
    if (snap?.error === "AMBIGUOUS_TARGET") {
      throw new FormforgeError(
        `Inspection target is ambiguous: matched ${snap.matchCount} DOM elements. Provide a unique selector, accessibleName, sectionId, or pass allowMultiple: true.`,
        "AMBIGUOUS_TARGET",
        EXIT_CODES.BAD_ARGS,
        {
          matchCount: snap.matchCount,
          matchedSelectors: snap.matchedSelectors,
          targetQuery,
        },
      );
    }
    if (snap?.error) {
      throw new FormforgeError(
        `Live page inspection failed: ${snap.message || snap.error}`,
        "INTERNAL_ERROR",
        EXIT_CODES.INTERNAL_ERROR,
        snap,
      );
    }

    resolvedSelectors = snap.resolvedSelectors || [];
    resolvedCount = snap.resolvedCount || 0;

    viewportSummaries.push(snap.viewport);
    if (allTypographySamples.length === 0) {
      allTypographySamples.push(...(snap.typographySamples || []));
      headingHierarchy = snap.headingHierarchy || headingHierarchy;
      allMediaObservations.push(...(snap.mediaObservations || []));
      allInteractiveControls.push(...(snap.interactiveControls || []));
      allAnimationDeclarations.push(...(snap.animationDeclarations || []));
      contrastSampleList.push(...(snap.rawContrastSamples || []));
    }
    allTargetBoxes.push({ viewport: snap.viewport, boxes: snap.targetBoxes || [] });
    allComposition.push({ viewport: snap.viewport, entries: snap.composition || [] });
    if (snap.overflowElements?.length) {
      allOverflowElements.push({ viewport: snap.viewport, elements: snap.overflowElements });
    }
    if (snap.rawInventory?.length) {
      rawInventories.push({ viewport: snap.viewport, elements: snap.rawInventory });
    }

    const vpW = snap.viewport?.width || vp?.width || 1440;
    const vpH = snap.viewport?.height || vp?.height || 900;
    const slug = routeSlug(route);

    if (options.overlays === true) {
      await pageHandle.evaluate(browserInspectLivePage, {
        op: "injectOverlays",
        selectors: isFullRoute ? [] : resolvedSelectors,
      });

      if (inspectEvidenceDir) {
        const overlayFile = `${inspectionId}-${slug}-${vpW}x${vpH}-overlay.png`;
        const absOverlayPath = path.join(inspectEvidenceDir, overlayFile);
        assertWritableProjectPath(projectDir, absOverlayPath);
        await pageHandle.captureScreenshot(absOverlayPath, {
          fullPage: Boolean(options.fullPageScreenshots),
        });
        annotatedEvidencePointers.push(`.formforge/evidence/inspect/${overlayFile}`);
      } else {
        limitations.push("Overlay inspection ran without projectDir/captureScreenshot; annotated PNG was not written to disk.");
      }

      const cleanupRes = await pageHandle.evaluate(browserInspectLivePage, { op: "removeOverlays" });
      if ((cleanupRes?.remainingOverlays ?? 0) > 0) {
        throw new FormforgeError(
          `Failed removing [data-formforge-overlay] elements (${cleanupRes.remainingOverlays} remaining)`,
          "OVERLAY_CLEANUP_FAILED",
          EXIT_CODES.INTERNAL_ERROR,
          { remainingOverlays: cleanupRes.remainingOverlays },
        );
      }
    }

    // Verify zero overlay elements remain before clean evidence capture
    const preCleanCheck = await pageHandle.evaluate(browserInspectLivePage, { op: "countOverlays" });
    if ((preCleanCheck?.remainingOverlays ?? 0) > 0) {
      throw new FormforgeError(
        `Clean screenshot aborted: ${preCleanCheck.remainingOverlays} [data-formforge-overlay] element(s) still present`,
        "OVERLAY_CLEANUP_FAILED",
        EXIT_CODES.INTERNAL_ERROR,
        { remainingOverlays: preCleanCheck.remainingOverlays },
      );
    }

    if (inspectEvidenceDir) {
      const cleanFile = `${inspectionId}-${slug}-${vpW}x${vpH}.png`;
      const absCleanPath = path.join(inspectEvidenceDir, cleanFile);
      assertWritableProjectPath(projectDir, absCleanPath);
      await pageHandle.captureScreenshot(absCleanPath, {
        fullPage: Boolean(options.fullPageScreenshots),
      });
      browserEvidencePointers.push(`.formforge/evidence/inspect/${cleanFile}`);
    }
  }

  const contrastEval = evaluateDomContrastSamples(contrastSampleList, { targetLevel: "AA" });
  const colorObservations = {
    wcagSummary: contrastEval.wcagNormative,
    apcaAdvisorySummary: contrastEval.apcaAdvisory,
    samples: contrastEval.items.slice(0, 20),
  };

  // Build factual diagnostic issues (zero numeric beauty/aesthetic scores)
  const diagnosticIssues = [];
  for (const vp of viewportSummaries) {
    if (vp.horizontalOverflowPx > 1) {
      diagnosticIssues.push({
        ruleId: "INSPECT_HORIZONTAL_OVERFLOW",
        severity: "MAJOR",
        viewport: { width: vp.width, height: vp.height },
        observed: `Horizontal overflow of ${vp.horizontalOverflowPx}px at ${vp.width}x${vp.height}`,
      });
    }
  }
  for (const skip of headingHierarchy.skippedLevels || []) {
    diagnosticIssues.push({
      ruleId: "INSPECT_HEADING_SKIP",
      severity: "MINOR",
      selector: skip.selector,
      observed: `Heading hierarchy skipped from ${skip.from} to ${skip.to}`,
    });
  }
  for (const media of allMediaObservations) {
    if (media.broken) {
      diagnosticIssues.push({
        ruleId: "INSPECT_BROKEN_MEDIA",
        severity: "CRITICAL",
        selector: media.selector,
        observed: `Image failed to load natural dimensions (src=${media.src || ""})`,
      });
    } else if (media.aspectDistortionRatio && media.aspectDistortionRatio > 1.25) {
      diagnosticIssues.push({
        ruleId: "INSPECT_MEDIA_ASPECT_DISTORTION",
        severity: "MINOR",
        selector: media.selector,
        observed: `Media natural vs rendered aspect ratio differs by ${media.aspectDistortionRatio}x (object-fit=${media.objectFit})`,
      });
    }
  }
  for (const ctrl of allInteractiveControls) {
    if (ctrl.visible && !ctrl.meets24x24Target) {
      diagnosticIssues.push({
        ruleId: "INSPECT_SMALL_TARGET",
        severity: "MAJOR",
        selector: ctrl.selector,
        observed: `Interactive target size ${ctrl.rect.width}x${ctrl.rect.height}px is below 24x24px minimum`,
      });
    }
    if (ctrl.visible && ctrl.overlappingSiblings?.length > 0) {
      diagnosticIssues.push({
        ruleId: "INSPECT_OVERLAPPING_CONTROLS",
        severity: "MAJOR",
        selector: ctrl.selector,
        observed: `Interactive control overlaps with ${ctrl.overlappingSiblings.join(", ")}`,
      });
    }
  }
  for (const item of contrastEval.items) {
    if (item.wcagNormative?.status === "FAIL") {
      diagnosticIssues.push({
        ruleId: "INSPECT_WCAG_CONTRAST_FAIL",
        severity: "MAJOR",
        selector: item.selector,
        observed: `Contrast ${item.wcagNormative.ratio.toFixed(2)}:1 below ${item.wcagNormative.threshold}:1 (${item.fg} on ${item.bg})`,
      });
    }
  }

  let artifactPath = null;
  if (projectDir && (options.saveRawInventory === true || options.writeArtifact === true)) {
    const runtimePaths = getRuntimePaths(projectDir);
    ensureDir(runtimePaths.artifacts, { projectDir });
    const absArtifactPath = path.join(runtimePaths.artifacts, `inspection-${inspectionId}.json`);
    const written = writeJsonAtomic(
      absArtifactPath,
      {
        inspectionId,
        route,
        target: isFullRoute ? null : { ...targetQuery, matchedCount: resolvedCount, resolvedSelectors },
        rawInventories,
      },
      { projectDir },
    );
    artifactPath = written.path;
  }

  return {
    inspectionId,
    verificationTier: options.verificationTier || VERIFICATION_TIERS.LIVE_CDP,
    buildIdentity: options.buildIdentity ?? null,
    testedRevision: options.testedRevision ?? null,
    route,
    target: isFullRoute
      ? null
      : {
          selector: selector || null,
          role: role || null,
          accessibleName: accessibleName || null,
          sectionId: sectionId || null,
          matchedCount: resolvedCount,
          resolvedSelectors,
        },
    viewports: viewportSummaries,
    typography: {
      samples: allTypographySamples,
      headingHierarchy,
    },
    geometry: {
      targetBoxes: allTargetBoxes,
      composition: allComposition,
      overflowElements: allOverflowElements,
    },
    colorObservations,
    mediaObservations: allMediaObservations,
    interactionObservations: {
      controls: allInteractiveControls,
      animationDeclarations: allAnimationDeclarations,
    },
    diagnosticIssues,
    browserEvidencePointers,
    annotatedEvidencePointers,
    limitations,
    ...(artifactPath ? { artifactPath } : {}),
  };
}

/**
 * Browser-side helper for `runBrowserExperiment`:
 * - waits for fonts + visible images + scroll(0,0) + paint
 * - snapshots baseline computed properties & attributes
 * - injects/removes `<style data-formforge-exp>` & temporary attribute overrides
 * - verifies overrides & clean revert
 */
function browserExperimentAction(arg = {}) {
  const doc = globalThis.document;
  const win = globalThis.window;
  if (!doc || !win) {
    return { ok: false, reason: "Document/window unavailable" };
  }

  const waitNextFrame = () =>
    new Promise((resolve) => {
      if (typeof win.requestAnimationFrame === "function") {
        win.requestAnimationFrame(() => resolve());
      } else {
        setTimeout(resolve, 16);
      }
    });

  if (arg.op === "waitReady") {
    return (async () => {
      const timeoutMs = typeof arg.settleTimeoutMs === "number" && arg.settleTimeoutMs > 0 ? arg.settleTimeoutMs : 2500;
      if (typeof win.scrollTo === "function") {
        win.scrollTo(0, 0);
      }
      if (doc.fonts && doc.fonts.ready && typeof doc.fonts.ready.then === "function") {
        await Promise.race([doc.fonts.ready.catch(() => {}), new Promise((r) => setTimeout(r, timeoutMs))]);
      }
      const imgs = Array.from(doc.querySelectorAll("img"));
      const pendingImgs = imgs.filter((img) => {
        const cs = win.getComputedStyle(img);
        if (cs.display === "none" || cs.visibility === "hidden") return false;
        return !img.complete && (img.currentSrc || img.getAttribute("src"));
      });
      if (pendingImgs.length > 0) {
        await Promise.race([
          Promise.all(
            pendingImgs.map(
              (img) =>
                new Promise((res) => {
                  img.addEventListener("load", res, { once: true });
                  img.addEventListener("error", res, { once: true });
                }),
            ),
          ),
          new Promise((r) => setTimeout(r, timeoutMs)),
        ]);
      }
      await waitNextFrame();
      await waitNextFrame();
      return {
        ok: true,
        scrollX: win.scrollX || 0,
        scrollY: win.scrollY || 0,
        fontStatus: doc.fonts ? doc.fonts.status : "unknown",
        pendingImagesRemaining: pendingImgs.filter((i) => !i.complete).length,
      };
    })();
  }

  if (arg.op === "snapshotTargets") {
    const specs = Array.isArray(arg.targets) ? arg.targets : [];
    const snapshots = {};
    for (const item of specs) {
      const els = Array.from(doc.querySelectorAll(item.selector));
      snapshots[item.key] = els.map((el) => {
        const cs = win.getComputedStyle(el);
        const props = {};
        for (const p of item.properties || []) {
          props[p] = cs.getPropertyValue(p).trim();
        }
        const attrs = {};
        for (const a of item.attributes || []) {
          attrs[a] = el.hasAttribute(a) ? el.getAttribute(a) : null;
        }
        return { props, attrs };
      });
    }
    return {
      expStyleCount: doc.querySelectorAll("[data-formforge-exp]").length,
      expAttrCount: doc.querySelectorAll("[data-formforge-exp-attr]").length,
      snapshots,
    };
  }

  if (arg.op === "applyVariant") {
    const expId = arg.experimentId;
    for (const stale of doc.querySelectorAll("[data-formforge-exp]")) {
      stale.remove();
    }
    if (arg.cssText && arg.cssText.trim().length > 0) {
      const styleEl = doc.createElement("style");
      styleEl.setAttribute("data-formforge-exp", expId);
      styleEl.textContent = arg.cssText;
      (doc.head || doc.documentElement).appendChild(styleEl);
    }

    const attrBackups = [];
    const attrOverrides = Array.isArray(arg.attrOverrides) ? arg.attrOverrides : [];
    for (const ov of attrOverrides) {
      const els = Array.from(doc.querySelectorAll(ov.selector));
      els.forEach((el, idx) => {
        el.setAttribute("data-formforge-exp-attr", expId);
        for (const [attrName, newVal] of Object.entries(ov.attributes || {})) {
          attrBackups.push({
            selector: ov.selector,
            index: idx,
            attrName,
            hadAttr: el.hasAttribute(attrName),
            originalValue: el.getAttribute(attrName),
          });
          el.setAttribute(attrName, String(newVal));
        }
      });
    }

    return {
      ok: true,
      expStyleCount: doc.querySelectorAll(`style[data-formforge-exp="${expId}"]`).length,
      attrBackupCount: attrBackups.length,
      attrBackups,
    };
  }

  if (arg.op === "verifyOverride") {
    const expId = arg.experimentId;
    const checks = Array.isArray(arg.checks) ? arg.checks : [];
    const styleTags = doc.querySelectorAll(`style[data-formforge-exp="${expId}"]`).length;
    const probeResults = [];
    let allMatched = true;

    for (const chk of checks) {
      const els = Array.from(doc.querySelectorAll(chk.selector));
      if (els.length === 0) {
        probeResults.push({
          selector: chk.selector,
          kind: chk.kind,
          matchedElements: 0,
          verified: false,
          reason: "Target selector matched 0 elements in DOM",
        });
        allMatched = false;
        continue;
      }

      if (chk.kind === "attr") {
        const actual = els[0].getAttribute(chk.attrName);
        const verified = actual === String(chk.expectedValue);
        if (!verified) allMatched = false;
        probeResults.push({
          selector: chk.selector,
          kind: "attr",
          attrName: chk.attrName,
          expected: String(chk.expectedValue),
          actual,
          verified,
        });
      } else {
        // Normalize expected CSS value via temporary probe element when applicable
        let normalizedExpected = null;
        if (doc.body) {
          const probe = doc.createElement("div");
          probe.style.display = "none";
          probe.style.setProperty(chk.property, chk.value);
          doc.body.appendChild(probe);
          normalizedExpected = win.getComputedStyle(probe).getPropertyValue(chk.property).trim();
          probe.remove();
        }
        const actual = win.getComputedStyle(els[0]).getPropertyValue(chk.property).trim();
        const baselineVal = chk.baselineValue ?? null;
        const verified =
          (normalizedExpected && actual === normalizedExpected) ||
          actual === chk.value ||
          (baselineVal !== null && actual !== baselineVal);
        if (!verified) allMatched = false;
        probeResults.push({
          selector: chk.selector,
          kind: "css",
          property: chk.property,
          expected: normalizedExpected || chk.value,
          actual,
          baselineValue: baselineVal,
          verified,
        });
      }
    }

    const activeAnimations = typeof doc.getAnimations === "function"
      ? doc.getAnimations().map((a) => ({
          playState: a.playState,
          id: a.id || null,
        }))
      : [];

    return {
      styleTagsPresent: styleTags,
      overrideVerified: (arg.expectsStyleTag ? styleTags > 0 : true) && allMatched,
      probeResults,
      activeAnimationsCount: activeAnimations.length,
    };
  }

  if (arg.op === "cleanupVariant") {
    const expId = arg.experimentId;
    const styleEls = Array.from(doc.querySelectorAll(`[data-formforge-exp]`));
    for (const s of styleEls) {
      s.remove();
    }
    const backups = Array.isArray(arg.attrBackups) ? arg.attrBackups : [];
    for (const b of backups) {
      const els = Array.from(doc.querySelectorAll(b.selector));
      const el = els[b.index];
      if (el) {
        if (b.hadAttr) {
          el.setAttribute(b.attrName, b.originalValue ?? "");
        } else {
          el.removeAttribute(b.attrName);
        }
      }
    }
    for (const tagged of doc.querySelectorAll(`[data-formforge-exp-attr]`)) {
      tagged.removeAttribute("data-formforge-exp-attr");
    }
    return (async () => {
      await waitNextFrame();
      if (typeof doc.getAnimations === "function") {
        const transitions = doc
          .getAnimations()
          .filter((a) => typeof win.CSSTransition === "function" && a instanceof win.CSSTransition);
        if (transitions.length > 0) {
          await Promise.race([
            Promise.allSettled(transitions.map((t) => t.finished)),
            new Promise((r) => setTimeout(r, 600)),
          ]);
        }
      }
      await waitNextFrame();
      await new Promise((r) => setTimeout(r, 0));
      return { cleaned: true, expId };
    })();
  }

  return { ok: false, reason: `Unknown op: ${arg.op}` };
}

function buildVariantInjectionPlan(variant) {
  const cssRules = [];
  const attrOverrides = [];
  const verifyChecks = [];

  for (const ch of variant.changes) {
    if (ch.kind === "css" && ch.property && ch.value !== undefined) {
      cssRules.push(`${ch.selector} { ${ch.property}: ${ch.value}; }`);
      verifyChecks.push({ kind: "css", selector: ch.selector, property: ch.property, value: ch.value });
    } else if ((ch.kind === "image-crop" || ch.kind === "motion") && Array.isArray(ch.declarations)) {
      const declStr = ch.declarations.map((d) => `${d.property}: ${d.value};`).join(" ");
      cssRules.push(`${ch.selector} { ${declStr} }`);
      for (const d of ch.declarations) {
        verifyChecks.push({ kind: "css", selector: ch.selector, property: d.property, value: d.value });
      }
    } else if (ch.kind === "image-candidate") {
      const attributes = { src: ch.src };
      if (ch.alt !== undefined) attributes.alt = ch.alt;
      attrOverrides.push({ selector: ch.selector, attributes });
      verifyChecks.push({ kind: "attr", selector: ch.selector, attrName: "src", expectedValue: ch.src });
      if (Array.isArray(ch.declarations) && ch.declarations.length > 0) {
        const declStr = ch.declarations.map((d) => `${d.property}: ${d.value};`).join(" ");
        cssRules.push(`${ch.selector} { ${declStr} }`);
        for (const d of ch.declarations) {
          verifyChecks.push({ kind: "css", selector: ch.selector, property: d.property, value: d.value });
        }
      }
    }
  }

  return {
    cssText: cssRules.join("\n"),
    attrOverrides,
    verifyChecks,
  };
}

/**
 * Run a bounded, clean-revert browser styling/layout/motion/image experiment (`<= 3` variants).
 *
 * @param {Record<string, any>} pageHandle
 * @param {Record<string, any>} spec
 * @param {{
 *   baseUrl?: string,
 *   projectDir?: string,
 *   verificationTier?: string,
 *   buildIdentity?: string | null,
 *   testedRevision?: string | null,
 *   settleTimeoutMs?: number,
 *   probeFunctional?: boolean,
 *   checkAccessibility?: boolean,
 *   visualManifest?: Record<string, any> | null,
 *   fullPageScreenshots?: boolean,
 * }} [options]
 */
export async function runBrowserExperiment(pageHandle, spec, options = {}) {
  if (!pageHandle || typeof pageHandle.evaluate !== "function" || typeof pageHandle.setViewport !== "function") {
    throw badArgs("runBrowserExperiment requires a valid pageHandle with evaluate() and setViewport()");
  }

  const validated = validateExperimentInput(spec);
  const settleTimeoutMs =
    typeof options.settleTimeoutMs === "number" && options.settleTimeoutMs > 0
      ? options.settleTimeoutMs
      : 2500;

  const projectDir = options.projectDir ? resolveProjectRoot(options.projectDir) : null;
  let baselineDir = null;
  let variantsDir = null;
  let tempEvidenceDir = null;

  if (projectDir) {
    const runtimePaths = getRuntimePaths(projectDir);
    baselineDir = path.join(runtimePaths.evidence, "baseline");
    variantsDir = path.join(runtimePaths.evidence, "variants");
    assertWritableProjectPath(projectDir, baselineDir);
    assertWritableProjectPath(projectDir, variantsDir);
    ensureDir(baselineDir, { projectDir });
    ensureDir(variantsDir, { projectDir });
  } else if (typeof pageHandle.captureScreenshot === "function") {
    tempEvidenceDir = fs.mkdtempSync(path.join(os.tmpdir(), "formforge-exp-"));
    baselineDir = path.join(tempEvidenceDir, "baseline");
    variantsDir = path.join(tempEvidenceDir, "variants");
    fs.mkdirSync(baselineDir, { recursive: true });
    fs.mkdirSync(variantsDir, { recursive: true });
  }

  if (options.baseUrl && typeof pageHandle.navigate === "function") {
    let targetUrl;
    try {
      targetUrl = new URL(validated.route, options.baseUrl).href;
    } catch {
      targetUrl = options.baseUrl;
    }
    const curUrl = typeof pageHandle.url === "function" ? pageHandle.url() : null;
    if (curUrl !== targetUrl) {
      await pageHandle.navigate(targetUrl);
    }
  }

  // Build snapshot target descriptor across all variants so we can verify exact style restoration
  const targetSnapshotMap = new Map();
  for (const variant of validated.variants) {
    for (const ch of variant.changes) {
      if (!targetSnapshotMap.has(ch.selector)) {
        targetSnapshotMap.set(ch.selector, {
          key: ch.selector,
          selector: ch.selector,
          properties: new Set(),
          attributes: new Set(),
        });
      }
      const entry = targetSnapshotMap.get(ch.selector);
      if (ch.kind === "css" && ch.property) {
        entry.properties.add(ch.property);
      } else if ((ch.kind === "image-crop" || ch.kind === "motion") && Array.isArray(ch.declarations)) {
        for (const d of ch.declarations) entry.properties.add(d.property);
      } else if (ch.kind === "image-candidate") {
        entry.attributes.add("src");
        if (ch.alt !== undefined) entry.attributes.add("alt");
        for (const d of ch.declarations || []) entry.properties.add(d.property);
      }
    }
  }
  const snapshotTargets = Array.from(targetSnapshotMap.values()).map((entry) => ({
    key: entry.key,
    selector: entry.selector,
    properties: Array.from(entry.properties),
    attributes: Array.from(entry.attributes),
  }));

  const limitations = [];
  if (options.visualManifest) {
    limitations.push("visualManifest context passed; full reference utilization comparison requires ff verify.");
  }

  // 1. Clean baseline capture across requested viewports
  const baselineScreenshots = [];
  const baselineResponsiveResults = [];
  for (const vp of validated.viewports) {
    await pageHandle.setViewport({ width: vp.width, height: vp.height, deviceScaleFactor: 1 });
    await pageHandle.evaluate(browserExperimentAction, { op: "waitReady", settleTimeoutMs });

    if (baselineDir && typeof pageHandle.captureScreenshot === "function") {
      const filename = `${validated.experimentId}-baseline-${vp.width}x${vp.height}.png`;
      const absPath = path.join(baselineDir, filename);
      if (projectDir) assertWritableProjectPath(projectDir, absPath);
      await pageHandle.captureScreenshot(absPath, { fullPage: Boolean(options.fullPageScreenshots) });
      baselineScreenshots.push({
        width: vp.width,
        height: vp.height,
        label: vp.label,
        path: absPath,
        pointer: projectDir ? `.formforge/evidence/baseline/${filename}` : absPath,
      });
    }

    const resp = await inspectResponsiveMatrix(pageHandle, {
      route: validated.route,
      viewports: [vp],
      captureScreenshots: false,
    });
    baselineResponsiveResults.push(...(resp.results || []));
  }

  // Capture baseline computed style snapshot at primary viewport
  const primaryVp = validated.viewports[0];
  await pageHandle.setViewport({ width: primaryVp.width, height: primaryVp.height, deviceScaleFactor: 1 });
  await pageHandle.evaluate(browserExperimentAction, { op: "waitReady", settleTimeoutMs });
  const baselineComputed = await pageHandle.evaluate(browserExperimentAction, {
    op: "snapshotTargets",
    targets: snapshotTargets,
  });

  if ((baselineComputed?.expStyleCount ?? 0) > 0 || (baselineComputed?.expAttrCount ?? 0) > 0) {
    throw new FormforgeError(
      "Dirty DOM state detected before experiment baseline: leftover data-formforge-exp nodes exist",
      "DIRTY_EXPERIMENT_SESSION",
      EXIT_CODES.BLOCKED,
      {
        expStyleCount: baselineComputed.expStyleCount,
        expAttrCount: baselineComputed.expAttrCount,
      },
    );
  }

  let baselineProbe = null;
  if (options.probeFunctional === true) {
    baselineProbe = await runProbeV3(pageHandle, {
      route: validated.route,
      viewport: primaryVp,
      settleTimeoutMs,
    });
  }

  let baselineA11y = null;
  if (options.checkAccessibility === true) {
    baselineA11y = await runA11yVerification(pageHandle, {
      projectDir: projectDir || undefined,
      route: validated.route,
      viewport: primaryVp,
      includeReducedMotion: true,
    });
  }

  const baselineEvidence = {
    route: validated.route,
    viewports: validated.viewports,
    screenshots: baselineScreenshots,
    responsive: {
      ok: baselineResponsiveResults.every((r) => r.passed),
      results: baselineResponsiveResults,
    },
    ...(baselineProbe ? { probe: { discoveredCount: baselineProbe.discoveredCount, probedCount: baselineProbe.probedCount, issueCount: baselineProbe.issues.length } } : {}),
    ...(baselineA11y ? { accessibility: { ok: baselineA11y.ok, issueCount: baselineA11y.issues.length } } : {}),
  };

  // 2. Execute each variant in strict isolation + verify cleanup after each
  const variantResults = [];
  const allFullResPointers = [];
  let revertAllClean = true;
  let haltedOnCleanupFailure = false;

  for (const variant of validated.variants) {
    await pageHandle.setViewport({ width: primaryVp.width, height: primaryVp.height, deviceScaleFactor: 1 });
    const plan = buildVariantInjectionPlan(variant);

    const applyRes = await pageHandle.evaluate(browserExperimentAction, {
      op: "applyVariant",
      experimentId: validated.experimentId,
      cssText: plan.cssText,
      attrOverrides: plan.attrOverrides,
    });

    await pageHandle.evaluate(browserExperimentAction, { op: "waitReady", settleTimeoutMs });

    const enrichedChecks = plan.verifyChecks.map((chk) => {
      if (chk.kind === "css") {
        const baselineVal = baselineComputed?.snapshots?.[chk.selector]?.[0]?.props?.[chk.property] ?? null;
        return { ...chk, baselineValue: baselineVal };
      }
      return chk;
    });

    const overrideCheck = await pageHandle.evaluate(browserExperimentAction, {
      op: "verifyOverride",
      experimentId: validated.experimentId,
      expectsStyleTag: plan.cssText.trim().length > 0,
      checks: enrichedChecks,
    });

    const variantScreenshots = [];
    for (const vp of validated.viewports) {
      await pageHandle.setViewport({ width: vp.width, height: vp.height, deviceScaleFactor: 1 });
      await pageHandle.evaluate(browserExperimentAction, { op: "waitReady", settleTimeoutMs });
      if (variantsDir && typeof pageHandle.captureScreenshot === "function") {
        const filename = `${validated.experimentId}-${variant.id}-${vp.width}x${vp.height}.png`;
        const absPath = path.join(variantsDir, filename);
        if (projectDir) assertWritableProjectPath(projectDir, absPath);
        await pageHandle.captureScreenshot(absPath, { fullPage: Boolean(options.fullPageScreenshots) });
        const pointer = projectDir ? `.formforge/evidence/variants/${filename}` : absPath;
        variantScreenshots.push({
          width: vp.width,
          height: vp.height,
          label: vp.label,
          path: absPath,
          pointer,
        });
        allFullResPointers.push(pointer);
      }
    }

    const responsiveRes = await inspectResponsiveMatrix(pageHandle, {
      route: validated.route,
      viewports: validated.viewports,
      captureScreenshots: false,
    });

    await pageHandle.setViewport({ width: primaryVp.width, height: primaryVp.height, deviceScaleFactor: 1 });

    let probeRes = null;
    if (options.probeFunctional === true) {
      probeRes = await runProbeV3(pageHandle, {
        route: validated.route,
        viewport: primaryVp,
        settleTimeoutMs,
      });
    }

    let a11yRes = null;
    if (options.checkAccessibility === true) {
      a11yRes = await runA11yVerification(pageHandle, {
        projectDir: projectDir || undefined,
        route: validated.route,
        viewport: primaryVp,
        includeReducedMotion: true,
      });
    }

    // Remove all experiment-owned style tags & temporary attribute overrides
    await pageHandle.evaluate(browserExperimentAction, {
      op: "cleanupVariant",
      experimentId: validated.experimentId,
      attrBackups: applyRes?.attrBackups || [],
    });

    // Separate evaluate after cleanup to catch async MutationObserver re-insertions or dirty state
    const postCleanSnapshot = await pageHandle.evaluate(browserExperimentAction, {
      op: "snapshotTargets",
      targets: snapshotTargets,
    });

    const cleanupErrors = [];
    if ((postCleanSnapshot?.expStyleCount ?? 0) > 0) {
      cleanupErrors.push(`Leftover [data-formforge-exp] style tag(s) remained after cleanup (${postCleanSnapshot.expStyleCount})`);
    }
    if ((postCleanSnapshot?.expAttrCount ?? 0) > 0) {
      cleanupErrors.push(`Leftover [data-formforge-exp-attr] attribute(s) remained after cleanup (${postCleanSnapshot.expAttrCount})`);
    }

    for (const item of snapshotTargets) {
      const beforeList = baselineComputed?.snapshots?.[item.key] || [];
      const afterList = postCleanSnapshot?.snapshots?.[item.key] || [];
      if (beforeList.length !== afterList.length) {
        cleanupErrors.push(`Element count changed for "${item.selector}" (baseline=${beforeList.length}, postClean=${afterList.length})`);
        continue;
      }
      for (let i = 0; i < beforeList.length; i += 1) {
        for (const prop of item.properties) {
          if (beforeList[i].props[prop] !== afterList[i].props[prop]) {
            cleanupErrors.push(
              `Computed style "${prop}" on "${item.selector}" did not revert (baseline="${beforeList[i].props[prop]}", postClean="${afterList[i].props[prop]}")`,
            );
          }
        }
        for (const attr of item.attributes) {
          if (beforeList[i].attrs[attr] !== afterList[i].attrs[attr]) {
            cleanupErrors.push(
              `Attribute "${attr}" on "${item.selector}" did not revert (baseline="${beforeList[i].attrs[attr]}", postClean="${afterList[i].attrs[attr]}")`,
            );
          }
        }
      }
    }

    const revertedCleanly = cleanupErrors.length === 0;
    variantResults.push({
      variantId: variant.id,
      label: variant.label,
      hypothesis: variant.hypothesis,
      overrideVerified: Boolean(overrideCheck?.overrideVerified),
      overrideDetails: overrideCheck?.probeResults || [],
      activeAnimationsCount: overrideCheck?.activeAnimationsCount ?? null,
      screenshots: variantScreenshots,
      responsive: {
        ok: responsiveRes.ok,
        issues: responsiveRes.issues,
        results: responsiveRes.results,
      },
      ...(probeRes ? { probe: { discoveredCount: probeRes.discoveredCount, probedCount: probeRes.probedCount, issues: probeRes.issues } } : {}),
      ...(a11yRes ? { accessibility: { ok: a11yRes.ok, issues: a11yRes.issues } } : {}),
      revertedCleanly,
      cleanupErrors,
    });

    if (!revertedCleanly) {
      revertAllClean = false;
      haltedOnCleanupFailure = true;
      limitations.push(
        `Session halted after variant "${variant.id}" failed clean revert verification: ${cleanupErrors.join("; ")}`,
      );
      break;
    }
  }

  return {
    experimentId: validated.experimentId,
    verificationTier: options.verificationTier || VERIFICATION_TIERS.LIVE_CDP,
    route: validated.route,
    buildIdentity: options.buildIdentity ?? null,
    testedRevision: options.testedRevision ?? null,
    baselineEvidence,
    variants: variantResults,
    contactSheetPath: null,
    fullResolutionReviewRequirements: {
      required: true,
      performed: false,
      reason: "Full-resolution inspection of baseline and variant PNGs is mandatory before variant selection or persistence.",
      evidencePointers: allFullResPointers,
    },
    revertAllClean,
    haltedOnCleanupFailure,
    sessionStatus: revertAllClean ? "CLEAN" : "DIRTY_SESSION_HALTED",
    limitations,
  };
}

/**
 * Create and validate a structured variant selection record without fabricating evidence.
 *
 * @param {{
 *   experimentId: string,
 *   selectedVariantId?: string | null,
 *   selectionStatus: string,
 *   creativeObjective: string,
 *   selectionRationale: string,
 *   concretePixelObservations?: Array<any>,
 *   fullResolutionReviews?: Array<any>,
 *   rejectedVariants?: Array<any>,
 *   functionalObservations?: Array<any>,
 *   accessibilityObservations?: Array<any>,
 *   remainingConcerns?: Array<any>,
 *   evidencePointers?: Array<string>,
 *   persisted?: boolean,
 *   createdAt?: string,
 * }} [input]
 */
export function createVariantSelectionRecord(input = {}) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw badArgs("createVariantSelectionRecord requires an input object", { received: typeof input });
  }

  const experimentId = sanitizeExperimentId(input.experimentId, "experimentId");

  if (typeof input.selectionStatus !== "string" || !VALID_SELECTION_STATUSES.includes(input.selectionStatus)) {
    throw badArgs(
      `Invalid selectionStatus "${input.selectionStatus}" (expected one of: ${VALID_SELECTION_STATUSES.join(", ")})`,
      {
        field: "selectionStatus",
        expected: VALID_SELECTION_STATUSES,
        received: input.selectionStatus,
      },
    );
  }

  if (typeof input.creativeObjective !== "string" || input.creativeObjective.trim().length === 0) {
    throw badArgs("creativeObjective must be a non-empty string", { field: "creativeObjective" });
  }
  if (typeof input.selectionRationale !== "string" || input.selectionRationale.trim().length === 0) {
    throw badArgs("selectionRationale must be a non-empty string", { field: "selectionRationale" });
  }

  let selectedVariantId = null;
  if (input.selectionStatus === "SELECTED") {
    selectedVariantId = sanitizeExperimentId(input.selectedVariantId, "selectedVariantId");
  } else if (input.selectedVariantId !== undefined && input.selectedVariantId !== null) {
    selectedVariantId = sanitizeExperimentId(input.selectedVariantId, "selectedVariantId");
  }

  const normalizeArrayField = (name) => {
    const val = input[name];
    if (val === undefined || val === null) return [];
    if (!Array.isArray(val)) {
      throw badArgs(`${name} must be an array when provided`, { field: name, received: typeof val });
    }
    return [...val];
  };

  return {
    schemaVersion: "1.0.0",
    createdAt: typeof input.createdAt === "string" && input.createdAt.trim() ? input.createdAt.trim() : new Date().toISOString(),
    experimentId,
    selectedVariantId,
    selectionStatus: input.selectionStatus,
    creativeObjective: input.creativeObjective.trim(),
    selectionRationale: input.selectionRationale.trim(),
    concretePixelObservations: normalizeArrayField("concretePixelObservations"),
    fullResolutionReviews: normalizeArrayField("fullResolutionReviews"),
    rejectedVariants: normalizeArrayField("rejectedVariants"),
    functionalObservations: normalizeArrayField("functionalObservations"),
    accessibilityObservations: normalizeArrayField("accessibilityObservations"),
    remainingConcerns: normalizeArrayField("remainingConcerns"),
    evidencePointers: normalizeArrayField("evidencePointers"),
    persisted: Boolean(input.persisted),
  };
}
