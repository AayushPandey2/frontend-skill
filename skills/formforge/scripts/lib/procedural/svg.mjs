import { createPrng } from "./random.mjs";

export function sanitizeSvg(svgMarkup) {
  return String(svgMarkup || "")
    .replace(/<script\b[\s\S]*?<\/script>/gi, "")
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/javascript\s*:/gi, "");
}

export function generateContourSvg({ seed = "contour-1", width = 480, height = 260, lines = 6, title = null } = {}) {
  const rand = createPrng(seed);
  const paths = [];
  for (let i = 0; i < lines; i++) {
    const yBase = Math.round(((i + 1) / (lines + 1)) * height);
    const amp = Math.round(14 + rand() * 26);
    const c1x = Math.round(width * (0.25 + rand() * 0.15));
    const c2x = Math.round(width * (0.65 + rand() * 0.15));
    paths.push(
      `<path d="M0 ${yBase} C ${c1x} ${yBase - amp}, ${c2x} ${yBase + amp}, ${width} ${yBase}" fill="none" stroke="currentColor" stroke-opacity="${(0.2 + i * 0.1).toFixed(2)}" stroke-width="1.5"/>`,
    );
  }
  const aria = title ? `role="img" aria-label="${title}"` : `aria-hidden="true"`;
  const titleTag = title ? `<title>${title}</title>` : "";
  const svg = sanitizeSvg(
    `<svg ${aria} viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">${titleTag}${paths.join("")}</svg>`,
  );
  return {
    seed,
    bytes: Buffer.byteLength(svg),
    contrastSafe: true,
    fallback: "CSS linear-gradient fallback",
    svg,
  };
}
