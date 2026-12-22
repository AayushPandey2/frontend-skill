import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";

import {
  CONTACT_SHEET_MODES,
  escapeHtml,
  generateContactSheet,
  parsePngDimensions,
  readPngDimensions,
} from "../../skills/formforge/scripts/lib/verify/contact-sheet.mjs";
import { createBrowserBackend } from "../../skills/formforge/scripts/lib/verify/backend.mjs";
import { FormforgeError } from "../../skills/formforge/scripts/lib/core/errors.mjs";
import { SKILL_ROOT, getRuntimePaths } from "../../skills/formforge/scripts/lib/core/paths.mjs";
import { detectBrowser } from "../../skills/formforge/scripts/lib/doctor/env-check.mjs";

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, "ascii");
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodeRgbaPng(width, height, pixelFn) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = 1 + width * 4;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y += 1) {
    const rowOff = y * stride;
    raw[rowOff] = 0; // filter type 0
    for (let x = 0; x < width; x += 1) {
      const [r, g, b, a = 255] = pixelFn(x, y);
      const pxOff = rowOff + 1 + x * 4;
      raw[pxOff] = r;
      raw[pxOff + 1] = g;
      raw[pxOff + 2] = b;
      raw[pxOff + 3] = a;
    }
  }

  const compressed = zlib.deflateSync(raw);
  return Buffer.concat([
    PNG_MAGIC,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", compressed),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

function makeTempDir(prefix = "ff-contact-sheet-") {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function hasUsableBrowser() {
  const detected = detectBrowser();
  return Boolean(
    detected.executablePath &&
      (detected.status === "FOUND_BUT_UNVERIFIED" || detected.status === "AVAILABLE"),
  );
}

test("parsePngDimensions / readPngDimensions parses valid PNG headers and rejects malformed buffers", () => {
  const png1 = encodeRgbaPng(17, 9, () => [255, 0, 0, 255]);
  assert.deepEqual(parsePngDimensions(png1), { width: 17, height: 9 });
  assert.deepEqual(readPngDimensions(new Uint8Array(png1)), { width: 17, height: 9 });

  assert.throws(
    () => parsePngDimensions("not-a-buffer"),
    (err) => err instanceof FormforgeError && err.code === "BAD_ARGS" && err.exitCode === 2,
  );
  assert.throws(
    () => parsePngDimensions(Buffer.from([0x89, 0x50, 0x4e])),
    (err) => err instanceof FormforgeError && err.code === "BAD_ARGS",
  );
  assert.throws(
    () => parsePngDimensions(Buffer.from("JPEG_NOT_PNG_00000000000000000000")),
    (err) => err instanceof FormforgeError && err.code === "BAD_ARGS",
  );

  // Zero dimension PNG IHDR should be refused
  const badDim = Buffer.from(png1);
  badDim.writeUInt32BE(0, 16);
  assert.throws(
    () => parsePngDimensions(badDim),
    (err) => err instanceof FormforgeError && err.code === "BAD_ARGS",
  );

  // Malformed chunk type
  const badChunk = Buffer.from(png1);
  badChunk.write("XXXX", 12, "ascii");
  assert.throws(
    () => parsePngDimensions(badChunk),
    (err) => err instanceof FormforgeError && err.code === "BAD_ARGS",
  );
});

test("escapeHtml safely escapes &, <, >, \", and ' characters", () => {
  assert.equal(
    escapeHtml(`<script>alert("xss" & '1')</script>`),
    "&lt;script&gt;alert(&quot;xss&quot; &amp; &#39;1&#39;)&lt;/script&gt;",
  );
  assert.equal(escapeHtml(null), "");
  assert.equal(escapeHtml(1440), "1440");
});

test("generateContactSheet rejects invalid specs, missing images, and unsafe output paths", async (t) => {
  const tmpDir = makeTempDir();
  t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));

  const validPngPath = path.join(tmpDir, "valid.png");
  fs.writeFileSync(validPngPath, encodeRgbaPng(10, 10, () => [10, 20, 30, 255]));

  const badPngPath = path.join(tmpDir, "not-png.png");
  fs.writeFileSync(badPngPath, "not a png");

  const fakePage = {
    async setViewport() {},
    async evaluate() {
      return 600;
    },
    async captureScreenshot() {},
  };

  await assert.rejects(
    () =>
      generateContactSheet(
        fakePage,
        { mode: "invalid-mode", rows: [{ id: "a", cells: [{ imagePath: validPngPath }] }] },
        { projectDir: tmpDir },
      ),
    (err) => err instanceof FormforgeError && err.code === "BAD_ARGS",
  );

  await assert.rejects(
    () => generateContactSheet(fakePage, { mode: "experiment", rows: [] }, { projectDir: tmpDir }),
    (err) => err instanceof FormforgeError && err.code === "BAD_ARGS",
  );

  await assert.rejects(
    () =>
      generateContactSheet(
        fakePage,
        { mode: "experiment", rows: [{ id: "a", cells: [{ imagePath: path.join(tmpDir, "missing.png") }] }] },
        { projectDir: tmpDir },
      ),
    (err) => err instanceof FormforgeError && err.code === "BAD_ARGS",
  );

  await assert.rejects(
    () =>
      generateContactSheet(
        fakePage,
        { mode: "experiment", rows: [{ id: "a", cells: [{ imagePath: badPngPath }] }] },
        { projectDir: tmpDir },
      ),
    (err) => err instanceof FormforgeError && err.code === "BAD_ARGS",
  );

  // Path escape outside projectDir
  await assert.rejects(
    () =>
      generateContactSheet(
        fakePage,
        { mode: "experiment", rows: [{ id: "a", cells: [{ imagePath: validPngPath }] }] },
        { projectDir: tmpDir, outputPath: path.join(tmpDir, "..", "escape.png") },
      ),
    (err) => err instanceof FormforgeError && err.code === "PATH_OUTSIDE_PROJECT" && err.exitCode === 3,
  );

  // Skill root immutability enforcement
  await assert.rejects(
    () =>
      generateContactSheet(
        fakePage,
        { mode: "experiment", rows: [{ id: "a", cells: [{ imagePath: validPngPath }] }] },
        { projectDir: tmpDir, outputPath: path.join(SKILL_ROOT, "evil.png") },
      ),
    (err) =>
      err instanceof FormforgeError && err.code === "SKILL_IMMUTABILITY_VIOLATION" && err.exitCode === 3,
  );
});

test("generateContactSheet preserves mode contracts, fullResolutionReview honesty, and pageHandle ownership", async (t) => {
  const tmpDir = makeTempDir();
  t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));

  const imgPath = path.join(tmpDir, "sample.png");
  fs.writeFileSync(imgPath, encodeRgbaPng(16, 12, () => [30, 80, 140, 255]));

  let capturedHtml = "";
  let callerPageClosed = false;
  const mockPage = {
    url() {
      return "about:blank";
    },
    async setViewport() {},
    async evaluate(_fn, arg) {
      if (arg && typeof arg.html === "string") {
        capturedHtml = arg.html;
      }
      return 720;
    },
    async captureScreenshot(outPath) {
      fs.mkdirSync(path.dirname(outPath), { recursive: true });
      fs.writeFileSync(outPath, encodeRgbaPng(960, 720, () => [15, 17, 21, 255]));
    },
    async close() {
      callerPageClosed = true;
    },
  };

  for (const mode of CONTACT_SHEET_MODES) {
    const res = await generateContactSheet(
      mockPage,
      {
        mode,
        title: `Title <script>window.__xss=1</script> & "quotes"`,
        experimentId: `exp-<img src=x onerror=alert(1)>`,
        route: "/pricing?a=1&b=2",
        rows: [
          {
            id: "baseline",
            label: `Baseline <b>bold</b>`,
            cells: [
              {
                viewportWidth: 1440,
                label: `Desktop 'single'`,
                imagePath: imgPath,
                caption: `<svg onload="window.__xss=2">caption</svg>`,
              },
            ],
          },
        ],
      },
      { projectDir: tmpDir, filename: `sheet-${mode}` },
    );

    assert.equal(res.mode, mode);
    assert.equal(res.fullResolutionReview.required, true);
    assert.equal(res.fullResolutionReview.performed, false);
    assert.equal(res.contextBudget.compositeImages, 1);
    assert.equal(res.contextBudget.fullResolutionAvailable, 1);
    assert.equal(res.contextBudget.eagerFullResLoaded, 0);
    assert.equal(res.fullResolutionPointers.length, 1);
    assert.ok(
      res.fullResolutionPointers[0].includes(path.join(".formforge", "evidence", "full-resolution")),
    );
    assert.ok(fs.existsSync(res.fullResolutionPointers[0]));
  }

  // Caller-supplied pageHandle must NEVER be closed by generateContactSheet
  assert.equal(callerPageClosed, false);

  // Verify strict HTML escaping in generated HTML
  assert.ok(!capturedHtml.includes("<script>"));
  assert.ok(!capturedHtml.includes("<img src=x"));
  assert.ok(!capturedHtml.includes("<svg onload"));
  assert.ok(capturedHtml.includes("&lt;script&gt;window.__xss=1&lt;/script&gt;"));
  assert.ok(capturedHtml.includes("object-fit: contain"));
});

