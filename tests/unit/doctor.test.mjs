import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  CAPABILITY_STATUS,
  HOST_CAPABILITY_KEYS,
  MINIMUM_NODE_VERSION,
  compareSemver,
  runDoctor,
  runDoctorCommand,
} from "../../skills/formforge/scripts/lib/doctor/env-check.mjs";
import { validateEnvelope } from "../../skills/formforge/scripts/lib/core/schema.mjs";
import { SKILL_ROOT } from "../../skills/formforge/scripts/lib/core/paths.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "../..");

function makeTempDir(prefix = "formforge-doctor-test-") {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function makeExecutableFile(filePath, content = "#!/bin/sh\nexit 0\n") {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, content, { mode: 0o755 });
  fs.chmodSync(filePath, 0o755);
  return filePath;
}

test("providers.json preserves consolidated host metadata and separates documented vs runtime capabilities", () => {
  const legacyPath = path.join(REPO_ROOT, "adapters", "providers.json");
  const legacyProviders = fs.existsSync(legacyPath)
    ? JSON.parse(fs.readFileSync(legacyPath, "utf8"))
    : null;
  const policyProviders = JSON.parse(
    fs.readFileSync(
      path.join(SKILL_ROOT, "assets", "policy", "providers.json"),
      "utf8",
    ),
  );

  assert.equal(policyProviders.capabilityPolicy.defaultStatus, "UNKNOWN");
  assert.equal(policyProviders.capabilityPolicy.defaultSource, "not-declared");
  assert.equal(policyProviders.capabilityPolicy.defaultVerified, false);
  assert.equal(policyProviders.capabilityPolicy.allowFabricatedCapabilities, false);
  assert.deepEqual(
    policyProviders.capabilityPolicy.hostCapabilityKeys,
    [...HOST_CAPABILITY_KEYS],
  );

  assert.ok(policyProviders.envDeclarations.FORMFORGE_HOST_CAPABILITIES);
  assert.ok(policyProviders.envDeclarations.CHROME_PATH);
  assert.ok(policyProviders.browserProviders.chromium);
  assert.ok(policyProviders.assetProviders.browserAutomation);
  assert.ok(policyProviders.assetProviders.imageLibraries);
  assert.ok(policyProviders.assetProviders.cliEncoders);

  for (const providerId of ["codex", "claude", "gemini", "copilot", "generic"]) {
    const current = policyProviders.hosts[providerId];
    assert.ok(current, `Missing provider ${providerId}`);
    assert.equal(Object.prototype.hasOwnProperty.call(current.documentedConventions, "event"), true, `Missing documentedConventions.event on ${providerId}`);
    assert.equal(Object.prototype.hasOwnProperty.call(current.documentedConventions, "capability"), true, `Missing documentedConventions.capability on ${providerId}`);
    if (legacyProviders?.[providerId]) {
      const legacy = legacyProviders[providerId];
      assert.equal(current.documentedConventions.event, legacy.event);
      assert.equal(current.documentedConventions.capability, legacy.capability);
      if (legacy.source) {
        assert.equal(current.documentedConventions.source, legacy.source);
      }
    }
    assert.equal(current.runtimeObservation.autoDetectSupported, false);
    assert.equal(current.runtimeObservation.defaultCapabilityStatus, "UNKNOWN");
  }
});

test("compareSemver accurately evaluates >=18.18.0 boundaries", () => {
  assert.equal(compareSemver("v18.20.4", "18.18.0"), 1);
  assert.equal(compareSemver("v18.18.0", "18.18.0"), 0);
  assert.equal(compareSemver("v18.17.9", "18.18.0"), -1);
  assert.equal(compareSemver("v20.0.0", "18.18.0"), 1);
  assert.equal(compareSemver("invalid", "18.18.0"), null);
});

