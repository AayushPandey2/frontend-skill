import { getCapabilities } from "../core/config.mjs";
import { detectProvider, getProviderSpec } from "./detect.mjs";

export function getRuntimeCapabilities(env = process.env) {
  const provider = detectProvider(env);
  const spec = getProviderSpec(provider);
  const all = getCapabilities();
  return {
    provider,
    hookSupport: spec.hookSupport,
    hookEvent: spec.event,
    subagentContextIsolation: spec.subagentContextIsolation,
    adapters: all.adapters,
    browsers: all.browsers,
  };
}
