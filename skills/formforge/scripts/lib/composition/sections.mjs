export function buildSectionNodes(chapters, selectedItems, grammar) {
  const primaryComponent = selectedItems.find((x) => x.category === "components");
  const secondaryComponent = selectedItems.filter((x) => x.category === "components")[1] || null;
  const motifItem = selectedItems.find((x) => x.category === "motifs") || null;

  return chapters.map((ch, idx) => ({
    id: ch.id,
    role: ch.role,
    purpose: ch.purpose,
    contentSlice: ch.contentSlice,
    desktopLayout: idx === 0 ? grammar.heroColumns : "repeat(auto-fit, minmax(260px, 1fr))",
    primaryAssetId: idx === 0 ? (primaryComponent?.id || null) : (idx === 1 && secondaryComponent ? secondaryComponent.id : null),
    motifAssetId: idx === 0 ? (motifItem?.id || null) : null,
    ctaAllowed: ch.ctaAllowed,
  }));
}