test("runDoctor reports runtime inspection, bundle integrity, native APIs, and alpha.2 command availability", async () => {
  const tmpProject = makeTempDir();
  try {
    fs.writeFileSync(path.join(tmpProject, "pnpm-lock.yaml"), "lockfileVersion: '9.0'\n");

    const report = await runDoctor({
      projectDir: tmpProject,
      checkLoopback: false,
      env: { PATH: "" },
      platform: "linux",
    });

    assert.equal(report.mandatoryOk, true);
    assert.equal(report.runtime.nodeVersion, process.version);
    assert.equal(report.runtime.minimumRequired, MINIMUM_NODE_VERSION);
    assert.equal(report.runtime.compatible, true);
    assert.equal(report.runtime.platform, "linux");
    assert.equal(report.runtime.arch, process.arch);
    assert.equal(report.runtime.cwd, process.cwd());
    assert.equal(report.runtime.skillRoot, SKILL_ROOT);
    assert.equal(report.runtime.projectDir, fs.realpathSync(tmpProject));
    assert.equal(
      report.runtime.runtimeStatePath,
      path.join(fs.realpathSync(tmpProject), ".formforge"),
    );

    assert.equal(report.runtime.nativeApis["node:crypto"], true);
    assert.equal(report.runtime.nativeApis["node:fs"], true);
    assert.equal(report.runtime.nativeApis["node:test"], true);
    assert.equal(typeof report.runtime.nativeApis.fetch, "boolean");

    assert.equal(report.runtime.skillBundle.intact, true);
    assert.equal(report.runtime.skillBundle.checked, 8);
    assert.deepEqual(report.runtime.skillBundle.missing, []);

    assert.equal(report.packageManager.detected, "pnpm");
    assert.deepEqual(report.packageManager.lockfiles, ["pnpm-lock.yaml"]);

    for (const implemented of [
      "doctor",
      "route",
      "extract",
      "direction",
      "tokens",
      "discover",
      "assets",
      "verify",
      "handoff",
    ]) {
      assert.equal(report.commands[implemented], "IMPLEMENTED");
    }
    assert.equal(report.commandOperations?.verify?.exportPatch, "IMPLEMENTED");
    assert.equal(report.commandOperations?.handoff?.applyPatch, "IMPLEMENTED");
    assert.equal(report.commandOperations?.handoff?.init, "IMPLEMENTED");
    assert.equal(report.commandOperations?.handoff?.evaluate, "IMPLEMENTED");
    assert.equal(report.commandOperations?.handoff?.resume, "IMPLEMENTED");
  } finally {
    fs.rmSync(tmpProject, { recursive: true, force: true });
  }
});

test("missing optional dependencies and browser still return exitCode 0 with valid Envelope v1.1.0", async () => {
  const tmpProject = makeTempDir();
  try {
    fs.writeFileSync(
      path.join(tmpProject, "package.json"),
      JSON.stringify({
        name: "empty-project",
        version: "1.0.0",
        devDependencies: {
          "playwright-core": "^1.40.0",
          "axe-core": "^4.8.0",
        },
      }),
    );

    const { envelope, exitCode } = await runDoctorCommand(
      ["--project", tmpProject],
      {
        env: { PATH: "", HOME: tmpProject },
        platform: "unsupported-os",
      },
    );

    assert.equal(exitCode, 0);
    assert.equal(envelope.ok, true);
    assert.equal(envelope.command, "doctor");
    assert.equal(envelope.offloaded, false);
    assert.equal(envelope.artifactPath, null);
    assert.equal(validateEnvelope(envelope).valid, true);

    const data = envelope.data;
    assert.equal(data.browser.status, CAPABILITY_STATUS.UNSUPPORTED);
    assert.equal(data.browser.launchVerified, false);

    // Declared in package.json, but NOT resolvable in node_modules
    assert.deepEqual(data.optionalDependencies.packages["playwright-core"], {
      declared: true,
      resolvable: false,
      status: CAPABILITY_STATUS.NOT_FOUND,
    });
    assert.deepEqual(data.optionalDependencies.packages["axe-core"], {
      declared: true,
      resolvable: false,
      status: CAPABILITY_STATUS.NOT_FOUND,
    });
    assert.deepEqual(data.optionalDependencies.packages.jimp, {
      declared: false,
      resolvable: false,
      status: CAPABILITY_STATUS.NOT_FOUND,
    });
    assert.equal(data.optionalDependencies.packages.sharp.declared, false);
    assert.equal(
      data.optionalDependencies.packages.sharp.status,
      data.optionalDependencies.packages.sharp.resolvable
        ? CAPABILITY_STATUS.AVAILABLE
        : CAPABILITY_STATUS.NOT_FOUND,
    );
    assert.equal(data.optionalDependencies.binaries.cwebp.status, CAPABILITY_STATUS.NOT_FOUND);
    assert.equal(data.optionalDependencies.binaries.avifenc.status, CAPABILITY_STATUS.NOT_FOUND);
  } finally {
    fs.rmSync(tmpProject, { recursive: true, force: true });
  }
});

