import fs from "node:fs";
import path from "node:path";
import { sha256 } from "../../core/hash.mjs";
import { makeFinding } from "./report.mjs";

export function inspectEvidenceVerify(ctx) {
  const shots = ctx.screenshots || [];
  const invalidHashes = [];
  for (const s of shots) {
    if (!s.path || !fs.existsSync(s.path)) {
      invalidHashes.push({ path: s.path, reason: "missing" });
      continue;
    }
    const actual = sha256(fs.readFileSync(s.path));
    if (s.sha256 && s.sha256 !== actual) {
      invalidHashes.push({ path: s.path, reason: "sha256-mismatch" });
    }
  }
  const evAbs = ctx.evidenceFile
    ? (path.isAbsolute(ctx.evidenceFile) ? ctx.evidenceFile : path.resolve(ctx.runRoot || ".", ctx.evidenceFile))
    : "";
  const evOk = Boolean(evAbs && fs.existsSync(evAbs));
  const ok = evOk && invalidHashes.length === 0 && shots.length > 0;
  return makeFinding({
    ruleId: "AUD-001",
    inspectorId: "evidence/verify",
    status: ok ? "PASS" : "FAIL",
    route: ctx.route,
    viewport: ctx.viewport,
    observed: { evOk, invalidHashes, verifiedCount: shots.length - invalidHashes.length },
    expected: "Every evidence artifact resolves to disk with matching SHA-256 digest",
    evidencePointer: ctx.evidenceFile,
    evidenceHash: ctx.evidenceHash,
    reproducibleConditions: ctx.conditions,
    correctionHint: "Re-run audit to regenerate current hashed evidence",
  });
}
