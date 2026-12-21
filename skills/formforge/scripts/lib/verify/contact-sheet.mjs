/**
 * Visual Comparison, Contact Sheet & Pixel Parity utilities for Formforge v6.0.0-alpha.6.
 *
 * - Pure Node.js ESM (Node >=18.18.0), zero third-party dependencies.
 * - Uses Chromium `<canvas>` 2D `getImageData` via isolated browser evaluation for pixel decoding.
 * - Enforces HTML entity escaping, deterministic ordering, aspect-ratio preservation,
 *   dimension-mismatch refusal (never silently resizes), and DL-04/CA-05 full-resolution escalation.
 */
import fs from "node:fs";
import path from "node:path";
import { FormforgeError, badArgs } from "../core/errors.mjs";
import { ensureDir, writeAtomic } from "../core/io.mjs";
import {
  assertWritableProjectPath,
  canonicalizeTargetPath,
  getRuntimePaths,
  isPathInside,
  resolveProjectRoot,
  safeSlug,
} from "../core/paths.mjs";

export const CONTACT_SHEET_MODES = Object.freeze([
  "experiment",
  "responsive",
  "component",
  "wallpaper",
  "before-after",
]);

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/**
 * Escape HTML special characters (`& < > " '`) for safe embedding into HTML text and attributes.
 * @param {unknown} str
 * @returns {string}
 */
export function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Parse PNG IHDR width and height from a raw PNG Buffer/Uint8Array in pure JS.
 * @param {Buffer | Uint8Array} buffer
 * @returns {{ width: number, height: number }}
 */
export function parsePngDimensions(buffer) {
  if (!Buffer.isBuffer(buffer) && !(buffer instanceof Uint8Array)) {
    throw badArgs("parsePngDimensions() requires a Buffer or Uint8Array", {
      receivedType: typeof buffer,
    });
  }
  const buf = Buffer.isBuffer(buffer)
    ? buffer
    : Buffer.from(buffer.buffer, buffer.byteOffset, buffer.byteLength);

  if (buf.length < 24) {
    throw badArgs("Invalid PNG buffer: too short to contain PNG signature and IHDR dimensions", {
      byteLength: buf.length,
    });
  }
  if (!buf.subarray(0, 8).equals(PNG_SIGNATURE)) {
    throw badArgs("Invalid PNG buffer: missing PNG magic signature", {
      headerHex: buf.subarray(0, 8).toString("hex"),
    });
  }
  const ihdrLength = buf.readUInt32BE(8);
  const chunkType = buf.subarray(12, 16).toString("ascii");
  if (chunkType !== "IHDR" || ihdrLength !== 13) {
    throw badArgs("Invalid PNG buffer: missing or malformed IHDR chunk", {
      chunkType,
      ihdrLength,
    });
  }
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  if (width === 0 || height === 0) {
    throw badArgs("Invalid PNG buffer: width and height must be positive integers", {
      width,
      height,
    });
  }
  return { width, height };
}

/**
 * Alias for `parsePngDimensions(buffer)`.
 * @param {Buffer | Uint8Array} buffer
 * @returns {{ width: number, height: number }}
 */
export function readPngDimensions(buffer) {
  return parsePngDimensions(buffer);
}

/**
 * Read a local PNG file from disk and validate its header dimensions.
 * @param {string} filePath
 * @param {string} [label]
 * @returns {{ path: string, buffer: Buffer, width: number, height: number }}
 */
function readAndValidatePngFile(filePath, label = "imagePath") {
  if (typeof filePath !== "string" || filePath.trim().length === 0) {
    throw badArgs(`${label} must be a non-empty file path string`, { filePath });
  }
  const resolved = canonicalizeTargetPath(filePath);
  let stat;
  try {
    stat = fs.statSync(resolved);
  } catch (err) {
    throw badArgs(`PNG file does not exist: ${filePath}`, {
      filePath,
      resolvedPath: resolved,
      cause: err instanceof Error ? err.message : String(err),
    });
  }
  if (!stat.isFile()) {
    throw badArgs(`PNG path is not a regular file: ${filePath}`, {
      filePath,
      resolvedPath: resolved,
    });
  }
  let buffer;
  try {
    buffer = fs.readFileSync(resolved);
  } catch (err) {
    throw badArgs(`Unable to read PNG file: ${filePath}`, {
      filePath,
      resolvedPath: resolved,
      cause: err instanceof Error ? err.message : String(err),
    });
  }
  const { width, height } = parsePngDimensions(buffer);
  return { path: resolved, buffer, width, height };
}

