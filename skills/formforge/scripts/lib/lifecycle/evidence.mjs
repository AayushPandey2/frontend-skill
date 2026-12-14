import fs from "node:fs";
import path from "node:path";
import { getPolicyBundleDigest } from "../core/config.mjs";
import { digestDirectory, sha256 } from "../core/hash.mjs";
import { CATALOG_ROOT, runDir } from "../core/paths.mjs";

function hashOptionalFile(filePath) {
  if (!fs.existsSync(filePath)) return null;
  return sha256(fs.readFileSync(filePath));
}

export function computeRunDigests(projectRoot, runId, serveDirRel = "dist") {
  const absProject = path.resolve(projectRoot);
  const rDir = runDir(absProject, runId);
  const serveAbs = path.resolve(absProject, serveDirRel);
  const catIndex = path.join(CATALOG_ROOT, "index.json");

  return {
    brief: hashOptionalFile(path.join(rDir, "plan/brief.json")),
    ir: hashOptionalFile(path.join(rDir, "plan/design-ir.json")),
    catalog: hashOptionalFile(catIndex),
    policy: getPolicyBundleDigest(),
    source: fs.existsSync(absProject)
      ? digestDirectory(absProject, {
          ignore: (rel) =>
            rel === ".formforge" ||
            rel.startsWith(".formforge/") ||
            rel === "node_modules" ||
            rel.startsWith("node_modules/"),
        })
      : null,
    build: fs.existsSync(serveAbs) ? digestDirectory(serveAbs) : null,
    reports: hashOptionalFile(path.join(rDir, "reports/findings.json")),
    review: hashOptionalFile(path.join(rDir, "reports/review.json")),
  };
}

export function computeGateSeal(runId, digests) {
  return sha256({
    schemaVersion: "5.0.0",
    runId,
    digests,
  });
}

export function verifyGateFreshness(projectRoot, runId, gateDoc) {
  if (!gateDoc || !gateDoc.digests || !gateDoc.seal) {
    return { fresh: false, staleFields: ["missing_gate_seal"], liveDigests: null };
  }
  const serveRel = gateDoc.acceptedScope?.serveDir || "dist";
  const liveDigests = computeRunDigests(projectRoot, runId, serveRel);
  const keys = ["brief", "ir", "catalog", "policy", "source", "build", "reports", "review"];
  const staleFields = keys.filter((k) => (gateDoc.digests[k] ?? null) !== (liveDigests[k] ?? null));
  const expectedSeal = computeGateSeal(runId, liveDigests);
  if (gateDoc.seal !== expectedSeal) {
    if (!staleFields.includes("seal")) staleFields.push("seal");
  }
  return {
    fresh: staleFields.length === 0,
    staleFields,
    liveDigests,
  };
}
