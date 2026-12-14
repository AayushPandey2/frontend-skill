import fs from "node:fs";
import path from "node:path";
import { badArgs } from "../core/errors.mjs";
import { sha256 } from "../core/hash.mjs";
import { ensureDir, readJson, writeJsonAtomic } from "../core/io.mjs";
import { runDir } from "../core/paths.mjs";
import { computeGateSeal, computeRunDigests } from "../lifecycle/evidence.mjs";
import { selectReviewDimensions } from "./rubric.mjs";

function collectRunScreenshots(rDir) {
  const evDir = path.join(rDir, "evidence");
  if (!fs.existsSync(evDir)) return [];
  const shots = [];
  for (const rel of fs.readdirSync(evDir, { recursive: true })) {
    const relStr = String(rel);
    if (!relStr.endsWith(".png")) continue;
    const full = path.join(evDir, relStr);
    if (!fs.statSync(full).isFile()) continue;
    shots.push({
      path: path.relative(rDir, full).split(path.sep).join("/"),
      sha256: sha256(fs.readFileSync(full)),
    });
  }
  return shots.sort((a, b) => a.path.localeCompare(b.path));
}

export function createReviewRequest({ projectRoot, runId, mode = "full" } = {}) {
  if (!projectRoot) throw badArgs("review request requires --project PATH");
  const absProject = path.resolve(projectRoot);
  const rDir = runDir(absProject, runId);

  const briefPath = path.join(rDir, "plan/brief.json");
  if (!fs.existsSync(briefPath)) {
    throw badArgs(`Missing plan/brief.json for run '${runId}'`);
  }
  const brief = readJson(briefPath);
  const manifest = fs.existsSync(path.join(rDir, "build/manifest.json"))
    ? readJson(path.join(rDir, "build/manifest.json"))
    : null;
  const findings = fs.existsSync(path.join(rDir, "reports/findings.json"))
    ? readJson(path.join(rDir, "reports/findings.json"))
    : null;

  const screenshots = collectRunScreenshots(rDir);
  if (screenshots.length === 0) {
    throw badArgs(`No rendered PNG screenshots found in ${path.join(rDir, "evidence")}; run formforge audit first`);
  }

  const serveDir = manifest?.serveDir || "dist";
  const digests = computeRunDigests(absProject, runId, serveDir);
  const seal = computeGateSeal(runId, digests);
  const blindedCandidateId = `cand-${sha256({ runId, brief: digests.brief, seal }).slice(0, 12)}`;

  const packet = {
    schemaVersion: "5.0.0",
    status: "READY_FOR_AGENT",
    runId,
    mode,
    blindedCandidateId,
    seal,
    brief: {
      rawBrief: brief.rawBrief,
      domain: brief.domain,
      experienceArchetype: brief.experienceArchetype,
      primaryUserTask: brief.primaryUserTask,
      constraints: brief.constraints,
      motionProfile: brief.motionProfile,
    },
    screenshots,
    deterministicSummary: findings
      ? {
          totalFindings: findings.findings.length,
          fails: findings.findings.filter((f) => f.status === "FAIL").length,
          passes: findings.findings.filter((f) => f.status === "PASS").length,
        }
      : null,
    rubricDimensions: selectReviewDimensions(mode),
    instructions: [
      "Inspect all listed screenshots directly and cite evidence paths for every deduction.",
      "Do not fabricate approval when visual defects exist; uncertainty and ties are permitted.",
      "Preserve exact seal value and independenceLevel honestly.",
    ],
    createdAt: new Date().toISOString(),
  };

  ensureDir(path.join(rDir, "reports"));
  const outPath = path.join(rDir, "reports/review-request.json");
  writeJsonAtomic(outPath, packet);
  return { ok: true, outPath, packet };
}