/**
 * Acquire a page handle from either a BrowserBackend (`openPage()`) or an existing PageHandle.
 * Tracks whether this function opened the page so only self-opened pages are closed.
 * @param {any} backendOrPage
 * @param {string} callerName
 * @returns {Promise<{ page: any, openedByUs: boolean }>}
 */
async function acquirePageHandle(backendOrPage, callerName) {
  if (!backendOrPage || typeof backendOrPage !== "object") {
    throw badArgs(`${callerName} requires a browser backend or pageHandle`, {
      received: backendOrPage ?? null,
    });
  }
  if (typeof backendOrPage.openPage === "function") {
    const page = await backendOrPage.openPage();
    return { page, openedByUs: true };
  }
  if (typeof backendOrPage.evaluate === "function") {
    return { page: backendOrPage, openedByUs: false };
  }
  throw badArgs(`${callerName} requires a backend with openPage() or a pageHandle with evaluate()`, {
    keys: Object.keys(backendOrPage),
  });
}

/**
 * Build isolated, CSP-hardened, HTML-escaped contact sheet markup.
 * @param {{
 *   title: string,
 *   mode: string,
 *   experimentId: string | null,
 *   route: string | null,
 *   rows: Array<{
 *     id: string,
 *     label: string,
 *     cells: Array<{
 *       viewportWidth: number | null,
 *       label: string,
 *       caption: string | null,
 *       width: number,
 *       height: number,
 *       base64: string,
 *     }>
 *   }>,
 *   maxColumns: number,
 * }} model
 * @returns {string}
 */