test("optional dependency resolution uses createRequire().resolve without importing/executing packages and finds PATH binaries", async () => {
  const tmpProject = makeTempDir();
  const tmpBinDir = makeTempDir("formforge-bin-");
  try {
    // Create a stub jimp package that throws if imported/executed
    const jimpDir = path.join(tmpProject, "node_modules", "jimp");
    fs.mkdirSync(jimpDir, { recursive: true });
    fs.writeFileSync(
      path.join(jimpDir, "package.json"),
      JSON.stringify({ name: "jimp", version: "0.0.1", main: "index.js" }),
    );
    fs.writeFileSync(
      path.join(jimpDir, "index.js"),
      'throw new Error("MUST_NOT_EXECUTE_OPTIONAL_PACKAGE");\n',
    );
    fs.writeFileSync(
      path.join(tmpProject, "package.json"),
      JSON.stringify({ name: "test-proj", dependencies: { jimp: "0.0.1" } }),
    );

    const fakeCwebp = makeExecutableFile(path.join(tmpBinDir, "cwebp"));

    const report = await runDoctor({
      projectDir: tmpProject,
      env: { PATH: tmpBinDir, HOME: tmpProject },
      platform: "linux",
    });

    assert.deepEqual(report.optionalDependencies.packages.jimp, {
      declared: true,
      resolvable: true,
      status: CAPABILITY_STATUS.AVAILABLE,
    });
    assert.equal(report.optionalDependencies.binaries.cwebp.status, CAPABILITY_STATUS.AVAILABLE);
    assert.equal(report.optionalDependencies.binaries.cwebp.path, fakeCwebp);
    assert.equal(report.optionalDependencies.binaries.avifenc.status, CAPABILITY_STATUS.NOT_FOUND);
  } finally {
    fs.rmSync(tmpProject, { recursive: true, force: true });
    fs.rmSync(tmpBinDir, { recursive: true, force: true });
  }
});

test("explicit CHROME_PATH reports FOUND_BUT_UNVERIFIED with launchVerified: false", async () => {
  const tmpProject = makeTempDir();
  const tmpBinDir = makeTempDir("formforge-chrome-");
  try {
    const fakeChrome = makeExecutableFile(path.join(tmpBinDir, "fake-chromium"));

    const report = await runDoctor({
      projectDir: tmpProject,
      env: { CHROME_PATH: fakeChrome, PATH: "" },
      platform: "linux",
    });

    assert.equal(report.browser.status, CAPABILITY_STATUS.FOUND_BUT_UNVERIFIED);
    assert.equal(report.browser.executablePath, fakeChrome);
    assert.equal(report.browser.source, "CHROME_PATH");
    assert.equal(report.browser.launchVerified, false);
  } finally {
    fs.rmSync(tmpProject, { recursive: true, force: true });
    fs.rmSync(tmpBinDir, { recursive: true, force: true });
  }
});

test("Playwright cache browser detection is bounded and reports FOUND_BUT_UNVERIFIED", async () => {
  const tmpProject = makeTempDir();
  const tmpCache = makeTempDir("formforge-pw-cache-");
  try {
    const fakePwChrome = makeExecutableFile(
      path.join(tmpCache, "chromium-1140", "chrome-linux", "chrome"),
    );

    const report = await runDoctor({
      projectDir: tmpProject,
      env: { PLAYWRIGHT_BROWSERS_PATH: tmpCache, PATH: "" },
      platform: "unsupported-os-for-std-paths",
    });

    assert.equal(report.browser.status, CAPABILITY_STATUS.FOUND_BUT_UNVERIFIED);
    assert.equal(report.browser.executablePath, fakePwChrome);
    assert.equal(report.browser.source, "playwright-cache");
    assert.equal(report.browser.launchVerified, false);
  } finally {
    fs.rmSync(tmpProject, { recursive: true, force: true });
    fs.rmSync(tmpCache, { recursive: true, force: true });
  }
});

