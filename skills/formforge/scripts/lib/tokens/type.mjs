export function buildTypeTokens(selectedTypeItem, dna) {
  const spec = selectedTypeItem?.spec || {};
  const expressive = dna?.traits?.typographicExpressiveness >= 0.7;
  return {
    displayFamily: { $type: "fontFamily", $value: spec.heading_family || "system-ui, -apple-system, sans-serif" },
    bodyFamily: { $type: "fontFamily", $value: spec.body_family || "system-ui, -apple-system, sans-serif" },
    monoFamily: { $type: "fontFamily", $value: spec.mono_family || "ui-monospace, SFMono-Regular, monospace" },
    h1Size: { $type: "dimension", $value: spec.scale?.h1 || (expressive ? "clamp(2.5rem, 6vw, 4.75rem)" : "clamp(2rem, 4.2vw, 3.5rem)") },
    h2Size: { $type: "dimension", $value: spec.scale?.h2 || "clamp(1.35rem, 2.5vw, 2.1rem)" },
    bodySize: { $type: "dimension", $value: spec.scale?.body || "1rem" },
    displayLeading: { $type: "number", $value: Number(spec.h1_line_height || 1.05) },
    bodyLeading: { $type: "number", $value: Number(spec.body_line_height || 1.6) },
    tracking: { $type: "dimension", $value: spec.h1_tracking || "-0.025em" },
    fontLicense: spec.font_license || "System / OS fallback stack",
  };
}
