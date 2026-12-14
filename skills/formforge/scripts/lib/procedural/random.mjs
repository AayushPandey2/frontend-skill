import { sha256 } from "../core/hash.mjs";

export function hashSeed(seed) {
  if (typeof seed === "number" && Number.isFinite(seed)) return seed >>> 0;
  const hex = sha256(String(seed ?? "formforge")).slice(0, 8);
  return parseInt(hex, 16) >>> 0;
}

/**
 * Deterministic mulberry32 PRNG.
 */
export function createPrng(seed) {
  let a = hashSeed(seed);
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
