import { getCapabilities } from "../core/config.mjs";

export function detectProvider(env = process.env) {
  if (env.FORMFORGE_PROVIDER) return String(env.FORMFORGE_PROVIDER).toLowerCase();
  if (env.CLAUDE_PROJECT_DIR || env.CLAUDE_SKILL_DIR || env.CLAUDE_PLUGIN_ROOT) return "claude";
  if (env.CODEX_HOME || env.CODEX_SANDBOX) return "codex";
  if (env.GEMINI_CLI || env.GEMINI_HOME) return "gemini";
  if (env.GITHUB_COPILOT || env.COPILOT_CLI) return "copilot";
  return "generic";
}

export function getProviderSpec(providerId) {
  const caps = getCapabilities().providers;
  return caps[providerId] || caps.generic;
}
