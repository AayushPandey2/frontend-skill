import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  inspectAssetBuffer,
  inspectAssetFile,
  SUPPORT_STATUS,
} from "../../skills/formforge/scripts/lib/assets/magic-bytes.mjs";

/**
 * Independently constructed minimal binary fixtures per format specification.
 */
function buildMinimalPng(width, height, { bitDepth = 8, colorType = 6, ihdrLen = 13 } = {}) {
  const buf = Buffer.alloc(33);
  // PNG 8-byte signature
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(buf, 0);
  buf.writeUInt32BE(ihdrLen, 8);
  buf.write("IHDR", 12, "ascii");
  buf.writeUInt32BE(width, 16);
  buf.writeUInt32BE(height, 20);
  buf[24] = bitDepth;
  buf[25] = colorType;
  buf[26] = 0; // compression
  buf[27] = 0; // filter
  buf[28] = 0; // interlace
  // 4-byte placeholder CRC (header parser does not require pixel decode)
  buf.writeUInt32BE(0xdeadbeef, 29);
  return buf;
}

function buildMinimalJpeg(width, height, { exifOrientation = null, extraPaddingFf = false } = {}) {
  const parts = [Buffer.from([0xff, 0xd8])]; // SOI

  if (exifOrientation !== null) {
    // Minimal APP1 Exif TIFF (little-endian "II") with 1 IFD0 entry for tag 0x0112 (Orientation)
    const tiff = Buffer.alloc(26);
    tiff.write("II", 0, "ascii");
    tiff.writeUInt16LE(42, 2);
    tiff.writeUInt32LE(8, 4); // IFD0 offset
    tiff.writeUInt16LE(1, 8); // 1 directory entry
    tiff.writeUInt16LE(0x0112, 10); // Orientation tag
    tiff.writeUInt16LE(3, 12); // SHORT
    tiff.writeUInt32LE(1, 14); // count 1
    tiff.writeUInt16LE(exifOrientation, 18); // value
    tiff.writeUInt32LE(0, 22); // next IFD

    const exifPayload = Buffer.concat([Buffer.from("Exif\x00\x00", "ascii"), tiff]);
    const app1Header = Buffer.alloc(4);
    app1Header[0] = 0xff;
    app1Header[1] = 0xe1;
    app1Header.writeUInt16BE(exifPayload.length + 2, 2);
    parts.push(app1Header, exifPayload);
  }

  if (extraPaddingFf) {
    parts.push(Buffer.from([0xff, 0xff, 0xff]));
  }

  // SOF0 marker: FF C0, length 11, precision 8, height, width, 1 component
  const sof = Buffer.alloc(13);
  sof[0] = 0xff;
  sof[1] = 0xc0;
  sof.writeUInt16BE(11, 2);
  sof[4] = 8;
  sof.writeUInt16BE(height, 5);
  sof.writeUInt16BE(width, 7);
  sof[9] = 1;
  sof[10] = 1;
  sof[11] = 0x11;
  sof[12] = 0;
  parts.push(sof, Buffer.from([0xff, 0xd9])); // EOI

  return Buffer.concat(parts);
}

function buildMinimalWebpVp8(width, height) {
  const buf = Buffer.alloc(30);
  buf.write("RIFF", 0, "ascii");
  buf.writeUInt32LE(22, 4); // fileSize - 8
  buf.write("WEBP", 8, "ascii");
  buf.write("VP8 ", 12, "ascii");
  buf.writeUInt32LE(10, 16);
  // Keyframe tag (bit 0 = 0)
  buf[20] = 0x10;
  buf[21] = 0x00;
  buf[22] = 0x00;
  // VP8 start code
  buf[23] = 0x9d;
  buf[24] = 0x01;
  buf[25] = 0x2a;
  buf.writeUInt16LE(width & 0x3fff, 26);
  buf.writeUInt16LE(height & 0x3fff, 28);
  return buf;
}

function buildMinimalWebpVp8l(width, height, hasAlpha = true) {
  const buf = Buffer.alloc(25);
  buf.write("RIFF", 0, "ascii");
  buf.writeUInt32LE(17, 4);
  buf.write("WEBP", 8, "ascii");
  buf.write("VP8L", 12, "ascii");
  buf.writeUInt32LE(5, 16);
  buf[20] = 0x2f;
  const packed = ((width - 1) & 0x3fff) | (((height - 1) & 0x3fff) << 14) | ((hasAlpha ? 1 : 0) << 28);
  buf.writeUInt32LE(packed >>> 0, 21);
  return buf;
}

