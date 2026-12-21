import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const TEST_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(TEST_DIR, "../..");
const SKILL_ROOT = path.join(REPO_ROOT, "skills/formforge");
const FONTS_DIR = path.join(SKILL_ROOT, "assets/fonts");
const INVENTORY_PATH = path.join(FONTS_DIR, "inventory.json");
const ROOT_NOTICES_PATH = path.join(REPO_ROOT, "THIRD_PARTY_NOTICES.md");
const SKILL_NOTICES_PATH = path.join(SKILL_ROOT, "THIRD_PARTY_NOTICES.md");

const ALLOWED_LICENSES = new Set(["OFL-1.1", "Apache-2.0"]);
const MAX_BUNDLED_FONT_BYTES = 400_000;

test("bundled WOFF2 fonts have valid wOF2 headers, exact sizes, exact SHA-256 digests, and <= 400,000 bytes total", () => {
  assert.equal(fs.existsSync(INVENTORY_PATH), true, "Missing skills/formforge/assets/fonts/inventory.json");
  const inventory = JSON.parse(fs.readFileSync(INVENTORY_PATH, "utf8"));

  assert.ok(Array.isArray(inventory.fonts) && inventory.fonts.length > 0, "inventory.fonts must be a non-empty array");
  assert.equal(inventory.maxTotalBytes, MAX_BUNDLED_FONT_BYTES);

  const diskWoff2Files = fs
    .readdirSync(FONTS_DIR)
    .filter((f) => f.endsWith(".woff2"))
    .sort();
  const invWoff2Files = inventory.fonts.map((f) => f.file).sort();
  assert.deepEqual(diskWoff2Files, invWoff2Files, "WOFF2 files on disk must match inventory.json 1-to-1");

  let totalBytes = 0;
  for (const entry of inventory.fonts) {
    assert.equal(entry.format, "woff2", `${entry.id}: format must be woff2`);
    assert.equal(entry.redistributable, true, `${entry.id}: redistributable must be true`);
    assert.ok(ALLOWED_LICENSES.has(entry.license), `${entry.id}: disallowed license ${entry.license}`);

    const fontPath = path.join(FONTS_DIR, entry.file);
    assert.equal(fs.existsSync(fontPath), true, `Missing bundled font file: ${entry.file}`);

    const buf = fs.readFileSync(fontPath);
    assert.ok(buf.length >= 48, `${entry.file}: file shorter than 48-byte WOFF2 header`);

    // Exact wOF2 magic signature: 77 4F 46 32
    assert.equal(buf[0], 0x77, `${entry.file}: invalid magic byte 0`);
    assert.equal(buf[1], 0x4f, `${entry.file}: invalid magic byte 1`);
    assert.equal(buf[2], 0x46, `${entry.file}: invalid magic byte 2`);
    assert.equal(buf[3], 0x32, `${entry.file}: invalid magic byte 3`);

    // WOFF2 header declared length (bytes 8..11 big-endian) must match actual byte size
    const declaredLength = buf.readUInt32BE(8);
    assert.equal(declaredLength, buf.length, `${entry.file}: WOFF2 header length (${declaredLength}) != disk bytes (${buf.length})`);

    // Exact byte size & SHA-256 digest must match inventory.json
    assert.equal(buf.length, entry.bytes, `${entry.file}: inventory bytes mismatch`);
    const sha256 = crypto.createHash("sha256").update(buf).digest("hex");
    assert.equal(sha256, entry.sha256, `${entry.file}: SHA-256 mismatch`);

    totalBytes += buf.length;
  }

  assert.equal(totalBytes, inventory.totalBytes, "inventory.totalBytes must match actual sum of .woff2 bytes");
  assert.ok(
    totalBytes <= MAX_BUNDLED_FONT_BYTES,
    `Total bundled font size ${totalBytes} exceeds ${MAX_BUNDLED_FONT_BYTES} bytes (400 KB decimal)`,
  );
});

test("bundled font system contains zero Fontshare assets and preserves verified license files", () => {
  const inventory = JSON.parse(fs.readFileSync(INVENTORY_PATH, "utf8"));
  assert.equal(inventory.policy?.fontshareBundled, false);

  for (const entry of inventory.fonts) {
    const combined = `${entry.id} ${entry.family} ${entry.file} ${entry.sourceUrl} ${entry.attribution}`;
    assert.doesNotMatch(combined, /fontshare/i, `Fontshare asset forbidden in bundled fonts: ${entry.id}`);

    const licensePath = path.join(SKILL_ROOT, entry.licenseFile);
    assert.equal(fs.existsSync(licensePath), true, `Missing license file: ${entry.licenseFile}`);
    const licenseText = fs.readFileSync(licensePath, "utf8");
    assert.match(licenseText, /SIL OPEN FONT LICENSE Version 1\.1/, `Invalid OFL-1.1 text in ${entry.licenseFile}`);
  }
});

test("root and skill THIRD_PARTY_NOTICES.md are in sync and document every bundled font", () => {
  assert.equal(fs.existsSync(ROOT_NOTICES_PATH), true, "Missing root THIRD_PARTY_NOTICES.md");
  assert.equal(fs.existsSync(SKILL_NOTICES_PATH), true, "Missing skills/formforge/THIRD_PARTY_NOTICES.md");

  const rootText = fs.readFileSync(ROOT_NOTICES_PATH, "utf8");
  const skillText = fs.readFileSync(SKILL_NOTICES_PATH, "utf8");
  assert.equal(rootText, skillText, "Root and skill THIRD_PARTY_NOTICES.md must stay in sync");

  const inventory = JSON.parse(fs.readFileSync(INVENTORY_PATH, "utf8"));
  for (const entry of inventory.fonts) {
    assert.ok(rootText.includes(entry.family), `THIRD_PARTY_NOTICES.md missing family: ${entry.family}`);
    assert.ok(rootText.includes(entry.file), `THIRD_PARTY_NOTICES.md missing file: ${entry.file}`);
    assert.ok(rootText.includes(entry.sourceUrl), `THIRD_PARTY_NOTICES.md missing sourceUrl: ${entry.sourceUrl}`);
  }
});

test("font evidence files match live bundled font inventory and bundle size", (t) => {
  const inv = JSON.parse(fs.readFileSync(INVENTORY_PATH, "utf8"));
  const evDir = path.join(REPO_ROOT, ".alpha4-evidence/fonts");
  if (!fs.existsSync(path.join(evDir, "inventory.json"))) {
    t.diagnostic(".alpha4-evidence/fonts/* not present on clean checkout; live font inventory already verified.");
    assert.ok(inv.totalBytes > 0 && inv.totalBytes <= 400000);
    assert.equal(inv.policy?.fontshareBundled, false);
    return;
  }
  const evInv = JSON.parse(fs.readFileSync(path.join(evDir, "inventory.json"), "utf8"));
  const evLic = JSON.parse(fs.readFileSync(path.join(evDir, "license-verification.json"), "utf8"));
  const evSize = JSON.parse(fs.readFileSync(path.join(evDir, "bundle-size.json"), "utf8"));

  assert.equal(evInv.totalBytes, inv.totalBytes);
  assert.equal(evSize.totalBytes, inv.totalBytes);
  assert.equal(evSize.pass, true);
  assert.equal(evLic.pass, true);
  assert.equal(evLic.policy.fontshareBundledCount, 0);
});
