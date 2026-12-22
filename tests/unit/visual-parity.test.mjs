import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";

import { compareScreenshotsMad } from "../../skills/formforge/scripts/lib/verify/contact-sheet.mjs";
import { createBrowserBackend } from "../../skills/formforge/scripts/lib/verify/backend.mjs";
import { FormforgeError } from "../../skills/formforge/scripts/lib/core/errors.mjs";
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
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = 1 + width * 4;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y += 1) {
    const rowOff = y * stride;
    raw[rowOff] = 0;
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

function makeTempDir(prefix = "ff-visual-parity-") {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function hasUsableBrowser() {
  const detected = detectBrowser();
  return Boolean(
    detected.executablePath &&
      (detected.status === "FOUND_BUT_UNVERIFIED" || detected.status === "AVAILABLE"),
  );
}

test("compareScreenshotsMad refuses dimension mismatch immediately in pure JS without silent resizing", async (t) => {
  const tmpDir = makeTempDir();
  t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));

  const img20x20 = path.join(tmpDir, "a.png");
  const img20x21 = path.join(tmpDir, "b.png");
  fs.writeFileSync(img20x20, encodeRgbaPng(20, 20, () => [10, 20, 30, 255]));
  fs.writeFileSync(img20x21, encodeRgbaPng(20, 21, () => [10, 20, 30, 255]));

  // Pass null as backendOrPage to prove pure-JS IHDR check returns before touching Chromium
  const res = await compareScreenshotsMad(null, img20x20, img20x21, {
    captureConditions: { viewport: "20x20" },
  });

  assert.equal(res.comparable, false);
  assert.equal(res.reason, "DIMENSION_MISMATCH");
  assert.deepEqual(res.dimensionsA, { width: 20, height: 20 });
  assert.deepEqual(res.dimensionsB, { width: 20, height: 21 });
  assert.equal(res.width, null);
  assert.equal(res.height, null);
  assert.equal(res.comparedPixels, 0);
  assert.equal(res.comparedChannels, 0);
  assert.equal(res.channelScale, "0..255");
  assert.equal(res.mad, null);
  assert.equal(res.maxChannelDiff, null);
  assert.equal(res.parityPassed, false);
  assert.deepEqual(res.captureConditions, { viewport: "20x20" });
  assert.ok(Array.isArray(res.limitations) && res.limitations.length > 0);
});

test("compareScreenshotsMad validates inputs, threshold, channelScale, and mask justification", async (t) => {
  const tmpDir = makeTempDir();
  t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));

  const imgA = path.join(tmpDir, "a.png");
  const badPng = path.join(tmpDir, "bad.png");
  fs.writeFileSync(imgA, encodeRgbaPng(10, 10, () => [10, 20, 30, 255]));
  fs.writeFileSync(badPng, "corrupt");

  await assert.rejects(
    () => compareScreenshotsMad(null, path.join(tmpDir, "missing.png"), imgA),
    (err) => err instanceof FormforgeError && err.code === "BAD_ARGS",
  );
  await assert.rejects(
    () => compareScreenshotsMad(null, imgA, badPng),
    (err) => err instanceof FormforgeError && err.code === "BAD_ARGS",
  );
  await assert.rejects(
    () => compareScreenshotsMad(null, imgA, imgA, { threshold: -1 }),
    (err) => err instanceof FormforgeError && err.code === "BAD_ARGS",
  );
  await assert.rejects(
    () => compareScreenshotsMad(null, imgA, imgA, { channelScale: "0..1" }),
    (err) => err instanceof FormforgeError && err.code === "BAD_ARGS",
  );
  await assert.rejects(
    () =>
      compareScreenshotsMad(null, imgA, imgA, {
        masks: [{ x: 0, y: 0, width: 4, height: 4, reason: "   " }],
      }),
    (err) => err instanceof FormforgeError && err.code === "BAD_ARGS",
  );
  await assert.rejects(
    () =>
      compareScreenshotsMad(null, imgA, imgA, {
        masks: [{ x: 0, y: 0, width: 0, height: 4, reason: "invalid zero width" }],
      }),
    (err) => err instanceof FormforgeError && err.code === "BAD_ARGS",
  );
});

