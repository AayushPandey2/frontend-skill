export function buildSpacingTokens(selectedLayoutItem, dna) {
  const dense = dna?.traits?.density >= 0.7;
  return {
    unit: { $type: "dimension", $value: "0.5rem" },
    space: { $type: "dimension", $value: dense ? "clamp(0.85rem, 2vw, 1.75rem)" : "clamp(1rem, 3vw, 2.75rem)" },
    maxWidth: { $type: "dimension", $value: selectedLayoutItem?.spec?.max_width || "76rem" },
    gutter: { $type: "dimension", $value: selectedLayoutItem?.spec?.gutter || "1.5rem" },
  };
}
