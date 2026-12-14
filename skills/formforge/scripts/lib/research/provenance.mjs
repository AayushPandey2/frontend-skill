import fs from "node:fs";
import { sha256 } from "../core/hash.mjs";

export function verifyProvenanceRecord(record, filePath = null) {
  const issues = [];
  if (!record?.license || !record?.notice) issues.push("Missing license or notice");
  if (!record?.sourceUrl) issues.push("Missing sourceUrl");
  if (filePath) {
    if (!fs.existsSync(filePath)) {
      issues.push(`Missing file: ${filePath}`);
    } else if (record.adaptedSha256) {
      const actual = sha256(fs.readFileSync(filePath));
      if (actual !== record.adaptedSha256) {
        issues.push(`SHA-256 mismatch: expected ${record.adaptedSha256}, got ${actual}`);
      }
    }
  }
  return { valid: issues.length === 0, issues };
}