function buildMinimalWebpVp8x(width, height, { animated = true, alpha = true } = {}) {
  const buf = Buffer.alloc(30);
  buf.write("RIFF", 0, "ascii");
  buf.writeUInt32LE(22, 4);
  buf.write("WEBP", 8, "ascii");
  buf.write("VP8X", 12, "ascii");
  buf.writeUInt32LE(10, 16);
  buf[20] = (animated ? 0x02 : 0) | (alpha ? 0x10 : 0);
  const wMinus1 = width - 1;
  const hMinus1 = height - 1;
  buf[24] = wMinus1 & 0xff;
  buf[25] = (wMinus1 >> 8) & 0xff;
  buf[26] = (wMinus1 >> 16) & 0xff;
  buf[27] = hMinus1 & 0xff;
  buf[28] = (hMinus1 >> 8) & 0xff;
  buf[29] = (hMinus1 >> 16) & 0xff;
  return buf;
}

function makeIsoBox(type, payload) {
  const header = Buffer.alloc(8);
  header.writeUInt32BE(8 + payload.length, 0);
  header.write(type, 4, "ascii");
  return Buffer.concat([header, payload]);
}

function makeIsoFullBox(type, version, flags, payload) {
  const vf = Buffer.alloc(4);
  vf[0] = version & 0xff;
  vf[1] = (flags >> 16) & 0xff;
  vf[2] = (flags >> 8) & 0xff;
  vf[3] = flags & 0xff;
  return makeIsoBox(type, Buffer.concat([vf, payload]));
}

/**
 * Build a minimal AVIF where the FIRST `ispe` box belongs to a non-primary thumbnail (itemId 2, 160x90)
 * and the SECOND `ispe` box belongs to the primary image (itemId 1, 1440x900).
 */
function buildMinimalAvifWithNonPrimaryFirstIspe() {
  const ftyp = makeIsoBox("ftyp", Buffer.from("avif\x00\x00\x00\x00mif1avif", "ascii"));

  // pitm: primaryItemId = 1 (version 0, 2-byte item ID)
  const pitmPayload = Buffer.alloc(2);
  pitmPayload.writeUInt16BE(1, 0);
  const pitm = makeIsoFullBox("pitm", 0, 0, pitmPayload);

  // ipco: propIndex 1 = thumbnail ispe (160x90), propIndex 2 = primary ispe (1440x900)
  const ispeThumbPayload = Buffer.alloc(8);
  ispeThumbPayload.writeUInt32BE(160, 0);
  ispeThumbPayload.writeUInt32BE(90, 4);
  const ispeThumb = makeIsoFullBox("ispe", 0, 0, ispeThumbPayload);

  const ispePrimaryPayload = Buffer.alloc(8);
  ispePrimaryPayload.writeUInt32BE(1440, 0);
  ispePrimaryPayload.writeUInt32BE(900, 4);
  const ispePrimary = makeIsoFullBox("ispe", 0, 0, ispePrimaryPayload);

  const ipco = makeIsoBox("ipco", Buffer.concat([ispeThumb, ispePrimary]));

  // ipma (version 0, flags 0): 2 entries:
  //   item 2 -> propIndex 1 (thumbnail)
  //   item 1 -> propIndex 2 (primary)
  const ipmaPayload = Buffer.alloc(4 + 4 + 4);
  ipmaPayload.writeUInt32BE(2, 0); // entry_count = 2
  // entry 1: itemId=2, assocCount=1, propIndex=1
  ipmaPayload.writeUInt16BE(2, 4);
  ipmaPayload[6] = 1;
  ipmaPayload[7] = 1;
  // entry 2: itemId=1, assocCount=1, propIndex=2 (essential bit 0x80 set -> 0x82)
  ipmaPayload.writeUInt16BE(1, 8);
  ipmaPayload[10] = 1;
  ipmaPayload[11] = 0x80 | 2;
  const ipma = makeIsoFullBox("ipma", 0, 0, ipmaPayload);

  const iprp = makeIsoBox("iprp", Buffer.concat([ipco, ipma]));
  const meta = makeIsoFullBox("meta", 0, 0, Buffer.concat([pitm, iprp]));

  return Buffer.concat([ftyp, meta]);
}