test(
  "generateContactSheet renders real Chromium composite PNG across multiple rows & viewports without XSS execution",
  { skip: !hasUsableBrowser() },
  async (t) => {
    const tmpDir = makeTempDir();
    const backend = await createBrowserBackend({ projectDir: tmpDir });
    t.after(async () => {
      await backend.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    });

    const runtimePaths = getRuntimePaths(tmpDir);
    const baselineDir = path.join(runtimePaths.evidence, "baseline");
    const variantsDir = path.join(runtimePaths.evidence, "variants");
    fs.mkdirSync(baselineDir, { recursive: true });
    fs.mkdirSync(variantsDir, { recursive: true });

    const imgBase1440 = path.join(baselineDir, "base-1440.png");
    const imgBase768 = path.join(baselineDir, "base-768.png");
    const imgBase320 = path.join(baselineDir, "base-320.png");
    const imgVarA1440 = path.join(variantsDir, "var-a-1440.png");
    const imgVarA768 = path.join(variantsDir, "var-a-768.png");
    const imgVarA320 = path.join(variantsDir, "var-a-320.png");

    fs.writeFileSync(imgBase1440, encodeRgbaPng(144, 90, () => [20, 40, 80, 255]));
    fs.writeFileSync(imgBase768, encodeRgbaPng(76, 102, () => [30, 60, 100, 255]));
    fs.writeFileSync(imgBase320, encodeRgbaPng(32, 56, () => [40, 80, 120, 255]));
    fs.writeFileSync(imgVarA1440, encodeRgbaPng(144, 90, () => [120, 40, 40, 255]));
    fs.writeFileSync(imgVarA768, encodeRgbaPng(76, 102, () => [140, 60, 50, 255]));
    fs.writeFileSync(imgVarA320, encodeRgbaPng(32, 56, () => [160, 80, 60, 255]));

    const result = await generateContactSheet(
      backend,
      {
        mode: "experiment",
        title: `Hero Experiment <script>window.__xss=true</script>`,
        experimentId: "exp-hero-01",
        route: "/landing",
        rows: [
          {
            id: "baseline",
            label: "Baseline",
            cells: [
              { viewportWidth: 1440, label: "Desktop", imagePath: imgBase1440, caption: "Original hero" },
              { viewportWidth: 768, label: "Tablet", imagePath: imgBase768, caption: "Tablet stack" },
              { viewportWidth: 320, label: "Mobile", imagePath: imgBase320, caption: "Mobile view" },
            ],
          },
          {
            id: "variant-a",
            label: `Variant A <img src=x onerror="window.__xss=true">`,
            cells: [
              { viewportWidth: 1440, label: "Desktop", imagePath: imgVarA1440, caption: "Warm accent" },
              { viewportWidth: 768, label: "Tablet", imagePath: imgVarA768, caption: "Warm tablet" },
              { viewportWidth: 320, label: "Mobile", imagePath: imgVarA320, caption: "Warm mobile" },
            ],
          },
        ],
      },
      { projectDir: tmpDir },
    );

    assert.ok(fs.existsSync(result.contactSheetPath));
    assert.ok(
      result.contactSheetPath.startsWith(path.join(runtimePaths.evidence, "contact-sheets")),
    );

    const outBuf = fs.readFileSync(result.contactSheetPath);
    assert.ok(outBuf.subarray(0, 8).equals(PNG_MAGIC));
    const parsedDims = parsePngDimensions(outBuf);
    assert.equal(result.width, parsedDims.width);
    assert.equal(result.height, parsedDims.height);
    assert.ok(result.width >= 960);
    assert.ok(result.height >= 400);

    assert.equal(result.rowCount, 2);
    assert.equal(result.cellCount, 6);
    assert.deepEqual(result.orderedVariantIds, ["baseline", "variant-a"]);
    assert.deepEqual(result.orderedViewports, [1440, 768, 320]);
    assert.equal(result.fullResolutionPointers.length, 6);
    assert.deepEqual(result.fullResolutionPointers, [
      imgBase1440,
      imgBase768,
      imgBase320,
      imgVarA1440,
      imgVarA768,
      imgVarA320,
    ]);
    assert.equal(result.fullResolutionReview.required, true);
    assert.equal(result.fullResolutionReview.performed, false);
    assert.deepEqual(result.fullResolutionReview.evidencePointers, result.fullResolutionPointers);
    assert.deepEqual(result.contextBudget, {
      compositeImages: 1,
      fullResolutionAvailable: 6,
      eagerFullResLoaded: 0,
    });

    // Also verify XSS payload inside an existing pageHandle does not execute in real Chromium
    const page = await backend.openPage();
    try {
      await generateContactSheet(
        page,
        {
          mode: "before-after",
          title: `<script>window.__ff_xss = 1;</script>`,
          rows: [
            {
              id: "before",
              label: `<img src="invalid" onerror="window.__ff_xss = 2">`,
              cells: [{ label: "Before", imagePath: imgBase320 }],
            },
            {
              id: "after",
              label: "After",
              cells: [{ label: "After", imagePath: imgVarA320 }],
            },
          ],
        },
        { projectDir: tmpDir, filename: "xss-check" },
      );

      const xssState = await page.evaluate(() => ({
        xssFlag: window.__ff_xss ?? null,
        imgCount: document.querySelectorAll("img").length,
        titleText: document.querySelector(".sheet-title")?.textContent,
      }));
      assert.equal(xssState.xssFlag, null);
      assert.equal(xssState.imgCount, 2);
      assert.equal(xssState.titleText, `<script>window.__ff_xss = 1;</script>`);
    } finally {
      await page.close();
    }
  },
);
