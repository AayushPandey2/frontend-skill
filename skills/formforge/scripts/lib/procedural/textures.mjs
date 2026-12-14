import { createPrng } from "./random.mjs";
import { sanitizeSvg } from "./svg.mjs";

export function generateGrainTexture({ seed = "grain-1", baseFrequency = 0.72, opacity = 0.06 } = {}) {
  const rand = createPrng(seed);
  const filterId = `ff-grain-${Math.round(rand() * 1e6)}`;
  const freq = Number((baseFrequency + (rand() - 0.5) * 0.1).toFixed(2));
  const svg = sanitizeSvg(
    `<svg aria-hidden="true" viewBox="0 0 200 200" width="200" height="200" xmlns="http://www.w3.org/2000/svg"><filter id="${filterId}"><feTurbulence type="fractalNoise" baseFrequency="${freq}" numOctaves="2" seed="${Math.round(rand() * 999)}"/></filter><rect width="100%" height="100%" filter="url(#${filterId})" opacity="${opacity}"/></svg>`,
  );
  return { seed, baseFrequency: freq, opacity, bytes: Buffer.byteLength(svg), svg };
}
