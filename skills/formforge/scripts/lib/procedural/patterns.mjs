import { createPrng } from "./random.mjs";
import { sanitizeSvg } from "./svg.mjs";

export function generateGeometricPattern({ seed = "pat-1", cell = 24, variant = "dots", width = 240, height = 240 } = {}) {
  const rand = createPrng(seed);
  const r = Number((1.2 + rand() * 1.4).toFixed(2));
  const mark =
    variant === "cross"
      ? `<path d="M${cell / 2 - 3} ${cell / 2} H${cell / 2 + 3} M${cell / 2} ${cell / 2 - 3} V${cell / 2 + 3}" stroke="currentColor" stroke-opacity="0.24" stroke-width="1.2"/>`
      : `<circle cx="${cell / 2}" cy="${cell / 2}" r="${r}" fill="currentColor" fill-opacity="0.22"/>`;

  const patId = `ff-pat-${Math.round(rand() * 1e6)}`;
  const svg = sanitizeSvg(
    `<svg aria-hidden="true" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg"><defs><pattern id="${patId}" width="${cell}" height="${cell}" patternUnits="userSpaceOnUse">${mark}</pattern></defs><rect width="100%" height="100%" fill="url(#${patId})"/></svg>`,
  );
  return { seed, variant, bytes: Buffer.byteLength(svg), svg };
}