test("host capabilities default to UNKNOWN and respect explicit FORMFORGE_HOST_CAPABILITIES declaration", async () => {
  const tmpProject = makeTempDir();
  try {
    // 1. Default: all 10 UNKNOWN
    const defaultReport = await runDoctor({
      projectDir: tmpProject,
      env: { PATH: "" },
    });

    assert.equal(Object.keys(defaultReport.hostCapabilities).length, 10);
    for (const key of HOST_CAPABILITY_KEYS) {
      assert.deepEqual(defaultReport.hostCapabilities[key], {
        status: "UNKNOWN",
        source: "not-declared",
        verified: false,
      });
    }

    // 2. Explicit partial declaration
    const declaredReport = await runDoctor({
      projectDir: tmpProject,
      env: {
        PATH: "",
        FORMFORGE_HOST_PROVIDER: "claude",
        FORMFORGE_HOST_CAPABILITIES: JSON.stringify({
          terminalExecution: true,
          fileEditing: "AVAILABLE",
          nativeSubagents: { status: "AVAILABLE", source: "host-manifest", verified: true },
          hooks: false,
        }),
      },
    });

    assert.equal(declaredReport.hostProvider.declared, "claude");
    assert.equal(declaredReport.hostProvider.recognized, true);
    assert.deepEqual(declaredReport.hostCapabilities.terminalExecution, {
      status: "AVAILABLE",
      source: "env:FORMFORGE_HOST_CAPABILITIES",
      verified: false,
    });
    assert.deepEqual(declaredReport.hostCapabilities.fileEditing, {
      status: "AVAILABLE",
      source: "env:FORMFORGE_HOST_CAPABILITIES",
      verified: false,
    });
    assert.deepEqual(declaredReport.hostCapabilities.nativeSubagents, {
      status: "AVAILABLE",
      source: "host-manifest",
      verified: true,
    });
    assert.deepEqual(declaredReport.hostCapabilities.hooks, {
      status: "UNSUPPORTED",
      source: "env:FORMFORGE_HOST_CAPABILITIES",
      verified: false,
    });
    // Undeclared capabilities remain UNKNOWN
    assert.deepEqual(declaredReport.hostCapabilities.multimodalVision, {
      status: "UNKNOWN",
      source: "not-declared",
      verified: false,
    });

    // 3. Invalid JSON keeps defaults and records warning
    const invalidReport = await runDoctor({
      projectDir: tmpProject,
      env: {
        PATH: "",
        FORMFORGE_HOST_CAPABILITIES: "{not-valid-json",
      },
    });
    assert.ok(invalidReport.warnings.some((w) => w.includes("FORMFORGE_HOST_CAPABILITIES")));
    assert.equal(invalidReport.hostCapabilities.terminalExecution.status, "UNKNOWN");
  } finally {
    fs.rmSync(tmpProject, { recursive: true, force: true });
  }
});

test("network assessment defaults to NOT_TESTED and --check-loopback runs bounded 127.0.0.1:0 bind test", async () => {
  const tmpProject = makeTempDir();
  try {
    const defaultReport = await runDoctor({
      projectDir: tmpProject,
      checkLoopback: false,
      env: { PATH: "" },
    });
    assert.deepEqual(defaultReport.network, {
      localServerBind: "NOT_TESTED",
      localHttpConnectivity: "NOT_TESTED",
      browserNavigation: "UNKNOWN",
    });

    const { envelope, exitCode } = await runDoctorCommand(
      ["--project", tmpProject, "--check-loopback"],
      { env: { PATH: "" } },
    );
    assert.equal(exitCode, 0);
    assert.equal(validateEnvelope(envelope).valid, true);
    assert.ok(
      envelope.data.network.localServerBind === "AVAILABLE" ||
        envelope.data.network.localServerBind === "ENVIRONMENT_BLOCKED",
    );
    assert.equal(envelope.data.network.localHttpConnectivity, "NOT_TESTED");
    assert.equal(envelope.data.network.browserNavigation, "UNKNOWN");
  } finally {
    fs.rmSync(tmpProject, { recursive: true, force: true });
  }
});

