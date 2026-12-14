import fs from "node:fs";
import path from "node:path";
import { makeFinding } from "../evidence/report.mjs";
import { getCatalogItemById } from "../../catalog/load.mjs";

export function inspectStaticProvenance(ctx) {
  const issues = [];
  const noticePath = path.join(ctx.serveDir, "NOTICE.txt");
  const notices = fs.existsSync(noticePath) ? fs.readFileSync(noticePath, "utf8") : "";
  const records = ctx.usage?.records || [];

  if (records.length === 0) {
    issues.push("No provenance usage records present");
  }
  for (const rec of records) {
    if (rec.excluded) continue;
    let item;
    try {
      item = getCatalogItemById(rec.assetId);
    } catch {
      issues.push(`Unknown catalog asset ID in usage record: ${rec.assetId}`);
      continue;
    }
    if (item.contentHashes?.adaptedSha256 !== rec.adaptedHash) {
      issues.push(`Adapted SHA-256 mismatch for ${rec.assetId}`);
    }
    if (item.provenance?.notice && !notices.includes(item.provenance.notice)) {
      issues.push(`Missing license notice in NOTICE.txt for ${rec.assetId}`);
    }
  }

  return makeFinding({
    ruleId: "REF-003",
    inspectorId: "static/provenance",
    status: issues.length === 0 ? "PASS" : "FAIL",
    route: ctx.route,
    viewport: ctx.viewport,
    observed: { issues, recordCount: records.length },
    expected: "All selected assets carry matching SHA-256 hashes and preserved license notices",
    evidencePointer: ctx.evidenceFile,
    evidenceHash: ctx.evidenceHash,
    reproducibleConditions: ctx.conditions,
    correctionHint: "Restore canonical asset hashes and NOTICE.txt attributions",
  });
}
