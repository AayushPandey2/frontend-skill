export function formatGeminiCapability(gateResult) {
  return {
    provider: "gemini",
    hookSupport: "manual",
    note: "Gemini CLI enforces gate via explicit CLI/CI invocation; no automatic Stop hook configured.",
    decision: gateResult.decision,
  };
}
