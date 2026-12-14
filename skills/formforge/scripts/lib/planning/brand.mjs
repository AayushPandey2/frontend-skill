import fs from "node:fs";
import path from "node:path";

/**
 * Extract existing brand tokens, fonts, and preservation constraints from a target project.
 */
export function extractBrandIdentity(brief, projectRoot = null) {
  const pins = { ...(brief.userPins || {}) };
  const detectedColors = [];
  const detectedFonts = [];

  if (projectRoot && fs.existsSync(projectRoot)) {
    const cssCandidates = ["design-tokens.css", "src/styles.css", "styles.css", "app.css"];
    for (const rel of cssCandidates) {
      const full = path.join(projectRoot, rel);
      if (!fs.existsSync(full)) continue;
      const css = fs.readFileSync(full, "utf8");
      for (const m of css.matchAll(/#[0-9a-fA-F]{3,8}\b/g)) {
        if (!detectedColors.includes(m[0])) detectedColors.push(m[0]);
      }
      for (const m of css.matchAll(/font-family\s*:\s*([^;]+);/gi)) {
        const val = m[1].trim();
        if (!detectedFonts.includes(val)) detectedFonts.push(val);
      }
    }
  }

  return {
    schemaVersion: "5.0.0",
    runId: brief.runId,
    source: brief.assetAvailability?.brandGuide || (detectedColors.length ? "existing-project-css" : "brief-derived"),
    mandatoryBrandRules: pins.mandatoryRules || [],
    preservedColors: pins.colors || detectedColors.slice(0, 6),
    preservedFonts: pins.fonts || detectedFonts.slice(0, 3),
    clientLogos: brief.assetAvailability?.clientLogos || [],
    clientPhotos: brief.assetAvailability?.clientPhotos || [],
    tone: pins.tone || (brief.domain === "luxury" || brief.domain === "editorial" ? "authoritative-tactile" : "clear-direct"),
    preservationRequired: Boolean(pins.colors || pins.fonts || brief.assetAvailability?.brandGuide),
  };
}
