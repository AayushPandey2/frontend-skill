import { getThresholds } from "../../scripts/lib/core/config.mjs";

/**
 * Emit a scoped CSS token custom-property stylesheet from resolved token layers.
 * Reads numeric radius minimums strictly from assets/policy/thresholds.json.
 */
export function renderTokenCss(tokens = {}, opts = {}) {
  const thresholds = getThresholds();
  const minRadius = thresholds.minimumApplicableRadiusPx;
  const controlRadius = Math.max(minRadius, Number(tokens.radiusControlPx ?? 8));
  const cardRadius = Math.max(minRadius, Number(tokens.radiusCardPx ?? 12));

  const vars = {
    bg: tokens.bg || "#f7f6f2",
    surface: tokens.surface || "#ffffff",
    raised: tokens.raised || "#ffffff",
    text: tokens.text || "#16181d",
    muted: tokens.muted || "#555d68",
    accent: tokens.accent || "#1747d6",
    "accent-on": tokens.accentOn || "#ffffff",
    border: tokens.border || "#d5dbe3",
    focus: tokens.focus || tokens.accent || "#1747d6",
    danger: tokens.danger || "#b91c1c",
    "danger-on": tokens.dangerOn || "#ffffff",
    error: "var(--ff-danger)",
    disp: tokens.displayFamily || "system-ui, -apple-system, sans-serif",
    body: tokens.bodyFamily || "system-ui, -apple-system, sans-serif",
    mono: tokens.monoFamily || "ui-monospace, SFMono-Regular, monospace",
    "body-size": tokens.bodySize || "1rem",
    h1: tokens.h1Size || "clamp(2.25rem, 5vw, 4.25rem)",
    h2: tokens.h2Size || "clamp(1.5rem, 3vw, 2.5rem)",
    leading: tokens.bodyLeading || "1.6",
    "display-leading": tokens.displayLeading || "1.08",
    tracking: tokens.tracking || "-0.025em",
    space: tokens.space || "clamp(1rem, 3vw, 2.75rem)",
    max: tokens.maxWidth || "76rem",
    radius: `${controlRadius}px`,
    card: `${cardRadius}px`,
    duration: tokens.duration || "220ms",
    ease: tokens.ease || "cubic-bezier(0.22, 1, 0.36, 1)",
  };

  const scope = opts.scope || ":root";
  const body = Object.entries(vars)
    .map(([k, v]) => `  --ff-${k}: ${v};`)
    .join("\n");

  return `${scope} {\n${body}\n}\n`;
}
