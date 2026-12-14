import { getCapabilities } from "../core/config.mjs";
import { blockedError } from "../core/errors.mjs";
import * as vanillaAdapter from "../../../assets/kit/adapters/vanilla/adapter.mjs";
import * as reactAdapter from "../../../assets/kit/adapters/react/adapter.mjs";

const ADAPTERS = {
  vanilla: vanillaAdapter,
  react: reactAdapter,
};

export function getAdapter(name = "vanilla") {
  const caps = getCapabilities().adapters;
  const spec = caps[name];
  if (!spec || spec.status !== "supported" || !ADAPTERS[name]) {
    throw blockedError(`Adapter '${name}' is unavailable in this Formforge V5 distribution.`, {
      adapter: name,
      available: Object.entries(caps).filter(([, v]) => v.status === "supported").map(([k]) => k),
    });
  }
  return ADAPTERS[name];
}

export function detectProjectAdapter(projectRoot) {
  if (reactAdapter.detect(projectRoot).detected) return "react";
  return "vanilla";
}
