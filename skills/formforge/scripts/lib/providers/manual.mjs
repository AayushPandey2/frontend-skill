export function formatManualGateResponse(gateResult) {
  return {
    provider: "generic",
    decision: gateResult.decision,
    exitCode: gateResult.decision === "ACCEPTED" ? 0 : gateResult.decision === "BLOCKED" ? 3 : 1,
    reasons: gateResult.reasons || [],
  };
}
