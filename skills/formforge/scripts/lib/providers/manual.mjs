export function formatManualGateResponse(gateResult) {
  const accepted = gateResult.decision === "ACCEPTED" || gateResult.decision === "ACCEPTED_WITH_LIMITATIONS";
  return {
    provider: "generic",
    decision: gateResult.decision,
    exitCode: accepted ? 0 : gateResult.decision === "BLOCKED" ? 3 : 1,
    reasons: gateResult.reasons || [],
  };
}