test("runDoctorCommand returns exit 2 on invalid args or nonexistent --project", async () => {
  const nonexistent = path.join(os.tmpdir(), `formforge-missing-${Date.now()}`);

  const resMissing = await runDoctorCommand(["--project", nonexistent]);
  assert.equal(resMissing.exitCode, 2);
  assert.equal(resMissing.envelope.ok, false);
  assert.equal(resMissing.envelope.data.error.code, "BAD_ARGS");
  assert.equal(validateEnvelope(resMissing.envelope).valid, true);

  const resUnknownFlag = await runDoctorCommand(["--unknown-flag"]);
  assert.equal(resUnknownFlag.exitCode, 2);
  assert.equal(resUnknownFlag.envelope.ok, false);
  assert.equal(resUnknownFlag.envelope.data.error.code, "BAD_ARGS");
  assert.equal(validateEnvelope(resUnknownFlag.envelope).valid, true);

  const resPositional = await runDoctorCommand(["extra-positional"]);
  assert.equal(resPositional.exitCode, 2);
  assert.equal(resPositional.envelope.ok, false);
  assert.equal(validateEnvelope(resPositional.envelope).valid, true);

  // Passing a file instead of a directory to --project
  const tmpDir = makeTempDir();
  try {
    const filePath = path.join(tmpDir, "not-a-dir.txt");
    fs.writeFileSync(filePath, "hello");
    const resFile = await runDoctorCommand(["--project", filePath]);
    assert.equal(resFile.exitCode, 2);
    assert.equal(resFile.envelope.ok, false);
    assert.equal(validateEnvelope(resFile.envelope).valid, true);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("runDoctorCommand returns exit 3 when mandatory runtime prerequisites fail", async () => {
  const tmpProject = makeTempDir();
  const brokenSkillRoot = makeTempDir("formforge-broken-skill-");
  try {
    const resOldNode = await runDoctorCommand(["--project", tmpProject], {
      nodeVersion: "v18.17.0",
      env: { PATH: "" },
    });
    assert.equal(resOldNode.exitCode, 3);
    assert.equal(resOldNode.envelope.ok, false);
    assert.equal(resOldNode.envelope.data.runtime.compatible, false);
    assert.equal(validateEnvelope(resOldNode.envelope).valid, true);

    const resBrokenBundle = await runDoctorCommand(["--project", tmpProject], {
      skillRoot: brokenSkillRoot,
      env: { PATH: "" },
    });
    assert.equal(resBrokenBundle.exitCode, 3);
    assert.equal(resBrokenBundle.envelope.ok, false);
    assert.equal(resBrokenBundle.envelope.data.runtime.skillBundle.intact, false);
    assert.ok(resBrokenBundle.envelope.data.runtime.skillBundle.missing.length > 0);
    assert.equal(validateEnvelope(resBrokenBundle.envelope).valid, true);
  } finally {
    fs.rmSync(tmpProject, { recursive: true, force: true });
    fs.rmSync(brokenSkillRoot, { recursive: true, force: true });
  }
});

test("doctor preserves skill immutability and performs zero filesystem writes", async () => {
  const tmpProject = makeTempDir();
  try {
    const beforeProjectEntries = fs.readdirSync(tmpProject);
    const beforeSkillMtime = fs.statSync(SKILL_ROOT).mtimeMs;

    const { envelope, exitCode } = await runDoctorCommand(
      ["--project", tmpProject, "--check-loopback"],
      { env: { PATH: "" } },
    );

    assert.equal(exitCode, 0);
    assert.equal(envelope.offloaded, false);
    assert.equal(envelope.artifactPath, null);

    const afterProjectEntries = fs.readdirSync(tmpProject);
    const afterSkillMtime = fs.statSync(SKILL_ROOT).mtimeMs;

    assert.deepEqual(afterProjectEntries, beforeProjectEntries);
    assert.equal(fs.existsSync(path.join(tmpProject, ".formforge")), false);
    assert.equal(afterSkillMtime, beforeSkillMtime);
  } finally {
    fs.rmSync(tmpProject, { recursive: true, force: true });
  }
});
