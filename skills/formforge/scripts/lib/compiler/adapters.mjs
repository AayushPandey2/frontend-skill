import { getCapabilities } from "../core/config.mjs";
import { blockedError } from "../core/errors.mjs";
import * as vanillaAdapter from "../../../assets/kit/adapters/vanilla/adapter.mjs";
import * as reactAdapter from "../../../assets/kit/adapters/react/adapter.mjs";
import * as nextAdapter from "../../../assets/kit/adapters/next/adapter.mjs";
import * as vueAdapter from "../../../assets/kit/adapters/vue/adapter.mjs";
import * as svelteAdapter from "../../../assets/kit/adapters/svelte/adapter.mjs";
import * as astroAdapter from "../../../assets/kit/adapters/astro/adapter.mjs";

const ADAPTERS = {
  vanilla: vanillaAdapter,
  react: reactAdapter,
  next: nextAdapter,
  vue: vueAdapter,
  svelte: svelteAdapter,
  astro: astroAdapter,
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
  if (nextAdapter.detect(projectRoot).detected) return "next";
  if (vueAdapter.detect(projectRoot).detected) return "vue";
  if (svelteAdapter.detect(projectRoot).detected) return "svelte";
  if (astroAdapter.detect(projectRoot).detected) return "astro";
  if (reactAdapter.detect(projectRoot).detected) return "react";
  return "vanilla";
}