test(
  "compareScreenshotsMad computes exact MAD === 0.0, known RGB deltas, mask exclusion, and threshold parity via Chromium <canvas>",
  { skip: !hasUsableBrowser() },
  async (t) => {
    const tmpDir = makeTempDir();
    const backend = await createBrowserBackend({ projectDir: tmpDir });
    t.after(async () => {
      await backend.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    });

    const imgBase = path.join(tmpDir, "base.png");
    const imgClone = path.join(tmpDir, "clone.png");
    const imgDelta3 = path.join(tmpDir, "delta3.png");
    const imgDeltaFail = path.join(tmpDir, "delta-fail.png");
    const imgMaskedDiff = path.join(tmpDir, "masked-diff.png");

    // 20x20 varied pattern for identical comparison
    fs.writeFileSync(
      imgBase,
      encodeRgbaPng(20, 20, (x, y) => [(x * 10) % 256, (y * 12) % 256, ((x + y) * 5) % 256, 255]),
    );
    fs.writeFileSync(
      imgClone,
      encodeRgbaPng(20, 20, (x, y) => [(x * 10) % 256, (y * 12) % 256, ((x + y) * 5) % 256, 255]),
    );

    // Identical PNGs -> MAD === 0.0
    const identical = await compareScreenshotsMad(backend, imgBase, imgClone, {
      captureConditions: { viewport: "20x20", deviceScaleFactor: 1 },
    });
    assert.equal(identical.comparable, true);
    assert.equal(identical.width, 20);
    assert.equal(identical.height, 20);
    assert.equal(identical.comparedPixels, 400);
    assert.equal(identical.comparedChannels, 1200);
    assert.equal(identical.channelScale, "0..255");
    assert.equal(identical.mad, 0.0);
    assert.equal(identical.maxChannelDiff, 0);
    assert.equal(identical.threshold, 3.0);
    assert.equal(identical.parityPassed, true);
    assert.deepEqual(identical.maskedRegions, []);
    assert.deepEqual(identical.captureConditions, { viewport: "20x20", deviceScaleFactor: 1 });

    // Exact known delta: (10,20,30) vs (12,23,34) -> dr=2, dg=3, db=4 => MAD = (2+3+4)/3 = 3.0
    const imgSolidA = path.join(tmpDir, "solid-a.png");
    fs.writeFileSync(imgSolidA, encodeRgbaPng(20, 20, () => [10, 20, 30, 255]));
    fs.writeFileSync(imgDelta3, encodeRgbaPng(20, 20, () => [12, 23, 34, 255]));
    fs.writeFileSync(imgDeltaFail, encodeRgbaPng(20, 20, () => [13, 23, 34, 255]));

    const exactBoundary = await compareScreenshotsMad(backend, imgSolidA, imgDelta3);
    assert.equal(exactBoundary.comparable, true);
    assert.equal(exactBoundary.mad, 3.0);
    assert.equal(exactBoundary.maxChannelDiff, 4);
    assert.equal(exactBoundary.parityPassed, true);

    // (10,20,30) vs (13,23,34) -> MAD = 10/3 = 3.3333... > 3.0
    const overThreshold = await compareScreenshotsMad(backend, imgSolidA, imgDeltaFail);
    assert.equal(overThreshold.comparable, true);
    assert.ok(Math.abs(overThreshold.mad - 10 / 3) < 1e-12);
    assert.equal(overThreshold.maxChannelDiff, 4);
    assert.equal(overThreshold.parityPassed, false);

    // Raising threshold to 3.5 passes the same image pair
    const relaxedThreshold = await compareScreenshotsMad(backend, imgSolidA, imgDeltaFail, {
      threshold: 3.5,
    });
    assert.equal(relaxedThreshold.threshold, 3.5);
    assert.equal(relaxedThreshold.parityPassed, true);

    // Localized difference inside [2..7, 2..7] (5x5 = 25 pixels)
    fs.writeFileSync(
      imgMaskedDiff,
      encodeRgbaPng(20, 20, (x, y) => {
        if (x >= 2 && x < 7 && y >= 2 && y < 7) {
          return [210, 120, 80, 255];
        }
        return [(x * 10) % 256, (y * 12) % 256, ((x + y) * 5) % 256, 255];
      }),
    );

    const unmasked = await compareScreenshotsMad(backend, imgBase, imgMaskedDiff);
    assert.equal(unmasked.comparable, true);
    assert.ok(unmasked.mad > 3.0);
    assert.equal(unmasked.parityPassed, false);

    const masks = [{ x: 2, y: 2, width: 5, height: 5, reason: "Dynamic live clock badge" }];
    const masked = await compareScreenshotsMad(backend, imgBase, imgMaskedDiff, { masks });
    assert.equal(masked.comparable, true);
    assert.equal(masked.comparedPixels, 375);
    assert.equal(masked.comparedChannels, 1125);
    assert.equal(masked.mad, 0.0);
    assert.equal(masked.maxChannelDiff, 0);
    assert.equal(masked.parityPassed, true);
    assert.deepEqual(masked.maskedRegions, masks);

    // Mask covering 100% of image returns ALL_PIXELS_MASKED
    const allMasked = await compareScreenshotsMad(backend, imgBase, imgClone, {
      masks: [{ x: 0, y: 0, width: 20, height: 20, reason: "Full frame mask" }],
    });
    assert.equal(allMasked.comparable, false);
    assert.equal(allMasked.reason, "ALL_PIXELS_MASKED");
    assert.equal(allMasked.comparedPixels, 0);
    assert.equal(allMasked.mad, null);
    assert.equal(allMasked.parityPassed, false);

    // Real Chromium screenshot capture comparison + verify provided pageHandle is not closed
    const page = await backend.openPage();
    try {
      await page.setViewport({ width: 200, height: 120, deviceScaleFactor: 1 });
      await page.evaluate(() => {
        document.body.style.margin = "0";
        document.body.style.background = "rgb(20, 40, 80)";
      });
      const shot1 = path.join(tmpDir, "shot1.png");
      const shot2 = path.join(tmpDir, "shot2.png");
      const shot3 = path.join(tmpDir, "shot3.png");
      await page.captureScreenshot(shot1);
      await page.captureScreenshot(shot2);
      await page.evaluate(() => {
        document.body.style.background = "rgb(220, 40, 80)";
      });
      await page.captureScreenshot(shot3);

      const sameShotRes = await compareScreenshotsMad(page, shot1, shot2);
      assert.equal(sameShotRes.comparable, true);
      assert.equal(sameShotRes.mad, 0.0);
      assert.equal(sameShotRes.parityPassed, true);

      const diffShotRes = await compareScreenshotsMad(page, shot1, shot3);
      assert.equal(diffShotRes.comparable, true);
      assert.ok(diffShotRes.mad > 3.0);
      assert.equal(diffShotRes.parityPassed, false);
    } finally {
      await page.close();
    }
  },
);
