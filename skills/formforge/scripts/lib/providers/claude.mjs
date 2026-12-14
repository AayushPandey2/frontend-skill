export function formatClaudeHook(gateResult) {
  if (gateResult.decision === "ACCEPTED" || gateResult.decision === "ACCEPTED_WITH_LIMITATIONS" || gateResult.decision === "NOT_ACTIVE") {
    return null;
  }
  return {
    decision: "block",
    reason: `Formforge gate ${gateResult.decision}: ${(gateResult.reasons || []).join("; ") || "verification incomplete"}`,
  };
}
