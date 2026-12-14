const PERMISSIVE = new Set(["MIT", "ISC", "Apache-2.0", "BSD-3-Clause", "CC0-1.0", "OFL-1.1", "CC-BY-4.0", "CC-BY-SA-4.0"]);

export function validateSourceRecord(record) {
  const errors = [];
  for (const field of ["id", "url", "accessDate", "license", "transferredMechanism"]) {
    if (!record?.[field]) errors.push(`Missing required source field '${field}'`);
  }
  const licenseKnown = PERMISSIVE.has(record?.license);
  const status = !licenseKnown || record?.redistributionDetermination === "reference-only-no-redistribution"
    ? "quarantined"
    : "accepted";

  return {
    valid: errors.length === 0,
    licensePermissive: licenseKnown,
    validationStatus: status,
    errors,
  };
}
