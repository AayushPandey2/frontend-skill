export function formatCopilotCapability(gateResult) {
  return {
    provider: "copilot",
    hookSupport: "manual",
    note: "GitHub Copilot enforces gate via explicit CLI/CI invocation; no automatic Stop hook configured.",
    decision: gateResult.decision,
  };
}
