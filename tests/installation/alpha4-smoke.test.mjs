import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  DIST_SCHEMA_VERSION,
  REQUIRED_PORTABLE_FILES,
  buildDistribution,
} from "../../tools/build-distribution.mjs";
import { runInstallSmoke } from "../../tools/install-smoke.mjs";

describe("Formforge v6.0.0-alpha.4 distribution & clean-room tarball smoke (Section 82)", () => {
  it("packages all 22 canonical modules, 15 guides, visual schemas/policies, taxonomy, bundled WOFF2 fonts (<=400KB), and licenses with zero leaks", () => {
    const tmpOut = fs.mkdtempSync(path.join(os.tmpdir(), "ff-alpha4-dist-"));
    try {
      const manifest = buildDistribution({ outDir: tmpOut, createTarball: true });
      assert.equal(manifest.schemaVersion, "6.0.0-rc.1");
      assert.equal(DIST_SCHEMA_VERSION, "6.0.0-rc.1");
      assert.equal(manifest.version, "6.0.0-rc.1");
      assert.equal(manifest.tarball?.filename, "formforge-skill-6.0.0-rc.1.tgz");

      const included = new Set(manifest.files.map((f) => f.path));
      for (const req of REQUIRED_PORTABLE_FILES) {
        assert.equal(included.has(req), true, `Missing required portable file: ${req}`);
      }

      const bundledRefs = [...included].filter((p) => p.startsWith("references/") && p.endsWith(".md"));
      assert.equal(bundledRefs.length, 15, `Expected 15 bundled reference guides, got ${bundledRefs.length}`);

      const bundledFonts = manifest.files.filter((f) => f.path.startsWith("assets/fonts/") && f.path.endsWith(".woff2"));
      assert.ok(bundledFonts.length >= 5, `Expected >=5 bundled WOFF2 fonts, got ${bundledFonts.length}`);
      const totalFontBytes = bundledFonts.reduce((sum, f) => sum + f.bytes, 0);
      assert.ok(totalFontBytes > 0 && totalFontBytes <= 400000, `Bundled WOFF2 total (${totalFontBytes}B) exceeded 400,000B`);

      for (const p of included) {
        assert.equal(p.includes("node_modules"), false, `Leaked node_modules: ${p}`);
        assert.equal(p.includes(".alpha1-evidence"), false, `Leaked .alpha1-evidence: ${p}`);
        assert.equal(p.includes(".alpha2-evidence"), false, `Leaked .alpha2-evidence: ${p}`);
        assert.equal(p.includes(".alpha3-evidence"), false, `Leaked .alpha3-evidence: ${p}`);
        assert.equal(p.includes(".alpha4-evidence"), false, `Leaked .alpha4-evidence: ${p}`);
        assert.equal(p.includes(".formforge/"), false, `Leaked .formforge: ${p}`);
        assert.equal(p.endsWith(".test.mjs"), false, `Leaked test file: ${p}`);
      }
    } finally {
      fs.rmSync(tmpOut, { recursive: true, force: true });
    }
  });

  it("passes full clean-room tarball smoke test including assets audit, verify (exit 3), unknown-cmd (exit 2), and SHA-256 immutability", async () => {
    const result = await runInstallSmoke();
    assert.equal(result.ok, true, `runInstallSmoke failed: ${JSON.stringify(result.errors)}`);
    assert.equal(result.milestone, "v6.0.0-rc.1");
    assert.equal(result.version, "6.0.0-rc.1");
    assert.equal(result.immutable, true);
    assert.deepEqual(result.errors, []);

    const checkNames = new Set(result.checks.filter((c) => c.ok).map((c) => c.name));
    for (const expected of [
      "zero_forbidden_artifacts",
      "required_files_present",
      "cli_help",
      "cli_version",
      "cli_doctor",
      "cli_route",
      "cli_extract",
      "cli_direction_validate",
      "cli_tokens_generate",
      "cli_tokens_verify",
      "cli_discover_search",
      "cli_assets_audit",
      "cli_verify_static_only",
      "cli_verify_contact_sheet",
      "cli_handoff_init",
      "cli_handoff_status",
      "cli_handoff_checkpoint",
      "cli_handoff_resume",
      "cli_handoff_budget",
      "cli_handoff_stop",
      "cli_handoff_apply_patch",
      "cli_unknown_cmd",
      "installed_skill_immutability",
    ]) {
      assert.equal(checkNames.has(expected), true, `Expected passing smoke check: ${expected}`);
    }
  });
});
