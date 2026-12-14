import { getCompatibility } from "../core/config.mjs";
import { loadStyleRecords, scoreStyleAgainstDna } from "./styles.mjs";

export function fuseStyles(dna, brief, items) {
  const compat = getCompatibility();
  const styles = loadStyleRecords(items);
  const ranked = styles
    .map((s) => ({ style: s, fit: scoreStyleAgainstDna(s, dna, brief) }))
    .sort((a, b) => b.fit - a.fit || a.style.id.localeCompare(b.style.id));

  const dominant = ranked[0]?.style || null;
  const maxInfluences = compat.styleFusionMaxInfluences || 3;
  const secondary = ranked
    .slice(1)
    .filter((r) => {
      if (!dominant) return false;
      const domGeo = dominant.geometry;
      const allowedGeos = compat.geometryCompatibility[domGeo] || [domGeo];
      return allowedGeos.includes(r.style.geometry);
    })
    .slice(0, maxInfluences - 1)
    .map((r) => r.style);

  return {
    dominantId: dominant?.id || null,
    secondaryIds: secondary.map((s) => s.id),
    ranked,
    resolutionNotes: dominant
      ? `Dominant style '${dominant.id}' governs geometry (${dominant.geometry}) and token anchors.`
      : "No catalog styles available.",
  };
}
