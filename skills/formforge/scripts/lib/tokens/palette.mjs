import { contrastRatio } from "../../../assets/kit/primitives/shared.mjs";

export function buildPaletteTokens(selectedPaletteItem, brand = null) {
  const raw = selectedPaletteItem?.spec?.tokens || {};
  const bg = brand?.preservedColors?.[0] || raw.bg || "#f7f6f2";
  const surface = raw.surface || "#ffffff";
  const text = raw.text || "#16181d";
  const muted = raw.muted || "#555d68";
  const accent = brand?.preservedColors?.[1] || raw.accent || "#1747d6";
  const accentOn = raw.accent_on || "#ffffff";
  const border = raw.border || "#d5dbe3";
  const focus = raw.focus || accent;
  const danger = raw.danger || "#b91c1c";
  const dangerOn = raw.danger_on || "#ffffff";

  const textOnBg = Number(contrastRatio(text, bg).toFixed(2));
  const textOnSurface = Number(contrastRatio(text, surface).toFixed(2));
  const accentOnContrast = Number(contrastRatio(accentOn, accent).toFixed(2));
  const dangerOnContrast = Number(contrastRatio(dangerOn, danger).toFixed(2));

  return {
    primitive: {
      bg: { $type: "color", $value: bg },
      surface: { $type: "color", $value: surface },
      raised: { $type: "color", $value: raw.raised || surface },
      text: { $type: "color", $value: text },
      muted: { $type: "color", $value: muted },
      accent: { $type: "color", $value: accent },
      accentOn: { $type: "color", $value: accentOn },
      border: { $type: "color", $value: border },
      focus: { $type: "color", $value: focus },
      danger: { $type: "color", $value: danger },
      dangerOn: { $type: "color", $value: dangerOn },
    },
    contrastChecks: {
      textOnBg,
      textOnSurface,
      accentOnContrast,
      dangerOnContrast,
      aaPass: textOnBg >= 4.5 && textOnSurface >= 4.5 && dangerOnContrast >= 4.5,
    },
  };
}
