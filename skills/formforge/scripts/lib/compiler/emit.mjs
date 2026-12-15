import fs from "node:fs";
import path from "node:path";
import { resolveInside, projectWorkspaceDir, runDir } from "../core/paths.mjs";
import { readJson, writeAtomic, writeJsonAtomic } from "../core/io.mjs";
import { sha256, digestDirectory } from "../core/hash.mjs";
import { assertSchema } from "../core/schema.mjs";
import { validateDesignIr } from "./validate.mjs";
import { resolveIrDependencies } from "./dependencies.mjs";
import { getAdapter } from "./adapters.mjs";

export function compileRun({ projectRoot, runId, dryRun = false, requireNativeBuild = false }) {
  const absProject = path.resolve(projectRoot);
  const rDir = runDir(absProject, runId);
  const ir = readJson(path.join(rDir, "plan/design-ir.json"));
  const tokens = readJson(path.join(rDir, "plan/tokens.json"));
  const brief = readJson(path.join(rDir, "plan/brief.json"));
  const content = readJson(path.join(rDir, "plan/content.json"));
  const selection = readJson(path.join(rDir, "selection/scores.json"));
  const backgroundPlan = readJson(path.join(rDir, "plan/background-plan.json"));

  const selectedIds = selection.chosenCombination.items.map((x) => x.id);
  const depsClosure = resolveIrDependencies(ir, selection.chosenCombination.items);
  validateDesignIr(ir, { items: depsClosure });

  const adapter = getAdapter(ir.adapter);
  const writePlan = adapter.planWrites(
    { ir, tokens, brief, content, depsClosure, backgroundPlan },
    absProject,
  );

  // Guard every planned write inside projectRoot and outside .formforge/
  for (const w of writePlan.files) {
    const absTarget = resolveInside(absProject, w.path);
    const relFromWs = path.relative(projectWorkspaceDir(absProject), absTarget);
    if (relFromWs && !relFromWs.startsWith("..") && !path.isAbsolute(relFromWs)) {
      throw Error(`Compiler target illegally targets .formforge workspace: ${w.path}`);
    }
  }

  if (dryRun) {
    return {
      ok: true,
      dryRun: true,
      adapter: ir.adapter,
      plannedWrites: writePlan.files.map((f) => f.path),
    };
  }

  const emitted = adapter.emit(
    { ir, tokens, brief, content, depsClosure, backgroundPlan },
    writePlan,
    absProject,
  );

  const buildResult = typeof adapter.build === "function"
    ? adapter.build(absProject, { requireNativeBuild })
    : { built: true, mode: "sidecar-bundle", verificationMode: "sidecar-bundle", nativeBuildExecuted: false, compilerBinary: null };

  const isVanillaStatic = ir.adapter === "vanilla" || buildResult.mode === "static-vanilla";
  const verificationMode = isVanillaStatic
    ? "native-build"
    : buildResult.verificationMode === "native-build" && buildResult.nativeBuildExecuted
      ? "native-build"
      : "sidecar-bundle";
  const nativeBuildExecuted = Boolean(!isVanillaStatic && verificationMode === "native-build" && buildResult.nativeBuildExecuted);

  const distDir = path.join(absProject, emitted.serveDir || "dist");
  const buildDigest = fs.existsSync(distDir) ? digestDirectory(distDir) : sha256(emitted.writtenFiles);

  const manifest = {
    schemaVersion: "5.0.0",
    runId,
    adapter: ir.adapter,
    serveDir: emitted.serveDir || "dist",
    verificationMode,
    nativeBuildExecuted,
    buildMode: buildResult.mode || (isVanillaStatic ? "static-vanilla" : "sidecar-bundle"),
    compilerBinary: buildResult.compilerBinary || null,
    buildDigest,
    writtenFiles: emitted.writtenFiles,
    nodeMappings: emitted.nodeMappings,
  };
  writeJsonAtomic(path.join(rDir, "build/manifest.json"), manifest);

  const usageRecords = depsClosure
    .filter((item) => item.category === "components" || item.category === "backgrounds")
    .map((item) => {
      const mapping = emitted.nodeMappings.find((m) => m.assetId === item.id) || null;
      return {
        instanceId: mapping?.nodeId || item.id,
        assetId: item.id,
        acquisitionType: "adapted",
        destinationFile: mapping?.file || emitted.entryHtml,
        expectedSelector: item.signatureSelectors?.[0] || `[data-reference="${item.id}"]`,
        observedSelector: null,
        sourceHash: item.contentHashes?.sourceSha256 || sha256(item.id),
        adaptedHash: item.contentHashes?.adaptedSha256 || sha256(item.id),
        substantiveMechanism: item.summary,
        behaviorTests: item.category === "backgrounds" ? ["computed-background"] : ["click-or-toggle"],
        excluded: false,
        exclusionReason: null,
        verified: false,
      };
    });

  const usageDoc = assertSchema(
    "usage",
    {
      schemaVersion: "5.0.0",
      runId,
      buildDigest,
      eligibleCount: usageRecords.length,
      verifiedCount: 0,
      coverage: usageRecords.length ? 0 : null,
      records: usageRecords,
    },
    "build/usage.json",
  );
  writeJsonAtomic(path.join(rDir, "build/usage.json"), usageDoc);

  writeJsonAtomic(path.join(rDir, "build/route-map.json"), {
    schemaVersion: "5.0.0",
    routes: ir.routes,
    entryHtml: emitted.entryHtml,
  });

  writeJsonAtomic(path.join(projectWorkspaceDir(absProject), "state.json"), {
    schemaVersion: "5.0.0",
    activeRunId: runId,
    state: "IMPLEMENTING",
    updatedAt: new Date().toISOString(),
  });

  return {
    ok: true,
    dryRun: false,
    runId,
    adapter: ir.adapter,
    serveDir: manifest.serveDir,
    verificationMode: manifest.verificationMode,
    nativeBuildExecuted: manifest.nativeBuildExecuted,
    buildMode: manifest.buildMode,
    buildDigest,
    writtenCount: emitted.writtenFiles.length,
  };
}
