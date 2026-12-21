/**
 * Canonical viewport classes and configurable presets for Formforge v6.0.0-beta.1 benchmarking.
 * Zero third-party dependencies.
 */
import { badArgs } from "../../skills/formforge/scripts/lib/core/errors.mjs";

export const VIEWPORT_CLASSES = Object.freeze({
  "small-mobile": Object.freeze({ label: "small-mobile", width: 320, height: 568 }),
  "large-mobile": Object.freeze({ label: "large-mobile", width: 414, height: 896 }),
  tablet: Object.freeze({ label: "tablet", width: 768, height: 1024 }),
  laptop: Object.freeze({ label: "laptop", width: 1280, height: 800 }),
  desktop: Object.freeze({ label: "desktop", width: 1440, height: 900 }),
  "wide-desktop": Object.freeze({ label: "wide-desktop", width: 1920, height: 1080 }),
});

export const VIEWPORT_PRESETS = Object.freeze({
  full: Object.freeze([
    VIEWPORT_CLASSES["small-mobile"],
    VIEWPORT_CLASSES["large-mobile"],
    VIEWPORT_CLASSES.tablet,
    VIEWPORT_CLASSES.laptop,
    VIEWPORT_CLASSES.desktop,
    VIEWPORT_CLASSES["wide-desktop"],
  ]),
  standard: Object.freeze([
    VIEWPORT_CLASSES["small-mobile"],
    VIEWPORT_CLASSES.tablet,
    VIEWPORT_CLASSES.desktop,
  ]),
  quick: Object.freeze([
    VIEWPORT_CLASSES["small-mobile"],
    VIEWPORT_CLASSES.desktop,
  ]),
});

/**
 * Resolve a preset name ("full" | "standard" | "quick") or custom WxH comma list.
 * @param {string} [presetOrList]
 * @returns {{ presetName: string, viewports: Array<{ label: string, width: number, height: number }> }}
 */
export function resolveViewports(presetOrList = "full") {
  const raw = String(presetOrList || "full").trim();
  if (Object.prototype.hasOwnProperty.call(VIEWPORT_PRESETS, raw)) {
    return {
      presetName: raw,
      viewports: VIEWPORT_PRESETS[raw].map((v) => ({ ...v })),
    };
  }

  const parsed = [];
  for (const part of raw.split(",").map((s) => s.trim()).filter(Boolean)) {
    if (Object.prototype.hasOwnProperty.call(VIEWPORT_CLASSES, part)) {
      parsed.push({ ...VIEWPORT_CLASSES[part] });
      continue;
    }
    const m = part.match(/^(\d+)x(\d+)$/i);
    if (!m) {
      throw badArgs(
        `Invalid viewport preset or WxH specification: "${part}". Use full, standard, quick, or WxH values.`,
        { viewport: part },
      );
    }
    const width = Number(m[1]);
    const height = Number(m[2]);
    if (width < 200 || height < 200 || width > 4096 || height > 4096) {
      throw badArgs(`Viewport dimensions out of supported bounds (200..4096): ${part}`, { viewport: part });
    }
    parsed.push({ label: `${width}x${height}`, width, height });
  }

  if (parsed.length === 0) {
    throw badArgs("At least one viewport is required");
  }
  return { presetName: "custom", viewports: parsed };
}