function buildContactSheetHtml(model) {
  const metaChips = [
    `<span class="chip">Mode: ${escapeHtml(model.mode)}</span>`,
    model.experimentId ? `<span class="chip">Experiment: ${escapeHtml(model.experimentId)}</span>` : "",
    model.route ? `<span class="chip">Route: ${escapeHtml(model.route)}</span>` : "",
    `<span class="chip">Rows: ${model.rows.length}</span>`,
  ]
    .filter(Boolean)
    .join("");

  const rowsHtml = model.rows
    .map((row) => {
      const cellsHtml = row.cells
        .map((cell) => {
          const vpBadge =
            typeof cell.viewportWidth === "number" ? `${escapeHtml(cell.viewportWidth)}px` : "";
          const dimsBadge = `${cell.width}x${cell.height}`;
          const captionHtml = cell.caption
            ? `<div class="cell-caption">${escapeHtml(cell.caption)}</div>`
            : "";
          return `
            <article class="cell" data-row-id="${escapeHtml(row.id)}"${
              typeof cell.viewportWidth === "number"
                ? ` data-viewport-width="${escapeHtml(cell.viewportWidth)}"`
                : ""
            }>
              <header class="cell-head">
                <span class="cell-label">${escapeHtml(cell.label)}</span>
                <span class="cell-meta">${[vpBadge, dimsBadge].filter(Boolean).join(" · ")}</span>
              </header>
              <div class="cell-frame">
                <img src="data:image/png;base64,${cell.base64}" alt="${escapeHtml(
                  `${row.label} - ${cell.label}`,
                )}" />
              </div>
              ${captionHtml}
            </article>
          `;
        })
        .join("");

      return `
        <section class="sheet-row" data-row-id="${escapeHtml(row.id)}">
          <div class="row-header">
            <span class="row-label">${escapeHtml(row.label)}</span>
            <span class="row-id">${escapeHtml(row.id)}</span>
          </div>
          <div class="row-grid" style="--cols:${Math.max(1, model.maxColumns)};">
            ${cellsHtml}
          </div>
        </section>
      `;
    })
    .join("");

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline';" />
<title>${escapeHtml(model.title)}</title>
<style>
  *, *::before, *::after { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 0;
    background: #0f1115;
    color: #e6eaf2;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    font-size: 13px;
    line-height: 1.4;
  }
  .sheet {
    padding: 20px;
    display: flex;
    flex-direction: column;
    gap: 16px;
  }
  .sheet-header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 12px 16px;
    background: #171b22;
    border: 1px solid #2a3140;
    border-radius: 8px;
  }
  .sheet-title {
    margin: 0;
    font-size: 16px;
    font-weight: 600;
    color: #f8fafc;
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .chip {
    padding: 3px 8px;
    background: #232936;
    border: 1px solid #353e52;
    border-radius: 4px;
    font-size: 11px;
    color: #cbd5e1;
  }
  .sheet-row {
    background: #171b22;
    border: 1px solid #2a3140;
    border-radius: 8px;
    padding: 12px;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .row-header {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 12px;
    border-bottom: 1px solid #252c3a;
    padding-bottom: 6px;
  }
  .row-label {
    font-weight: 600;
    font-size: 14px;
    color: #f1f5f9;
  }
  .row-id {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 11px;
    color: #94a3b8;
  }
  .row-grid {
    display: grid;
    grid-template-columns: repeat(var(--cols), minmax(0, 1fr));
    gap: 12px;
    align-items: start;
  }
  .cell {
    background: #101319;
    border: 1px solid #262d3b;
    border-radius: 6px;
    padding: 8px;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .cell-head {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 8px;
  }
  .cell-label {
    font-weight: 600;
    font-size: 12px;
    color: #e2e8f0;
  }
  .cell-meta {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 11px;
    color: #94a3b8;
    white-space: nowrap;
  }
  .cell-frame {
    width: 100%;
    height: 240px;
    background: #090b0f;
    border: 1px solid #1e2430;
    border-radius: 4px;
    display: flex;
    align-items: center;
    justify-content: center;
    overflow: hidden;
  }
  .cell-frame img {
    width: 100%;
    height: 100%;
    object-fit: contain;
    display: block;
  }
  .cell-caption {
    font-size: 11px;
    color: #94a3b8;
    word-break: break-word;
  }
</style>
</head>
<body>
  <main class="sheet">
    <header class="sheet-header">
      <h1 class="sheet-title">${escapeHtml(model.title)}</h1>
      <div class="chips">${metaChips}</div>
    </header>
    ${rowsHtml}
  </main>
</body>
</html>`;
}

/**
 * Generate a labeled composite PNG contact sheet inside an isolated Chromium page.
 *
 * @param {any} backendOrPage
 * @param {{
 *   title?: string,
 *   experimentId?: string,
 *   route?: string,
 *   filename?: string,
 *   id?: string,
 *   mode?: "experiment" | "responsive" | "component" | "wallpaper" | "before-after",
 *   rows: Array<{
 *     id: string,
 *     label?: string,
 *     cells: Array<{
 *       viewportWidth?: number | null,
 *       label?: string,
 *       imagePath: string,
 *       fullResolutionPath?: string,
 *       caption?: string,
 *     }>,
 *   }>,
 * }} spec
 * @param {{
 *   projectDir?: string,
 *   outputPath?: string,
 *   filename?: string,
 *   viewportWidth?: number,
 *   fullResolutionReviewReason?: string,
 *   preserveSourcePointers?: boolean,
 * }} [options]
 */
export async function generateContactSheet(backendOrPage, spec, options = {}) {
  if (!spec || typeof spec !== "object") {
    throw badArgs("generateContactSheet() requires a spec object", { spec });
  }
  const mode = spec.mode ?? "experiment";
  if (!CONTACT_SHEET_MODES.includes(mode)) {
    throw badArgs(`Invalid contact sheet mode "${mode}"`, {
      mode,
      allowedModes: CONTACT_SHEET_MODES,
    });
  }
  if (!Array.isArray(spec.rows) || spec.rows.length === 0) {
    throw badArgs("generateContactSheet() requires a non-empty spec.rows array");
  }

  const projectRoot = resolveProjectRoot(options.projectDir ?? process.cwd());
  const runtimePaths = getRuntimePaths(projectRoot);
  const fullResDir = path.join(runtimePaths.evidence, "full-resolution");

  let outputPath;
  if (options.outputPath !== undefined && options.outputPath !== null) {
    if (typeof options.outputPath !== "string" || options.outputPath.trim().length === 0) {
      throw badArgs("generateContactSheet() options.outputPath must be a non-empty string", {
        outputPath: options.outputPath,
      });
    }
    const candidateOut = path.isAbsolute(options.outputPath)
      ? options.outputPath
      : path.resolve(projectRoot, options.outputPath);
    outputPath = assertWritableProjectPath(projectRoot, candidateOut);
  } else {
    const rawStem =
      options.filename ||
      spec.filename ||
      spec.experimentId ||
      spec.id ||
      `${mode}-contact-sheet`;
    const safeStem = safeSlug(String(rawStem).replace(/\.png$/i, ""), "contact-sheet");
    outputPath = assertWritableProjectPath(
      projectRoot,
      path.join(runtimePaths.evidence, "contact-sheets", `${safeStem}.png`),
    );
  }

  const orderedVariantIds = [];
  const orderedViewports = [];
  const seenViewports = new Set();
  const fullResolutionPointers = [];
  const seenFullRes = new Set();
  const normalizedRows = [];
  let totalCells = 0;
  let maxColumns = 1;

  for (let rowIdx = 0; rowIdx < spec.rows.length; rowIdx += 1) {
    const row = spec.rows[rowIdx];
    if (!row || typeof row !== "object") {
      throw badArgs(`spec.rows[${rowIdx}] must be an object`);
    }
    if (typeof row.id !== "string" || row.id.trim().length === 0) {
      throw badArgs(`spec.rows[${rowIdx}].id must be a non-empty string`, { row });
    }
    if (!Array.isArray(row.cells) || row.cells.length === 0) {
      throw badArgs(`spec.rows[${rowIdx}].cells must be a non-empty array`, { rowId: row.id });
    }

    const rowId = row.id;
    const rowLabel = typeof row.label === "string" && row.label.trim().length > 0 ? row.label : rowId;
    orderedVariantIds.push(rowId);
    if (row.cells.length > maxColumns) {
      maxColumns = row.cells.length;
    }

    const normalizedCells = [];
    for (let cellIdx = 0; cellIdx < row.cells.length; cellIdx += 1) {
      const cell = row.cells[cellIdx];
      if (!cell || typeof cell !== "object") {
        throw badArgs(`spec.rows[${rowIdx}].cells[${cellIdx}] must be an object`, { rowId });
      }
      const imgInfo = readAndValidatePngFile(
        cell.imagePath,
        `spec.rows[${rowIdx}].cells[${cellIdx}].imagePath`,
      );

      let viewportWidth = null;
      if (cell.viewportWidth !== undefined && cell.viewportWidth !== null) {
        if (!Number.isFinite(cell.viewportWidth) || cell.viewportWidth <= 0) {
          throw badArgs(`Invalid viewportWidth in row "${rowId}" cell ${cellIdx}`, {
            viewportWidth: cell.viewportWidth,
          });
        }
        viewportWidth = Math.round(cell.viewportWidth);
        if (!seenViewports.has(viewportWidth)) {
          seenViewports.add(viewportWidth);
          orderedViewports.push(viewportWidth);
        }
      }

      let pointerPath;
      if (typeof cell.fullResolutionPath === "string" && cell.fullResolutionPath.trim().length > 0) {
        const fullInfo = readAndValidatePngFile(
          cell.fullResolutionPath,
          `spec.rows[${rowIdx}].cells[${cellIdx}].fullResolutionPath`,
        );
        pointerPath = fullInfo.path;
      } else if (
        options.preserveSourcePointers === true ||
        isPathInside(runtimePaths.evidence, imgInfo.path, { resolveSymlinks: true })
      ) {
        pointerPath = imgInfo.path;
      } else {
        const vpTag = viewportWidth !== null ? `${viewportWidth}px` : `cell-${cellIdx}`;
        const destFile = `${safeSlug(rowId, "row")}-r${rowIdx}-c${cellIdx}-${safeSlug(vpTag, "frame")}.png`;
        const destPath = assertWritableProjectPath(projectRoot, path.join(fullResDir, destFile));
        writeAtomic(destPath, imgInfo.buffer, { projectDir: projectRoot });
        pointerPath = canonicalizeTargetPath(destPath);
      }

      if (!seenFullRes.has(pointerPath)) {
        seenFullRes.add(pointerPath);
        fullResolutionPointers.push(pointerPath);
      }

      const cellLabel =
        typeof cell.label === "string" && cell.label.trim().length > 0
          ? cell.label
          : viewportWidth !== null
            ? `${viewportWidth}px`
            : `Frame ${cellIdx + 1}`;

      normalizedCells.push({
        viewportWidth,
        label: cellLabel,
        caption: typeof cell.caption === "string" && cell.caption.length > 0 ? cell.caption : null,
        width: imgInfo.width,
        height: imgInfo.height,
        base64: imgInfo.buffer.toString("base64"),
      });
      totalCells += 1;
    }

    normalizedRows.push({
      id: rowId,
      label: rowLabel,
      cells: normalizedCells,
    });
  }

  const title =
    typeof spec.title === "string" && spec.title.trim().length > 0
      ? spec.title
      : `Formforge Contact Sheet (${mode})`;
  const docHtml = buildContactSheetHtml({
    title,
    mode,
    experimentId: typeof spec.experimentId === "string" ? spec.experimentId : null,
    route: typeof spec.route === "string" ? spec.route : null,
    rows: normalizedRows,
    maxColumns,
  });

  const { page, openedByUs } = await acquirePageHandle(backendOrPage, "generateContactSheet()");
  try {
    if (
      !openedByUs &&
      typeof page.navigate === "function" &&
      (typeof page.url !== "function" || page.url() !== "about:blank")
    ) {
      await page.navigate("about:blank");
    }

    const sheetViewportWidth =
      Number.isFinite(options.viewportWidth) && options.viewportWidth > 0
        ? Math.round(options.viewportWidth)
        : Math.min(1800, Math.max(960, maxColumns * 400 + 80));

    if (typeof page.setViewport === "function") {
      await page.setViewport({
        width: sheetViewportWidth,
        height: 900,
        deviceScaleFactor: 1,
        mobile: false,
      });
    }

    const contentHeight = await page.evaluate(async ({ html }) => {
      if (typeof document !== "undefined" && typeof document.open === "function") {
        document.open();
        document.write(html);
        document.close();

        const imgs = Array.from(document.querySelectorAll("img"));
        await Promise.all(
          imgs.map(
            (img) =>
              new Promise((resolve, reject) => {
                if (img.complete) {
                  if (img.naturalWidth > 0) resolve();
                  else reject(new Error("Contact sheet image failed to decode (naturalWidth === 0)"));
                  return;
                }
                img.addEventListener(
                  "load",
                  () => {
                    if (img.naturalWidth > 0) resolve();
                    else reject(new Error("Contact sheet image loaded with naturalWidth === 0"));
                  },
                  { once: true },
                );
                img.addEventListener(
                  "error",
                  () => reject(new Error("Contact sheet image failed to load")),
                  { once: true },
                );
              }),
          ),
        );

        if (document.fonts && document.fonts.ready) {
          await document.fonts.ready;
        }
        return Math.ceil(document.documentElement.scrollHeight || document.body?.scrollHeight || 900);
      }
      return 900;
    }, { html: docHtml });

    const finalViewportHeight = Math.min(12000, Math.max(400, Number(contentHeight) || 900));
    if (typeof page.setViewport === "function") {
      await page.setViewport({
        width: sheetViewportWidth,
        height: finalViewportHeight,
        deviceScaleFactor: 1,
        mobile: false,
      });
    }

    if (typeof page.captureScreenshot !== "function") {
      throw badArgs("generateContactSheet() pageHandle must implement captureScreenshot()");
    }
    ensureDir(path.dirname(outputPath), { projectDir: projectRoot });
    await page.captureScreenshot(outputPath, { fullPage: true });
  } finally {
    if (openedByUs && typeof page.close === "function") {
      await page.close();
    }
  }

  const outInfo = readAndValidatePngFile(outputPath, "contactSheetPath");

  return {
    contactSheetPath: outInfo.path,
    mode,
    title,
    experimentId: typeof spec.experimentId === "string" ? spec.experimentId : null,
    route: typeof spec.route === "string" ? spec.route : null,
    width: outInfo.width,
    height: outInfo.height,
    rowCount: normalizedRows.length,
    cellCount: totalCells,
    orderedVariantIds,
    orderedViewports,
    fullResolutionPointers,
    fullResolutionReview: {
      required: true,
      performed: false,
      reason:
        typeof options.fullResolutionReviewReason === "string" &&
        options.fullResolutionReviewReason.trim().length > 0
          ? options.fullResolutionReviewReason
          : "Contact sheet is a composite overview only; full-resolution inspection of individual evidence frames has not yet been performed.",
      evidencePointers: [...fullResolutionPointers],
    },
    contextBudget: {
      compositeImages: 1,
      fullResolutionAvailable: fullResolutionPointers.length,
      eagerFullResLoaded: 0,
    },
    limitations: [
      "Contact sheet thumbnails use object-fit: contain scaling; full-resolution inspection of fullResolutionPointers is mandatory before final visual sign-off.",
    ],
  };
}

/**
 * Normalize and validate mask region definitions.
 * @param {unknown} masks
 * @returns {Array<{ x: number, y: number, width: number, height: number, reason: string }>}
 */
function normalizeMasks(masks) {
  if (masks === undefined || masks === null) return [];
  if (!Array.isArray(masks)) {
    throw badArgs("compareScreenshotsMad() options.masks must be an array", { masks });
  }
  return masks.map((m, idx) => {
    if (!m || typeof m !== "object") {
      throw badArgs(`Mask at index ${idx} must be an object`, { mask: m });
    }
    const { x, y, width, height, reason } = m;
    if (
      !Number.isFinite(x) ||
      !Number.isFinite(y) ||
      !Number.isFinite(width) ||
      !Number.isFinite(height)
    ) {
      throw badArgs(`Mask at index ${idx} requires finite numeric x, y, width, and height`, {
        mask: m,
      });
    }
    if (x < 0 || y < 0 || width <= 0 || height <= 0) {
      throw badArgs(`Mask at index ${idx} requires x >= 0, y >= 0, width > 0, and height > 0`, {
        mask: m,
      });
    }
    if (typeof reason !== "string" || reason.trim().length === 0) {
      throw badArgs(`Mask at index ${idx} requires a non-empty justification reason`, {
        mask: m,
      });
    }
    return {
      x,
      y,
      width,
      height,
      reason: reason.trim(),
    };
  });
}

/**
 * Compute RGB Mean Absolute Difference (`0..255` scale) between two PNG screenshots
 * using Chromium `<canvas>` 2D `getImageData` via isolated browser evaluation.
 * Never silently resizes mismatched dimensions.
 *
 * @param {any} backendOrPage
 * @param {string} imagePathA
 * @param {string} imagePathB
 * @param {{
 *   threshold?: number,
 *   masks?: Array<{ x: number, y: number, width: number, height: number, reason: string }>,
 *   channelScale?: "0..255",
 *   captureConditions?: Record<string, unknown> | null,
 * }} [options]
 */
export async function compareScreenshotsMad(backendOrPage, imagePathA, imagePathB, options = {}) {
  const threshold = options.threshold ?? 3.0;
  if (!Number.isFinite(threshold) || threshold < 0) {
    throw badArgs("compareScreenshotsMad() threshold must be a non-negative finite number", {
      threshold,
    });
  }
  const channelScale = options.channelScale ?? "0..255";
  if (channelScale !== "0..255") {
    throw badArgs(`Unsupported channelScale "${channelScale}"; expected "0..255"`, {
      channelScale,
    });
  }
  const maskedRegions = normalizeMasks(options.masks);

  const imgA = readAndValidatePngFile(imagePathA, "imagePathA");
  const imgB = readAndValidatePngFile(imagePathB, "imagePathB");
  const dimensionsA = { width: imgA.width, height: imgA.height };
  const dimensionsB = { width: imgB.width, height: imgB.height };
  const captureConditions = options.captureConditions ?? null;

  // Fast pure-JS PNG IHDR dimension check before touching Chromium: never silently resize.
  if (dimensionsA.width !== dimensionsB.width || dimensionsA.height !== dimensionsB.height) {
    return {
      comparable: false,
      reason: "DIMENSION_MISMATCH",
      dimensionsA,
      dimensionsB,
      width: null,
      height: null,
      comparedPixels: 0,
      comparedChannels: 0,
      channelScale: "0..255",
      mad: null,
      maxChannelDiff: null,
      maskedRegions,
      threshold,
      parityPassed: false,
      captureConditions,
      limitations: [
        `Dimension mismatch (${dimensionsA.width}x${dimensionsA.height} vs ${dimensionsB.width}x${dimensionsB.height}); refused comparison without silent resizing.`,
      ],
    };
  }

  const { page, openedByUs } = await acquirePageHandle(backendOrPage, "compareScreenshotsMad()");
  let evalResult;
  try {
    const dataUrlA = `data:image/png;base64,${imgA.buffer.toString("base64")}`;
    const dataUrlB = `data:image/png;base64,${imgB.buffer.toString("base64")}`;

    evalResult = await page.evaluate(
      async ({ urlA, urlB, expectedWidth, expectedHeight, masks }) => {
        const loadImage = (src) =>
          new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = () => reject(new Error("Chromium failed to decode PNG image"));
            img.src = src;
          });

        const [loadedA, loadedB] = await Promise.all([loadImage(urlA), loadImage(urlB)]);
        if (
          loadedA.naturalWidth !== expectedWidth ||
          loadedA.naturalHeight !== expectedHeight ||
          loadedB.naturalWidth !== expectedWidth ||
          loadedB.naturalHeight !== expectedHeight
        ) {
          return {
            dimensionMismatch: true,
            actualA: { width: loadedA.naturalWidth, height: loadedA.naturalHeight },
            actualB: { width: loadedB.naturalWidth, height: loadedB.naturalHeight },
          };
        }

        const canvasA = document.createElement("canvas");
        canvasA.width = expectedWidth;
        canvasA.height = expectedHeight;
        const ctxA = canvasA.getContext("2d", { willReadFrequently: true });
        if (!ctxA) throw new Error("Unable to acquire 2D canvas context for image A");
        ctxA.drawImage(loadedA, 0, 0);
        const pixelsA = ctxA.getImageData(0, 0, expectedWidth, expectedHeight).data;

        const canvasB = document.createElement("canvas");
        canvasB.width = expectedWidth;
        canvasB.height = expectedHeight;
        const ctxB = canvasB.getContext("2d", { willReadFrequently: true });
        if (!ctxB) throw new Error("Unable to acquire 2D canvas context for image B");
        ctxB.drawImage(loadedB, 0, 0);
        const pixelsB = ctxB.getImageData(0, 0, expectedWidth, expectedHeight).data;

        const totalPixels = expectedWidth * expectedHeight;
        const masked = masks.length > 0 ? new Uint8Array(totalPixels) : null;
        if (masked) {
          for (const m of masks) {
            const x0 = Math.max(0, Math.floor(m.x));
            const y0 = Math.max(0, Math.floor(m.y));
            const x1 = Math.min(expectedWidth, Math.ceil(m.x + m.width));
            const y1 = Math.min(expectedHeight, Math.ceil(m.y + m.height));
            for (let y = y0; y < y1; y += 1) {
              const rowStart = y * expectedWidth;
              for (let x = x0; x < x1; x += 1) {
                masked[rowStart + x] = 1;
              }
            }
          }
        }

        let comparedPixels = 0;
        let sumAbsDiff = 0;
        let maxChannelDiff = 0;

        for (let p = 0; p < totalPixels; p += 1) {
          if (masked && masked[p] === 1) continue;
          comparedPixels += 1;
          const idx = p * 4;
          const dr = Math.abs(pixelsA[idx] - pixelsB[idx]);
          const dg = Math.abs(pixelsA[idx + 1] - pixelsB[idx + 1]);
          const db = Math.abs(pixelsA[idx + 2] - pixelsB[idx + 2]);
          sumAbsDiff += dr + dg + db;
          if (dr > maxChannelDiff) maxChannelDiff = dr;
          if (dg > maxChannelDiff) maxChannelDiff = dg;
          if (db > maxChannelDiff) maxChannelDiff = db;
        }

        return {
          dimensionMismatch: false,
          comparedPixels,
          comparedChannels: comparedPixels * 3,
          sumAbsDiff,
          maxChannelDiff,
        };
      },
      {
        urlA: dataUrlA,
        urlB: dataUrlB,
        expectedWidth: dimensionsA.width,
        expectedHeight: dimensionsA.height,
        masks: maskedRegions,
      },
    );
  } finally {
    if (openedByUs && typeof page.close === "function") {
      await page.close();
    }
  }

  if (!evalResult || typeof evalResult !== "object") {
    throw new FormforgeError(
      "Chromium canvas evaluation returned an invalid result",
      "INTERNAL_ERROR",
      4,
      { evalResult },
    );
  }

  if (evalResult.dimensionMismatch) {
    return {
      comparable: false,
      reason: "DIMENSION_MISMATCH",
      dimensionsA: evalResult.actualA || dimensionsA,
      dimensionsB: evalResult.actualB || dimensionsB,
      width: null,
      height: null,
      comparedPixels: 0,
      comparedChannels: 0,
      channelScale: "0..255",
      mad: null,
      maxChannelDiff: null,
      maskedRegions,
      threshold,
      parityPassed: false,
      captureConditions,
      limitations: [
        "Decoded image dimensions mismatched during Chromium canvas evaluation; refused comparison without silent resizing.",
      ],
    };
  }

  if (evalResult.comparedPixels === 0) {
    return {
      comparable: false,
      reason: "ALL_PIXELS_MASKED",
      dimensionsA,
      dimensionsB,
      width: dimensionsA.width,
      height: dimensionsA.height,
      comparedPixels: 0,
      comparedChannels: 0,
      channelScale: "0..255",
      mad: null,
      maxChannelDiff: null,
      maskedRegions,
      threshold,
      parityPassed: false,
      captureConditions,
      limitations: [
        "All pixels were excluded by maskedRegions; pixel parity cannot be computed on 0 compared pixels.",
      ],
    };
  }

  const mad = evalResult.sumAbsDiff / (evalResult.comparedPixels * 3);
  const limitations = [];
  if (maskedRegions.length > 0) {
    limitations.push(
      `Excluded ${maskedRegions.length} explicitly justified masked region(s) from MAD computation.`,
    );
  }
  if (!captureConditions) {
    limitations.push(
      "Capture conditions were not supplied; pixel parity assumes comparable viewport, DPR, and animation states.",
    );
  }

  return {
    comparable: true,
    width: dimensionsA.width,
    height: dimensionsA.height,
    comparedPixels: evalResult.comparedPixels,
    comparedChannels: evalResult.comparedChannels,
    channelScale: "0..255",
    mad,
    maxChannelDiff: evalResult.maxChannelDiff,
    maskedRegions,
    threshold,
    parityPassed: mad <= threshold,
    captureConditions,
    limitations,
  };
}
