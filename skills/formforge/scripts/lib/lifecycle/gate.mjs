import fs from "node:fs";
import path from "node:path";
import { EXIT_CODES, badArgs } from "../core/errors.mjs";
import { ensureDir, writeJsonAtomic } from "../core/io.mjs";
import { runDir } from "../core/paths.mjs";
import { assertSchema } from "../core/schema.mjs";
import { evaluatePolicy } from "../policy/evaluate.mjs";
import { getRuntimeCapabilities } from "../providers/capabilities.mjs";
import { computeGateSeal, computeRunDigests, verifyGateFreshness } from "./evidence.mjs";
import { withWorkspaceLock } from "./locks.mjs";
import { writeProjectState } from "./state.mjs";

const SUBJECTIVE_REVIEW_RULES = new Set(["ART-001", "ART-002", "ORI-001"]);

function readOptional(filePath) {
  if (!fs.existsSync(filePath)) return null;
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    return null;
  }
}

export async function evaluateGate({
  projectRoot,
  runId,
  scope = "full",
  allowLimitations = false,
  exceptions = [],
  workflow = undefined,
  isSkillImprovement = undefined,
  isBenchmark = undefined,
} = {}) {
  if (!projectRoot) throw badArgs("gate requires --project PATH");
  const absProject = path.resolve(projectRoot);
  const rDir = runDir(absProject, runId);

  return withWorkspaceLock(absProject, async () => {
    const runMeta = readOptional(path.join(rDir, "run.json"));
    const brief = readOptional(path.join(rDir, "plan/brief.json"));
    const inventory = readOptional(path.join(rDir, "plan/inventory.json"));
    const backgroundPlan = readOptional(path.join(rDir, "plan/background-plan.json"));
    const selection = readOptional(path.join(rDir, "selection/scores.json"));
    const manifest = readOptional(path.join(rDir, "build/manifest.json"));
    const findingsDoc = readOptional(path.join(rDir, "reports/findings.json"));
    const review = readOptional(path.join(rDir, "reports/review.json"));
    const prevGate = readOptional(path.join(rDir, "gate.json"));

    const serveDir = manifest?.serveDir || "dist";
    const digests = computeRunDigests(absProject, runId, serveDir);
    const findings = findingsDoc?.findings ? [...findingsDoc.findings] : [];

    // Check whether compiled build drifted since build/manifest.json or reports/findings.json was generated
    const staleReasons = [];
    if (manifest?.buildDigest && digests.build && manifest.buildDigest !== digests.build) {
      staleReasons.push("Compiled build artifacts changed after manifest generation; re-run audit");
    }
    const adapterName = manifest?.adapter || brief?.stack || "vanilla";
    const isVanillaStatic = adapterName === "vanilla" || manifest?.buildMode === "static-vanilla";
    const verificationMode = isVanillaStatic
      ? "native-build"
      : (manifest?.verificationMode || "sidecar-bundle");
    const nativeBuildExecuted = Boolean(
      !isVanillaStatic &&
      verificationMode === "native-build" &&
      manifest?.nativeBuildExecuted === true,
    );
    if (manifest?.nativeBuildExecuted === true && !nativeBuildExecuted) {
      staleReasons.push("Manifest honesty violation: nativeBuildExecuted cannot be true when static-vanilla or sidecar-bundle was used");
    }
    if (findings.length > 0 && staleReasons.length > 0) {
      for (const f of findings) {
        if (f.inspectorId === "evidence/verify" && f.ruleId === "AUD-001") {
          f.status = "FAIL";
          f.correctionHint = staleReasons[0];
        }
      }
    }

    const findStatus = (id) => findings.filter((f) => f.inspectorId === id);
    const hasActive = (id) => findStatus(id).some((f) => f.status !== "NOT_APPLICABLE");
    const controlFinding = findStatus("behavior/components")[0];
    const geoFinding = findStatus("visual/geometry")[0];
    const imageCount = Math.max(
      0,
      ...findStatus("visual/media").map((f) => Number(f.observed?.totalImages ?? (f.status !== "NOT_APPLICABLE" ? 1 : 0))),
    );
    const iconCount = Math.max(
      0,
      ...findStatus("visual/icons").map((f) => Number(f.observed?.svgCount ?? (f.status !== "NOT_APPLICABLE" ? 1 : 0))),
    );
    const diagramCount = Math.max(
      0,
      ...findStatus("behavior/diagrams").map((f) => Number(f.observed?.diagramCount ?? (f.status !== "NOT_APPLICABLE" ? 1 : 0))),
    );
    const resolvedWorkflow = workflow || brief?.workflow || runMeta?.workflow || "build";
    const resolvedIsSkillImprovement = Boolean(
      isSkillImprovement ?? runMeta?.isSkillImprovement ?? resolvedWorkflow === "improve",
    );
    const resolvedIsBenchmark = Boolean(
      isBenchmark ?? runMeta?.isBenchmark ?? runMeta?.mode === "benchmark",
    );

    const policyContext = {
      workflow: resolvedWorkflow,
      motionProfile: brief?.motionProfile || "product",
      hasRenderedDom: findStatus("visual/layout").length > 0,
      hasSelectionPlan: Boolean(selection),
      hasInventory: Boolean(inventory),
      controlCount: controlFinding?.observed?.controlCount ?? (hasActive("behavior/components") ? 1 : 0),
      surfaceCount: geoFinding?.observed?.applicableSurfaceCount ?? (hasActive("visual/geometry") ? 1 : 0),
      motionInstanceCount: hasActive("behavior/motion") ? 1 : 0,
      sceneCount: hasActive("behavior/scenes") ? 1 : 0,
      hasBackgroundPlan: Boolean(backgroundPlan),
      canvasCount: hasActive("behavior/effects") ? 1 : 0,
      imageCount,
      iconCount,
      diagramCount,
      hasRequiredTasks: Boolean((brief?.routes || []).length),
      hasAuditRun: Boolean(findingsDoc),
      isSkillImprovement: resolvedIsSkillImprovement,
      isBenchmark: resolvedIsBenchmark,
    };

    const policyEval = evaluatePolicy(policyContext, findings, exceptions);

    // Also catch any direct inspector FAIL (e.g., secondary inspectors sharing MED-001/RESP-001/AUD-001)
    const directFailures = findings.filter((f) => f.status === "FAIL");
    const blockedRules = policyEval.results.filter((r) => r.status === "BLOCKED");
    const failedRules = policyEval.results.filter((r) => r.status === "FAIL");

    const reasons = [...staleReasons];
    for (const r of failedRules) reasons.push(`Rule ${r.ruleId} failed: ${r.reason}`);
    for (const f of directFailures) {
      if (!failedRules.some((r) => r.ruleId === f.ruleId)) {
        reasons.push(`Inspector ${f.inspectorId} (${f.ruleId}) failed: ${f.correctionHint || f.expected}`);
      }
    }
    for (const r of blockedRules) reasons.push(`Rule ${r.ruleId} blocked: ${r.reason}`);

    let decision = policyEval.decision;
    let state = decision === "ACCEPTED" ? "ACCEPTED" : decision;

    if (directFailures.length > 0 || failedRules.length > 0 || staleReasons.length > 0) {
      decision = "REJECTED";
      state = "REJECTED";
    } else if (blockedRules.length > 0) {
      const onlySubjective = blockedRules.every((r) => SUBJECTIVE_REVIEW_RULES.has(r.ruleId));
      if (allowLimitations && onlySubjective) {
        decision = "ACCEPTED_WITH_LIMITATIONS";
        state = "ACCEPTED_WITH_LIMITATIONS";
        reasons.push("Deterministic verification passed; accepted with limitations because independent external visual review is absent.");
      } else {
        decision = "BLOCKED";
        state = "BLOCKED";
      }
    } else if (review?.independenceLevel === "CONTEXT_ISOLATED_SAME_MODEL") {
      decision = "ACCEPTED_WITH_LIMITATIONS";
      state = "ACCEPTED_WITH_LIMITATIONS";
      reasons.push("Independent review used same-model context isolation rather than an external human/model reviewer.");
    } else if (!review || review.independenceLevel !== "INDEPENDENT_EXTERNAL") {
      decision = "BLOCKED";
      state = "BLOCKED";
      reasons.push("External independent review missing or non-independent.");
    }

    const seal = computeGateSeal(runId, digests);
    const receipt = assertSchema(
      "gate",
      {
        schemaVersion: "5.0.0",
        runId,
        state,
        digests,
        ruleCounts: {
          pass: policyEval.counts.PASS,
          fail: policyEval.counts.FAIL + (failedRules.length === 0 && directFailures.length > 0 ? 1 : 0),
          blocked: policyEval.counts.BLOCKED,
          notApplicable: policyEval.counts.NOT_APPLICABLE,
        },
        decision,
        reasons: reasons.length ? [...new Set(reasons)] : ["All applicable deterministic and independent review gates passed."],
        acceptedScope: {
          scope,
          serveDir,
          adapter: adapterName,
          verificationMode,
          nativeBuildExecuted,
          allowLimitations,
          independenceLevel: review?.independenceLevel || null,
        },
        verificationMode,
        nativeBuildExecuted,
        toolCapabilities: getRuntimeCapabilities(),
        seal,
        round: Number(prevGate?.round || 0),
        updatedAt: new Date().toISOString(),
      },
      "gate.json",
    );

    ensureDir(path.join(rDir, "reports"));
    writeJsonAtomic(path.join(rDir, "gate.json"), receipt);
    writeJsonAtomic(path.join(rDir, "reports/decision.json"), {
      schemaVersion: "5.0.0",
      runId,
      decision: receipt.decision,
      ruleCounts: receipt.ruleCounts,
      reasons: receipt.reasons,
      seal: receipt.seal,
      policyResults: policyEval.results.map((r) => ({
        ruleId: r.ruleId,
        status: r.status,
        reason: r.reason,
      })),
    });
    writeProjectState(absProject, { activeRunId: runId, state });

    const exitCode =
      decision === "ACCEPTED" || decision === "ACCEPTED_WITH_LIMITATIONS"
        ? EXIT_CODES.OK
        : decision === "REJECTED"
          ? EXIT_CODES.RULE_FAILURE
          : EXIT_CODES.BLOCKED;

    return {
      ok: exitCode === EXIT_CODES.OK,
      exitCode,
      ...receipt,
    };
  });
}

export function verifyStoredGate(projectRoot, runId) {
  const absProject = path.resolve(projectRoot);
  const rDir = runDir(absProject, runId);
  const gatePath = path.join(rDir, "gate.json");
  if (!fs.existsSync(gatePath)) {
    return {
      valid: false,
      decision: "BLOCKED",
      staleFields: ["missing_gate_receipt"],
      reasons: [`Active run ${runId} has no gate.json receipt yet`],
    };
  }
  const stored = JSON.parse(fs.readFileSync(gatePath, "utf8"));
  const freshness = verifyGateFreshness(absProject, runId, stored);
  if (!freshness.fresh) {
    return {
      valid: false,
      decision: "BLOCKED",
      staleFields: freshness.staleFields,
      reasons: [`Stale gate seal: modified artifacts since acceptance (${freshness.staleFields.join(", ")})`],
      storedDecision: stored.decision,
    };
  }
  return {
    valid: stored.decision === "ACCEPTED" || stored.decision === "ACCEPTED_WITH_LIMITATIONS",
    decision: stored.decision,
    staleFields: [],
    reasons: stored.reasons,
    seal: stored.seal,
  };
}
