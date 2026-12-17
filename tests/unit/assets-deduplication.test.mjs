import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { detectDuplicates, streamHashFileSha256 } from "../../skills/formforge/scripts/lib/assets/media-audit.mjs";

test("assets-deduplication: streaming SHA-256 detects exact duplicates without mutating files", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ff-dedup-"));
  try {
    const fileA = path.join(tmpDir, "a.bin");
    const fileB = path.join(tmpDir, "b.bin");
    const fileC = path.join(tmpDir, "c.bin");
    const sharedPayload = Buffer.alloc(65536, 0x42);
    const uniquePayload = Buffer.alloc(4096, 0x99);

    fs.writeFileSync(fileA, sharedPayload);
    fs.writeFileSync(fileB, sharedPayload);
    fs.writeFileSync(fileC, uniquePayload);

    const beforeStatA = fs.statSync(fileA);
    const beforeStatB = fs.statSync(fileB);

    const res = await detectDuplicates(["a.bin", "b.bin", "c.bin"], { projectDir: tmpDir });
    assert.equal(res.readOnly, true);
    assert.equal(res.totalFilesHashed, 3);
    assert.equal(res.uniqueFileCount, 2);
    assert.equal(res.duplicateFileCount, 1);
    assert.equal(res.bytesReclaimable, 65536);
    assert.equal(res.groups.length, 1);
    assert.deepEqual(res.groups[0].files, ["a.bin", "b.bin"]);

    const directHash = await streamHashFileSha256(fileA);
    assert.equal(res.groups[0].sha256, directHash.sha256);

    // Non-mutation verification
    assert.equal(fs.existsSync(fileA), true);
    assert.equal(fs.existsSync(fileB), true);
    assert.equal(fs.statSync(fileA).mtimeMs, beforeStatA.mtimeMs);
    assert.equal(fs.statSync(fileB).mtimeMs, beforeStatB.mtimeMs);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("assets-deduplication: rejects symlink escape outside project boundary with exitCode 3", async () => {
  const projectDir = fs.mkdtempSync(path.join(os.tmpdir(), "ff-dedup-proj-"));
  const outsideDir = fs.mkdtempSync(path.join(os.tmpdir(), "ff-dedup-out-"));
  try {
    const secretFile = path.join(outsideDir, "outside.bin");
    fs.writeFileSync(secretFile, Buffer.from("outside-secret"));
    const escapeLink = path.join(projectDir, "escape.bin");
    fs.symlinkSync(secretFile, escapeLink);

    await assert.rejects(
      () => detectDuplicates(["escape.bin"], { projectDir }),
      (err) => err && err.code === "PATH_OUTSIDE_PROJECT" && err.exitCode === 3,
    );
  } finally {
    fs.rmSync(projectDir, { recursive: true, force: true });
    fs.rmSync(outsideDir, { recursive: true, force: true });
  }
});
