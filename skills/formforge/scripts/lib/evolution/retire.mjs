export function retireCatalogCandidate(record, replacementId, reason) {
  if (!replacementId || !reason) {
    throw Error("Retirement requires both replacementId and reason");
  }
  return {
    ...record,
    validationStatus: "retired",
    retiredReason: reason,
    replacementId,
    retiredAt: new Date().toISOString(),
  };
}
