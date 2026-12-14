import { sanitizeSvg } from "./svg.mjs";

/**
 * Generates data-driven SVG artwork strictly from supplied data series.
 * Explicitly labels synthetic fixtures when data is illustrative.
 */
export function generateDataArtwork({ series = [], title = "Data distribution", syntheticFixture = false } = {}) {
  const clean = series.filter((x) => Number.isFinite(Number(x.value)));
  const max = Math.max(1, ...clean.map((x) => Number(x.value)));
  const width = 420;
  const height = Math.max(100, 32 + clean.length * 30);

  const rows = clean
    .map((item, i) => {
      const val = Number(item.value);
      const barW = Math.round((val / max) * 230);
      const y = 20 + i * 28;
      return `<text x="8" y="${y + 14}" font-size="12" fill="currentColor">${String(item.label).replace(/[<>&]/g, "")}</text><rect x="120" y="${y}" width="${barW}" height="18" rx="4" fill="var(--ff-accent,#1747d6)"/><text x="${126 + barW}" y="${y + 14}" font-size="12" fill="currentColor">${val}</text>`;
    })
    .join("");

  const svg = sanitizeSvg(
    `<svg role="img" aria-label="${title}" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg"><title>${title}</title>${rows}</svg>`,
  );
  return {
    title,
    syntheticFixture,
    dataPointCount: clean.length,
    bytes: Buffer.byteLength(svg),
    svg,
  };
}
