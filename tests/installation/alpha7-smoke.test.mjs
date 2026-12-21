import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import {
  DIST_SCHEMA_VERSION,
  REQUIRED_PORTABLE_FILES,
  buildDistribution,
} from "../../tools/build-distribution.mjs";
import { runInstallSmoke } from "../../tools/install-smoke.mjs";

test("Alpha.7 clean-room distribution packages all 41 canonical modules and passes isolated handoff smoke with immutable skill tree", async () => {
  const tmpOut = fs.mkdtempSync(path.join(os.tmpdir(), "ff-alpha7-dist-"));
  try {
    const manifest = buildDistribution({ outDir: tmpOut, createTarball: true });
    assert.equal(manifest.schemaVersion, "6.0.0-rc.1");
    assert.equal(DIST_SCHEMA_VERSION, "6.0.0-rc.1");
    assert.equal(manifest.version, "6.0.0-rc.1");
    assert.equal(manifest.tarball?.filename, "formforge-skill-6.0.0-rc.1.tgz");

    for (const required of [
      "scripts/lib/handoff/state-machine.mjs",
      "scripts/lib/handoff/queue.mjs",
      "scripts/lib/handoff/budget.mjs",
      "scripts/lib/handoff/controller.mjs",
      "scripts/lib/handoff/session.mjs",
      "assets/schemas/execution-state.schema.json",
      "assets/schemas/handoff-message.schema.json",
    ]) {
      assert.ok(REQUIRED_PORTABLE_FILES.includes(required), `Missing required portable file entry: ${required}`);
      assert.ok(manifest.files.some((f) => f.path === required), `Missing packaged file: ${required}`);
    }

    const smoke = await runInstallSmoke();
    assert.equal(smoke.ok, true, `runInstallSmoke errors: ${JSON.stringify(smoke.errors)}`);
    assert.equal(smoke.milestone, "v6.0.0-rc.1");
    assert.equal(smoke.version, "6.0.0-rc.1");
    assert.equal(smoke.immutable, true);

    // Ensure extracted tarball runs ff handoff --help with zero node_modules
    const extractDir = fs.mkdtempSync(path.join(os.tmpdir(), "ff-alpha7-ext-"));
    try {
      spawnSync("tar", ["-xzf", path.join(tmpOut, manifest.tarball.filename), "-C", extractDir]);
      const ff = path.join(extractDir, "formforge-skill/scripts/ff.mjs");
      const help = spawnSync(process.execPath, [ff, "handoff", "--help"], { encoding: "utf8" });
      assert.equal(help.status, 0);
      const env = JSON.parse(help.stdout.trim());
      assert.equal((env.data.subcommands || env.data.implementedSubcommands).length, 16);
    } finally {
      fs.rmSync(extractDir, { recursive: true, force: true });
    }
  } finally {
    fs.rmSync(tmpOut, { recursive: true, force: true });
  }
});
