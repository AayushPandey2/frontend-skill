import { generateKeyPairSync, sign, verify } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { badArgs } from "../core/errors.mjs";
import { canonicalJson } from "../core/hash.mjs";
import { ensureDir, readJson, writeJsonAtomic } from "../core/io.mjs";
import { resolveInside, runDir } from "../core/paths.mjs";
import { assertSchema, validateSchema } from "../core/schema.mjs";
import { scoreDimensions } from "./rubric.mjs";

export function generateReviewerKeyPair() {
  return generateKeyPairSync("ed25519", {
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  });
}

export function reviewSigningPayload(report) {
  const copy = { ...report };
  delete copy.signature;
  return Buffer.from(canonicalJson(copy), "utf8");
}

export function signReviewReport(report, privateKeyPem) {
  const sig = sign(null, reviewSigningPayload(report), privateKeyPem).toString("base64");
  return { ...report, signature: sig };
}

export function verifyReviewSignature(report, publicKeyPem) {
  if (!report.signature || typeof report.signature !== "string") return false;
  try {
    return verify(null, reviewSigningPayload(report), publicKeyPem, Buffer.from(report.signature, "base64"));
  } catch {
    return false;
  }
}

export function validateReviewReport(report, { runRoot, expectedSeal = null, publicKeyPem = null, mode = "full" } = {}) {
  const errors = [];
  const schemaRes = validateSchema("review", report);
  if (!schemaRes.valid) {
    return { valid: false, errors: schemaRes.errors };
  }

  if (report.independenceLevel === "SELF_REVIEW") {
    errors.push("SELF_REVIEW cannot satisfy independent review requirements");
  }
  if (expectedSeal && report.seal !== expectedSeal) {
    errors.push(`Review seal mismatch (expected '${expectedSeal}', got '${report.seal || "none"}')`);
  }

  // Verify every cited screenshot exists cleanly inside runRoot and is non-empty
  for (const rel of report.screenshotsInspected || []) {
    try {
      const full = resolveInside(runRoot, rel, { mustExist: true });
      if (fs.statSync(full).size === 0) {
        errors.push(`Empty screenshot evidence: ${rel}`);
      }
    } catch {
      errors.push(`Missing or escaping screenshot path: ${rel}`);
    }
  }

  const dimScore = scoreDimensions(report.dimensions, mode);
  if (!dimScore.valid) {
    errors.push(...dimScore.errors);
  } else if (Math.abs(Number(report.totalScore) - dimScore.normalized100) > 0.5 && Math.abs(Number(report.totalScore) - dimScore.earned) > 0.5) {
    errors.push(`totalScore (${report.totalScore}) does not match sum of dimensions (${dimScore.earned})`);
  }

  if (publicKeyPem) {
    if (!verifyReviewSignature(report, publicKeyPem)) {
      errors.push("Ed25519 signature verification failed");
    }
  }

  return { valid: errors.length === 0, errors };
}

export function ingestReviewReport({ projectRoot, runId, reportPath, publicKeyPath = null, mode = "full" } = {}) {
  if (!projectRoot || !reportPath) {
    throw badArgs("review ingest requires --project PATH and --report PATH");
  }
  const absProject = path.resolve(projectRoot);
  const rDir = runDir(absProject, runId);
  const rawReport = readJson(path.resolve(reportPath));
  const reqPath = path.join(rDir, "reports/review-request.json");
  const expectedSeal = fs.existsSync(reqPath) ? readJson(reqPath).seal : null;
  const publicKeyPem = publicKeyPath ? fs.readFileSync(path.resolve(publicKeyPath), "utf8") : null;

  const check = validateReviewReport(rawReport, { runRoot: rDir, expectedSeal, publicKeyPem, mode });
  if (!check.valid) {
    return { ok: false, errors: check.errors, ingested: false };
  }

  const normalized = assertSchema("review", rawReport, "reports/review.json");
  ensureDir(path.join(rDir, "reports"));
  const outPath = path.join(rDir, "reports/review.json");
  writeJsonAtomic(outPath, normalized);
  return {
    ok: true,
    ingested: true,
    outPath,
    independenceLevel: normalized.independenceLevel,
    totalScore: normalized.totalScore,
    approved: normalized.approved,
  };
}
