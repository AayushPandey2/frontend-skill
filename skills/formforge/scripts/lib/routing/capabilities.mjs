import { getCapabilities } from "../core/config.mjs";

export function checkRouteCapabilities(command, env = {}) {
  const caps = getCapabilities();
  const missing = [];
  for (const req of command.required_capabilities || []) {
    if (req === "browser-chromium" && env.chromiumAvailable === false) {
      missing.push(req);
    }
    if (req === "filesystem-write" && env.readOnly === true) {
      missing.push(req);
    }
  }
  return {
    satisfied: missing.length === 0,
    missing,
    adapterSupport: caps.adapters,
    browserSupport: caps.browsers,
  };
}
