export function formatClaudeHook(gateResult) {
  if (gateResult.decision === "ACCEPTED" || gateResult.decision === "NOT_ACTIVE") {
    return null;
  }
  return {
    decision: "block",
    reason: `Formforge gate ${gateResult.decision}: ${(gateResult.reasons || []).join("; ") || "verification incomplete"}`,
  };
}