function buildMinimalWoff2({ totalBytes = 64, declaredLength = 64, numTables = 12, totalSfntSize = 16384 } = {}) {
  const buf = Buffer.alloc(totalBytes);
  buf.write("wOF2", 0, "ascii");
  buf.writeUInt32BE(0x00010000, 4); // TrueType flavor
  buf.writeUInt32BE(declaredLength, 8);
  buf.writeUInt16BE(numTables, 12);
  buf.writeUInt16BE(0, 14); // reserved
  buf.writeUInt32BE(totalSfntSize, 16);
  buf.writeUInt32BE(totalBytes - 48, 20);
  buf.writeUInt16BE(1, 24);
  buf.writeUInt16BE(0, 26);
  return buf;
}

test("magic-bytes: parses valid PNG header and dimensions", () => {
  const png = buildMinimalPng(640, 480);
  const res = inspectAssetBuffer(png, { filePath: "hero.png" });
  assert.equal(res.valid, true);
  assert.equal(res.detectedFormat, "png");
  assert.equal(res.extensionMismatch, false);
  assert.equal(res.supportStatus, SUPPORT_STATUS.SUPPORTED_METADATA);
  assert.equal(res.width, 640);
  assert.equal(res.height, 480);
  assert.equal(res.headerOnlyInspection, true);
});

test("magic-bytes: parses JPEG with padding 0xFF and EXIF orientation", () => {
  const jpg = buildMinimalJpeg(1280, 720, { exifOrientation: 6, extraPaddingFf: true });
  const res = inspectAssetBuffer(jpg, { filePath: "photo.jpg" });
  assert.equal(res.valid, true);
  assert.equal(res.detectedFormat, "jpeg");
  assert.equal(res.width, 1280);
  assert.equal(res.height, 720);
  assert.equal(res.details.orientationParsed, true);
  assert.equal(res.details.orientation, 6);
  assert.equal(res.details.orientationSwapsDimensions, true);
  assert.equal(res.details.effectiveWidth, 720);
  assert.equal(res.details.effectiveHeight, 1280);
});

test("magic-bytes: parses JPEG without EXIF and explicitly reports orientationParsed: false", () => {
  const jpg = buildMinimalJpeg(800, 600);
  const res = inspectAssetBuffer(jpg, { filePath: "plain.jpeg" });
  assert.equal(res.valid, true);
  assert.equal(res.width, 800);
  assert.equal(res.height, 600);
  assert.equal(res.details.orientationParsed, false);
  assert.equal(res.details.orientation, null);
});

test("magic-bytes: parses WebP VP8, VP8L, and VP8X (with animation flag)", () => {
  const vp8 = inspectAssetBuffer(buildMinimalWebpVp8(800, 600), { filePath: "a.webp" });
  assert.equal(vp8.valid, true);
  assert.equal(vp8.detectedFormat, "webp");
  assert.equal(vp8.width, 800);
  assert.equal(vp8.height, 600);
  assert.equal(vp8.details.variant, "VP8");

  const vp8l = inspectAssetBuffer(buildMinimalWebpVp8l(512, 256, true), { filePath: "b.webp" });
  assert.equal(vp8l.valid, true);
  assert.equal(vp8l.width, 512);
  assert.equal(vp8l.height, 256);
  assert.equal(vp8l.details.variant, "VP8L");
  assert.equal(vp8l.details.hasAlpha, true);

  const vp8x = inspectAssetBuffer(buildMinimalWebpVp8x(1920, 1080, { animated: true }), { filePath: "c.webp" });
  assert.equal(vp8x.valid, true);
  assert.equal(vp8x.width, 1920);
  assert.equal(vp8x.height, 1080);
  assert.equal(vp8x.animated, true);
  assert.equal(vp8x.details.variant, "VP8X");
});

test("magic-bytes: resolves AVIF primary item ispe (never blindly picking first ispe)", () => {
  const avif = buildMinimalAvifWithNonPrimaryFirstIspe();
  const res = inspectAssetBuffer(avif, { filePath: "editorial.avif" });
  assert.equal(res.valid, true);
  assert.equal(res.detectedFormat, "avif");
  assert.equal(res.supportStatus, SUPPORT_STATUS.SUPPORTED_METADATA);
  assert.equal(res.width, 1440);
  assert.equal(res.height, 900);
  assert.equal(res.details.primaryItemId, 1);
  assert.equal(res.details.ispeCount, 2);
});

