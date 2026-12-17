import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  MEDIA_PROVIDER_STATUS,
  OPTIONAL_MEDIA_PROVIDER_SPECS,
  detectOptionalMediaProviders,
  runDoctor,
} from "../../skills/formforge/scripts/lib/doctor/env-check.mjs";

const ALLOWED_STATUSES = new Set(Object.values(MEDIA_PROVIDER_STATUS));
const EXPECTED_PROVIDER_IDS = [
  "sharp",
  "cwebp",
  "avifenc",
  "vite-imagetools",
  "next/image",
  "astro:assets",
  "ffmpeg",
  "fonttools",
];

function makeTempProject(prefix = "ff-provider-test-") {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function assertSection53Shape(entry) {
  assert.equal(typeof entry.providerId, "string");
  assert.equal(ALLOWED_STATUSES.has(entry.status), true, `Unexpected status: ${entry.status}`);
  assert.ok(entry.source === null || typeof entry.source === "string");
  assert.ok(entry.resolvedVersion === null || typeof entry.resolvedVersion === "string");
  assert.ok(entry.runtimeCompatible === null || typeof entry.runtimeCompatible === "boolean");
  assert.equal(Array.isArray(entry.capabilities), true);
  assert.equal(Array.isArray(entry.verifiedCapabilities), true);
  assert.equal(Array.isArray(entry.limitations), true);
}

function findProvider(list, id) {
  const found = list.find((p) => p.providerId === id);
  assert.ok(found, `Expected provider "${id}" in results`);
  return found;
}

describe("Optional media provider detection (Section 53)", () => {
  it("reports all 8 canonical providers as NOT_INSTALLED in an empty project with empty PATH", (t) => {
    const dir = makeTempProject();
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

    const providers = detectOptionalMediaProviders(dir, {
      env: { PATH: "" },
      platform: "linux",
      nodeVersion: "v18.20.4",
    });

    assert.equal(providers.length, OPTIONAL_MEDIA_PROVIDER_SPECS.length);
    assert.deepEqual(
      providers.map((p) => p.providerId),
      EXPECTED_PROVIDER_IDS,
    );
    for (const p of providers) {
      assertSection53Shape(p);
      assert.equal(p.status, MEDIA_PROVIDER_STATUS.NOT_INSTALLED);
      assert.deepEqual(p.verifiedCapabilities, []);
    }
  });

  it("distinguishes declared-not-installed packages from absent and installed packages", (t) => {
    const dir = makeTempProject();
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

    fs.writeFileSync(
      path.join(dir, "package.json"),
      JSON.stringify({
        name: "declared-only",
        version: "1.0.0",
        devDependencies: {
          "vite-imagetools": "^7.0.0",
          sharp: "^0.33.5",
        },
      }),
      "utf8",
    );

    const providers = detectOptionalMediaProviders(dir, {
      env: { PATH: "" },
      platform: "linux",
      nodeVersion: "v18.20.4",
    });

    const viteTools = findProvider(providers, "vite-imagetools");
    assertSection53Shape(viteTools);
    assert.equal(viteTools.status, MEDIA_PROVIDER_STATUS.NOT_INSTALLED);
    assert.equal(viteTools.source, "package.json");
    assert.equal(viteTools.resolvedVersion, "^7.0.0");
    assert.ok(viteTools.limitations.includes("declared-not-installed"));

    const sharp = findProvider(providers, "sharp");
    assertSection53Shape(sharp);
    assert.equal(sharp.status, MEDIA_PROVIDER_STATUS.NOT_INSTALLED);
    assert.equal(sharp.source, "package.json");
    assert.equal(sharp.runtimeCompatible, true);
  });

  it("detects installed packages via metadata without executing package JS (present-unverified)", (t) => {
    const dir = makeTempProject();
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

    fs.writeFileSync(
      path.join(dir, "package.json"),
      JSON.stringify({ name: "installed-pkg", version: "1.0.0", dependencies: { sharp: "0.33.5" } }),
      "utf8",
    );
    const sharpDir = path.join(dir, "node_modules", "sharp");
    fs.mkdirSync(sharpDir, { recursive: true });
    fs.writeFileSync(
      path.join(sharpDir, "package.json"),
      JSON.stringify({ name: "sharp", version: "0.33.5", main: "index.js", engines: { node: "^18.17.0 || >=20.3.0" } }),
      "utf8",
    );
    // Poisoned entrypoint: must NEVER be executed during detection
    fs.writeFileSync(
      path.join(sharpDir, "index.js"),
      `throw new Error("MUST_NOT_EXECUTE_SHARP");\n`,
      "utf8",
    );

    const providers = detectOptionalMediaProviders(dir, {
      env: { PATH: "" },
      platform: "linux",
      nodeVersion: "v18.20.4",
    });

    const sharp = findProvider(providers, "sharp");
    assertSection53Shape(sharp);
    assert.equal(sharp.status, MEDIA_PROVIDER_STATUS.AVAILABLE_UNVERIFIED);
    assert.equal(sharp.source, "node_modules");
    assert.equal(sharp.resolvedVersion, "0.33.5");
    assert.equal(sharp.runtimeCompatible, true);
    assert.deepEqual(sharp.verifiedCapabilities, []);
  });

  it("reports VERSION_INCOMPATIBLE honestly when sharp >=0.34 is declared or installed on Node 18", (t) => {
    const dir = makeTempProject();
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

    // Case A: declared sharp ^0.34.0 on Node 18.20.4
    fs.writeFileSync(
      path.join(dir, "package.json"),
      JSON.stringify({ name: "sharp-v034", version: "1.0.0", dependencies: { sharp: "^0.34.0" } }),
      "utf8",
    );

    const onNode18 = detectOptionalMediaProviders(dir, {
      env: { PATH: "" },
      platform: "linux",
      nodeVersion: "v18.20.4",
    });
    const sharp18 = findProvider(onNode18, "sharp");
    assertSection53Shape(sharp18);
    assert.equal(sharp18.status, MEDIA_PROVIDER_STATUS.VERSION_INCOMPATIBLE);
    assert.equal(sharp18.runtimeCompatible, false);
    assert.ok(sharp18.limitations.length > 0);

    // Case B: installed sharp 0.34.2 with engines.node >=20.12.0 on Node 18 vs Node 20.12.0
    const sharpDir = path.join(dir, "node_modules", "sharp");
    fs.mkdirSync(sharpDir, { recursive: true });
    fs.writeFileSync(
      path.join(sharpDir, "package.json"),
      JSON.stringify({ name: "sharp", version: "0.34.2", engines: { node: ">=20.12.0" } }),
      "utf8",
    );

    const installedNode18 = detectOptionalMediaProviders(dir, {
      env: { PATH: "" },
      platform: "linux",
      nodeVersion: "v18.20.4",
    });
    const sharpInst18 = findProvider(installedNode18, "sharp");
    assert.equal(sharpInst18.status, MEDIA_PROVIDER_STATUS.VERSION_INCOMPATIBLE);
    assert.equal(sharpInst18.resolvedVersion, "0.34.2");
    assert.equal(sharpInst18.runtimeCompatible, false);

    const installedNode20 = detectOptionalMediaProviders(dir, {
      env: { PATH: "" },
      platform: "linux",
      nodeVersion: "v20.12.0",
    });
    const sharpInst20 = findProvider(installedNode20, "sharp");
    assert.equal(sharpInst20.status, MEDIA_PROVIDER_STATUS.AVAILABLE_UNVERIFIED);
    assert.equal(sharpInst20.runtimeCompatible, true);
  });

  it("detects framework-native next/image and astro:assets from installed framework packages", (t) => {
    const dir = makeTempProject();
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

    fs.writeFileSync(
      path.join(dir, "package.json"),
      JSON.stringify({ name: "fw-app", version: "1.0.0", dependencies: { next: "14.2.0", astro: "4.15.0" } }),
      "utf8",
    );
    for (const [pkg, ver] of [["next", "14.2.0"], ["astro", "4.15.0"]]) {
      const pDir = path.join(dir, "node_modules", pkg);
      fs.mkdirSync(pDir, { recursive: true });
      fs.writeFileSync(path.join(pDir, "package.json"), JSON.stringify({ name: pkg, version: ver }), "utf8");
    }

    const providers = detectOptionalMediaProviders(dir, {
      env: { PATH: "" },
      platform: "linux",
      nodeVersion: "v18.20.4",
    });

    const nextImg = findProvider(providers, "next/image");
    assertSection53Shape(nextImg);
    assert.equal(nextImg.status, MEDIA_PROVIDER_STATUS.AVAILABLE_UNVERIFIED);
    assert.equal(nextImg.source, "framework:next");
    assert.equal(nextImg.resolvedVersion, "14.2.0");

    const astroAssets = findProvider(providers, "astro:assets");
    assertSection53Shape(astroAssets);
    assert.equal(astroAssets.status, MEDIA_PROVIDER_STATUS.AVAILABLE_UNVERIFIED);
    assert.equal(astroAssets.source, "framework:astro");
    assert.equal(astroAssets.resolvedVersion, "4.15.0");
  });

  it("verifies CLI binaries via real ffmpeg (if on PATH) and controlled probeBinary checks + explicit failure", (t) => {
    const dir = makeTempProject();
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

    // Real PATH check for ffmpeg if present on host
    const realProviders = detectOptionalMediaProviders(dir, {
      env: process.env,
      platform: process.platform,
      verifyBinaries: true,
    });
    const realFfmpeg = findProvider(realProviders, "ffmpeg");
    assertSection53Shape(realFfmpeg);
    if (realFfmpeg.status === MEDIA_PROVIDER_STATUS.AVAILABLE_VERIFIED) {
      assert.equal(realFfmpeg.source, "PATH");
      assert.equal(realFfmpeg.runtimeCompatible, true);
      assert.ok(realFfmpeg.verifiedCapabilities.length > 0);
    }

    // Controlled fake bin dir for cwebp (verified), avifenc (probe fails), pyftsubset (blocked)
    const binDir = path.join(dir, "fake-bin");
    fs.mkdirSync(binDir, { recursive: true });
    for (const name of ["cwebp", "avifenc", "pyftsubset"]) {
      const p = path.join(binDir, name);
      fs.writeFileSync(p, "#!/bin/sh\nexit 0\n", { mode: 0o755 });
      fs.chmodSync(p, 0o755);
    }

    const controlled = detectOptionalMediaProviders(dir, {
      env: { PATH: binDir },
      platform: "linux",
      probeBinary: (_binPath, _args, providerId) => {
        if (providerId === "cwebp") return { ok: true, version: "1.4.0" };
        if (providerId === "avifenc") return { ok: false, blocked: false, error: "exit-1" };
        if (providerId === "fonttools") return { ok: false, blocked: true, error: "EACCES" };
        return { ok: false };
      },
    });

    const cwebp = findProvider(controlled, "cwebp");
    assert.equal(cwebp.status, MEDIA_PROVIDER_STATUS.AVAILABLE_VERIFIED);
    assert.equal(cwebp.resolvedVersion, "1.4.0");
    assert.deepEqual(cwebp.verifiedCapabilities, ["webp"]);

    const avifenc = findProvider(controlled, "avifenc");
    assert.equal(avifenc.status, MEDIA_PROVIDER_STATUS.AVAILABLE_UNVERIFIED);
    assert.deepEqual(avifenc.verifiedCapabilities, []);
    assert.ok(avifenc.limitations.includes("exit-1"));

    const fonttools = findProvider(controlled, "fonttools");
    assert.equal(fonttools.status, MEDIA_PROVIDER_STATUS.ENVIRONMENT_BLOCKED);
    assert.deepEqual(fonttools.verifiedCapabilities, []);
    assert.ok(fonttools.limitations.includes("EACCES"));
  });

  it("includes optionalMediaProviders in runDoctor() without breaking existing doctor fields", async (t) => {
    const dir = makeTempProject();
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

    const report = await runDoctor({
      projectDir: dir,
      env: { PATH: "" },
      platform: "linux",
    });

    assert.equal(report.mandatoryOk, true);
    assert.equal(report.commands.assets, "IMPLEMENTED");
    assert.equal(Array.isArray(report.optionalMediaProviders), true);
    assert.equal(report.optionalMediaProviders.length, 8);
    for (const p of report.optionalMediaProviders) {
      assertSection53Shape(p);
    }
  });
});
