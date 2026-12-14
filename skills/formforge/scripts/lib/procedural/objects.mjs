import { createPrng } from "./random.mjs";
import { sanitizeSvg } from "./svg.mjs";

export function generateMotifObject({ seed = "obj-1", kind = "orbital", size = 240, title = "System motif" } = {}) {
  const rand = createPrng(seed);
  const cx = size / 2;
  const cy = size / 2;
  const shapes = [];

  if (kind === "waveform") {
    for (let i = 0; i < 16; i++) {
      const x = 16 + i * ((size - 32) / 16);
      const h = Math.round(18 + rand() * (size * 0.55));
      shapes.push(`<rect x="${x.toFixed(1)}" y="${(cy - h / 2).toFixed(1)}" width="8" height="${h}" rx="4" fill="currentColor" fill-opacity="0.78"/>`);
    }
  } else {
    for (let i = 0; i < 4; i++) {
      const rx = Math.round(size * (0.16 + i * 0.08));
      const ry = Math.round(rx * (0.4 + rand() * 0.35));
      const rot = Math.round(rand() * 140 - 70);
      shapes.push(`<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" transform="rotate(${rot} ${cx} ${cy})" fill="none" stroke="currentColor" stroke-width="1.6" stroke-opacity="${(0.35 + i * 0.15).toFixed(2)}"/>`);
    }
  }

  const svg = sanitizeSvg(
    `<svg role="img" aria-label="${title}" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg"><title>${title}</title>${shapes.join("")}</svg>`,
  );
  return { seed, kind, bytes: Buffer.byteLength(svg), svg };
}