test("magic-bytes: reports AVIF without pitm/ipma as PARTIALLY_SUPPORTED / UNRESOLVED_METADATA", () => {
  const ftypOnly = makeIsoBox("ftyp", Buffer.from("avif\x00\x00\x00\x00mif1avif", "ascii"));
  const res = inspectAssetBuffer(ftypOnly, { filePath: "minimal.avif" });
  assert.equal(res.valid, true);
  assert.equal(res.detectedFormat, "avif");
  assert.equal(res.supportStatus, SUPPORT_STATUS.PARTIALLY_SUPPORTED);
  assert.equal(res.metadataStatus, "UNRESOLVED_METADATA");
  assert.equal(res.width, null);
  assert.equal(res.height, null);
});

test("magic-bytes: parses valid WOFF2 and rejects length mismatch", () => {
  const validWoff2 = buildMinimalWoff2({ totalBytes: 64, declaredLength: 64, numTables: 12 });
  const okRes = inspectAssetBuffer(validWoff2, { filePath: "inter.woff2" });
  assert.equal(okRes.valid, true);
  assert.equal(okRes.detectedFormat, "woff2");
  assert.equal(okRes.width, null);
  assert.equal(okRes.height, null);
  assert.equal(okRes.details.numTables, 12);
  assert.ok(okRes.limitations.some((l) => /glyph/i.test(l)));

  const badWoff2 = buildMinimalWoff2({ totalBytes: 64, declaredLength: 999, numTables: 12 });
  const badRes = inspectAssetBuffer(badWoff2, { filePath: "corrupt.woff2" });
  assert.equal(badRes.valid, false);
  assert.ok(badRes.errors.some((e) => e.code === "WOFF2_LENGTH_MISMATCH"));
});

test("magic-bytes: flags SVG active content warnings without executing", () => {
  const svg = Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" onload="alert(1)"><script>evil()</script><a href="javascript:void(0)"/></svg>',
    "utf8",
  );
  const res = inspectAssetBuffer(svg, { filePath: "icon.svg" });
  assert.equal(res.valid, true);
  assert.equal(res.detectedFormat, "svg");
  assert.equal(res.supportStatus, SUPPORT_STATUS.PARTIALLY_SUPPORTED);
  assert.equal(res.details.hasActiveContent, true);
  assert.ok(res.details.activeContentFlags.includes("SVG_ACTIVE_SCRIPT"));
  assert.ok(res.details.activeContentFlags.includes("SVG_INLINE_EVENT_HANDLER"));
  assert.ok(res.details.activeContentFlags.includes("SVG_JAVASCRIPT_URI"));
});

test("magic-bytes: detects extension mismatch, truncated headers, malformed lengths, invalid dimensions, and unsupported formats", () => {
  // Extension mismatch: PNG bytes with .jpg filename
  const mismatch = inspectAssetBuffer(buildMinimalPng(100, 100), { filePath: "fake.jpg" });
  assert.equal(mismatch.valid, true);
  assert.equal(mismatch.detectedFormat, "png");
  assert.equal(mismatch.declaredExtensionFormat, "jpeg");
  assert.equal(mismatch.extensionMismatch, true);

  // Truncated PNG
  const truncPng = inspectAssetBuffer(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]), {
    filePath: "trunc.png",
  });
  assert.equal(truncPng.valid, false);
  assert.ok(truncPng.errors.some((e) => e.code === "PNG_TRUNCATED_HEADER"));

  // Malformed PNG IHDR length
  const badIhdr = inspectAssetBuffer(buildMinimalPng(100, 100, { ihdrLen: 12 }), { filePath: "bad.png" });
  assert.equal(badIhdr.valid, false);
  assert.ok(badIhdr.errors.some((e) => e.code === "PNG_INVALID_IHDR"));

  // Invalid PNG dimensions (0x100)
  const zeroDim = inspectAssetBuffer(buildMinimalPng(0, 100), { filePath: "zero.png" });
  assert.equal(zeroDim.valid, false);
  assert.ok(zeroDim.errors.some((e) => e.code === "PNG_INVALID_DIMENSIONS"));

  // Unsupported format
  const unknown = inspectAssetBuffer(Buffer.from("NOT_A_KNOWN_BINARY_FORMAT_12345"), { filePath: "data.bin" });
  assert.equal(unknown.valid, false);
  assert.equal(unknown.supportStatus, SUPPORT_STATUS.UNSUPPORTED_FORMAT);

  // Bounded disk read via inspectAssetFile
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ff-magic-"));
  try {
    const filePath = path.join(tmpDir, "disk.png");
    fs.writeFileSync(filePath, buildMinimalPng(320, 240));
    const diskRes = inspectAssetFile(filePath);
    assert.equal(diskRes.valid, true);
    assert.equal(diskRes.width, 320);
    assert.equal(diskRes.height, 240);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
