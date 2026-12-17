/**
 * Color science primitives for Formforge v6.0.0-alpha.3.
 *
 * Implements exact IEC 61966-2-1 sRGB transfer functions and Björn Ottosson's
 * OKLab / OKLCH color space transforms (CSS Color Level 4 / Ottosson 2020),
 * with deterministic binary-search sRGB gamut mapping.
 *
 * Zero third-party runtime dependencies; Node.js >=18.18.0 ESM only.
 */
import { badArgs } from "../core/errors.mjs";

const ACHROMATIC_EPSILON = 1e-6;
const DEFAULT_GAMUT_EPSILON = 1e-6;
const GAMUT_MAX_ITERATIONS = 32;
const GAMUT_TOLERANCE = 1e-5;

/**
 * Clamp a finite number to [0, 1].
 * @param {number} value
 * @returns {number}
 */
function clamp01(value) {
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

/**
 * Normalize a finite hue angle in degrees into [0, 360).
 * @param {number} hue
 * @returns {number}
 */
function normalizeHue(hue) {
  const wrapped = ((hue % 360) + 360) % 360;
  return wrapped === 360 || Object.is(wrapped, -0) ? 0 : wrapped;
}

/**
 * Assert that a value is a finite number.
 * @param {unknown} value
 * @param {string} name
 */
function assertFiniteNumber(value, name) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw badArgs(`Expected finite number for ${name}`, { field: name, received: value });
  }
}

/**
 * Convert a single sRGB channel [0, 1] (or extended sRGB) to linear-light sRGB.
 * Exact IEC 61966-2-1 threshold 0.04045.
 *
 * @param {number} c
 * @returns {number}
 */
export function srgbToLinear(c) {
  assertFiniteNumber(c, "c");
  const sign = c < 0 ? -1 : 1;
  const abs = Math.abs(c);
  if (abs <= 0.04045) {
    return sign * (abs / 12.92);
  }
  return sign * Math.pow((abs + 0.055) / 1.055, 2.4);
}

/**
 * Convert a single linear-light sRGB channel [0, 1] (or extended sRGB) to gamma-encoded sRGB.
 * Exact IEC 61966-2-1 inverse threshold 0.0031308.
 *
 * @param {number} c
 * @returns {number}
 */
export function linearToSrgb(c) {
  assertFiniteNumber(c, "c");
  const sign = c < 0 ? -1 : 1;
  const abs = Math.abs(c);
  if (abs <= 0.0031308) {
    return sign * (12.92 * abs);
  }
  return sign * (1.055 * Math.pow(abs, 1 / 2.4) - 0.055);
}

/**
 * Convert linear sRGB (r, g, b) to OKLab (L, a, b) using exact Björn Ottosson (2020)
 * M1 (linear sRGB -> LMS), cube root, and M2 (LMS' -> OKLab) matrices.
 *
 * @param {number} r
 * @param {number} g
 * @param {number} b
 * @returns {{ L: number, a: number, b: number }}
 */
export function linearRgbToOklab(r, g, b) {
  assertFiniteNumber(r, "r");
  assertFiniteNumber(g, "g");
  assertFiniteNumber(b, "b");

  const l = 0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b;
  const m = 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b;
  const s = 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b;

  const l_ = Math.cbrt(l);
  const m_ = Math.cbrt(m);
  const s_ = Math.cbrt(s);

  const L = 0.2104542553 * l_ + 0.7936177850 * m_ - 0.0040720468 * s_;
  const a = 1.9779984951 * l_ - 2.4285922050 * m_ + 0.4505937099 * s_;
  const bOut = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.8086757660 * s_;

  return { L, a, b: bOut };
}

/**
 * Convert OKLab (L, a, b) to linear sRGB (r, g, b) using exact inverse
 * M2^-1 -> cube -> M1^-1 matrices (Ottosson 2020).
 *
 * @param {number} L
 * @param {number} a
 * @param {number} b
 * @returns {{ r: number, g: number, b: number }}
 */
export function oklabToLinearRgb(L, a, b) {
  assertFiniteNumber(L, "L");
  assertFiniteNumber(a, "a");
  assertFiniteNumber(b, "b");

  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.2914855480 * b;

  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;

  const r = +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  const g = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  const bOut = -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s;

  return { r, g, b: bOut };
}

/**
 * Convert OKLab (L, a, b) to OKLCH (L, C, H).
 * For achromatic colors (C < 1e-6), returns H: null rather than fabricating a hue.
 * Non-null hues are wrapped into [0, 360).
 *
 * @param {number} L
 * @param {number} a
 * @param {number} b
 * @returns {{ L: number, C: number, H: number | null }}
 */
export function oklabToOklch(L, a, b) {
  assertFiniteNumber(L, "L");
  assertFiniteNumber(a, "a");
  assertFiniteNumber(b, "b");

  const C = Math.hypot(a, b);
  if (C < ACHROMATIC_EPSILON) {
    return { L, C: 0, H: null };
  }
  const rawHue = (Math.atan2(b, a) * 180) / Math.PI;
  return { L, C, H: normalizeHue(rawHue) };
}

/**
 * Convert OKLCH (L, C, H) to OKLab (L, a, b).
 * Handles achromatic colors (H === null or C < 1e-6) cleanly.
 *
 * @param {number} L
 * @param {number} C
 * @param {number | null | undefined} H
 * @returns {{ L: number, a: number, b: number }}
 */
export function oklchToOklab(L, C, H) {
  assertFiniteNumber(L, "L");
  assertFiniteNumber(C, "C");
  if (C < 0) {
    throw badArgs(`OKLCH chroma C must be non-negative (received ${C})`, { field: "C", received: C });
  }
  if (H === null || H === undefined || C < ACHROMATIC_EPSILON) {
    return { L, a: 0, b: 0 };
  }
  assertFiniteNumber(H, "H");
  const rad = (normalizeHue(H) * Math.PI) / 180;
  return {
    L,
    a: C * Math.cos(rad),
    b: C * Math.sin(rad),
  };
}

/**
 * Check whether an RGB triple is within the [0, 1] sRGB gamut within `epsilon`.
 *
 * @param {{ r: number, g: number, b: number }} rgb
 * @param {number} [epsilon=1e-6]
 * @returns {boolean}
 */
export function isInSrgbGamut(rgb, epsilon = DEFAULT_GAMUT_EPSILON) {
  if (!rgb || typeof rgb !== "object") {
    throw badArgs("Expected rgb object with { r, g, b }", { received: rgb });
  }
  assertFiniteNumber(rgb.r, "rgb.r");
  assertFiniteNumber(rgb.g, "rgb.g");
  assertFiniteNumber(rgb.b, "rgb.b");
  assertFiniteNumber(epsilon, "epsilon");

  return (
    rgb.r >= -epsilon &&
    rgb.r <= 1 + epsilon &&
    rgb.g >= -epsilon &&
    rgb.g <= 1 + epsilon &&
    rgb.b >= -epsilon &&
    rgb.b <= 1 + epsilon
  );
}

/**
 * Format an sRGB color ({ r, g, b, alpha? }) as lowercase hex (#rrggbb or #rrggbbaa).
 *
 * @param {{ r: number, g: number, b: number, alpha?: number }} color
 * @param {{ includeAlpha?: boolean }} [opts]
 * @returns {string}
 */
export function formatHex(color, opts = {}) {
  if (!color || typeof color !== "object") {
    throw badArgs("Expected color object with { r, g, b }", { received: color });
  }
  assertFiniteNumber(color.r, "r");
  assertFiniteNumber(color.g, "g");
  assertFiniteNumber(color.b, "b");
  const alpha = color.alpha === undefined ? 1 : color.alpha;
  assertFiniteNumber(alpha, "alpha");

  const toByte = (v) => Math.round(clamp01(v) * 255).toString(16).padStart(2, "0");
  const base = `#${toByte(color.r)}${toByte(color.g)}${toByte(color.b)}`;
  const includeAlpha = opts?.includeAlpha === true || clamp01(alpha) < 1;
  if (includeAlpha) {
    return `${base}${toByte(alpha)}`;
  }
  return base;
}

/**
 * Format an OKLCH color as CSS Color Level 4 `oklch(L C H [/ alpha])`.
 *
 * @param {{ L: number, C: number, H: number | null, alpha?: number }} color
 * @param {{ precision?: number, huePrecision?: number }} [opts]
 * @returns {string}
 */
export function formatOklch(color, opts = {}) {
  if (!color || typeof color !== "object") {
    throw badArgs("Expected OKLCH object with { L, C, H }", { received: color });
  }
  assertFiniteNumber(color.L, "L");
  assertFiniteNumber(color.C, "C");
  const alpha = color.alpha === undefined ? 1 : color.alpha;
  assertFiniteNumber(alpha, "alpha");

  const precision = opts?.precision ?? 4;
  const huePrecision = opts?.huePrecision ?? 2;

  const trimZero = (n, p) => {
    const s = Number(n.toFixed(p));
    return Object.is(s, -0) ? "0" : String(s);
  };

  const lStr = trimZero(color.L, precision);
  const cStr = trimZero(color.C < ACHROMATIC_EPSILON ? 0 : color.C, precision);
  const hStr =
    color.H === null || color.H === undefined || color.C < ACHROMATIC_EPSILON
      ? "none"
      : trimZero(normalizeHue(color.H), huePrecision);

  const clampedAlpha = clamp01(alpha);
  if (clampedAlpha < 1) {
    return `oklch(${lStr} ${cStr} ${hStr} / ${trimZero(clampedAlpha, 4)})`;
  }
  return `oklch(${lStr} ${cStr} ${hStr})`;
}

/**
 * Deterministically map an OKLCH color into the sRGB gamut using binary-search
 * chroma reduction (maxIterations = 32, tolerance = 1e-5) while preserving L and H.
 *
 * @param {{ L: number, C: number, H: number | null, alpha?: number }} input
 * @returns {{
 *   requested: { L: number, C: number, H: number | null, alpha: number },
 *   mapped: { L: number, C: number, H: number | null, alpha: number },
 *   adjusted: boolean,
 *   reason: string,
 *   deltaC: number,
 *   hex: string,
 *   rgb: { r: number, g: number, b: number, alpha: number },
 * }}
 */
export function mapToSrgbGamut(input) {
  if (!input || typeof input !== "object") {
    throw badArgs("Expected OKLCH object { L, C, H, alpha? }", { received: input });
  }
  const { L, C, H } = input;
  const alpha = input.alpha === undefined ? 1 : input.alpha;

  assertFiniteNumber(L, "L");
  assertFiniteNumber(C, "C");
  assertFiniteNumber(alpha, "alpha");
  if (C < 0) {
    throw badArgs(`OKLCH chroma C must be non-negative (received ${C})`, { field: "C", received: C });
  }
  if (alpha < 0 || alpha > 1) {
    throw badArgs(`Alpha must be between 0 and 1 (received ${alpha})`, { field: "alpha", received: alpha });
  }
  if (H !== null && H !== undefined) {
    assertFiniteNumber(H, "H");
  }

  const normalizedH = H === null || H === undefined || C <= ACHROMATIC_EPSILON ? null : normalizeHue(H);
  const requested = { L, C, H: normalizedH, alpha };

  // Handle lightness endpoints
  if (L <= 0) {
    const rgb = { r: 0, g: 0, b: 0, alpha };
    const mapped = { L: 0, C: 0, H: null, alpha };
    const adjusted = L < 0 || C > ACHROMATIC_EPSILON;
    return {
      requested,
      mapped,
      adjusted,
      reason: adjusted ? "lightness-clamped-black" : "in-gamut-black",
      deltaC: C,
      hex: formatHex(rgb),
      rgb,
    };
  }

  if (L >= 1) {
    const rgb = { r: 1, g: 1, b: 1, alpha };
    const mapped = { L: 1, C: 0, H: null, alpha };
    const adjusted = L > 1 || C > ACHROMATIC_EPSILON;
    return {
      requested,
      mapped,
      adjusted,
      reason: adjusted ? "lightness-clamped-white" : "in-gamut-white",
      deltaC: C,
      hex: formatHex(rgb),
      rgb,
    };
  }

  // Handle achromatic colors
  if (C <= ACHROMATIC_EPSILON || normalizedH === null) {
    const lin = oklabToLinearRgb(L, 0, 0);
    const rgb = {
      r: clamp01(linearToSrgb(clamp01(lin.r))),
      g: clamp01(linearToSrgb(clamp01(lin.g))),
      b: clamp01(linearToSrgb(clamp01(lin.b))),
      alpha,
    };
    const mapped = { L, C: 0, H: null, alpha };
    return {
      requested,
      mapped,
      adjusted: false,
      reason: "in-gamut-achromatic",
      deltaC: 0,
      hex: formatHex(rgb),
      rgb,
    };
  }

  // Test requested color directly
  const lab = oklchToOklab(L, C, normalizedH);
  const rawLin = oklabToLinearRgb(lab.L, lab.a, lab.b);
  if (isInSrgbGamut(rawLin, DEFAULT_GAMUT_EPSILON)) {
    const rgb = {
      r: clamp01(linearToSrgb(clamp01(rawLin.r))),
      g: clamp01(linearToSrgb(clamp01(rawLin.g))),
      b: clamp01(linearToSrgb(clamp01(rawLin.b))),
      alpha,
    };
    const mapped = { L, C, H: normalizedH, alpha };
    return {
      requested,
      mapped,
      adjusted: false,
      reason: "in-gamut",
      deltaC: 0,
      hex: formatHex(rgb),
      rgb,
    };
  }

  // Binary search chroma reduction preserving L and H
  const rad = (normalizedH * Math.PI) / 180;
  const cosH = Math.cos(rad);
  const sinH = Math.sin(rad);

  let low = 0;
  let high = C;
  for (let i = 0; i < GAMUT_MAX_ITERATIONS && high - low > GAMUT_TOLERANCE; i += 1) {
    const mid = (low + high) / 2;
    const candidateLin = oklabToLinearRgb(L, mid * cosH, mid * sinH);
    if (isInSrgbGamut(candidateLin, 0)) {
      low = mid;
    } else {
      high = mid;
    }
  }

  const mappedC = low < ACHROMATIC_EPSILON ? 0 : low;
  const mappedH = mappedC === 0 ? null : normalizedH;
  const mappedLin = oklabToLinearRgb(L, mappedC * cosH, mappedC * sinH);
  const rgb = {
    r: clamp01(linearToSrgb(clamp01(mappedLin.r))),
    g: clamp01(linearToSrgb(clamp01(mappedLin.g))),
    b: clamp01(linearToSrgb(clamp01(mappedLin.b))),
    alpha,
  };
  const mapped = { L, C: mappedC, H: mappedH, alpha };

  return {
    requested,
    mapped,
    adjusted: true,
    reason: "chroma-reduced-to-srgb-gamut",
    deltaC: C - mappedC,
    hex: formatHex(rgb),
    rgb,
  };
}

/**
 * Parse a CSS alpha token (number in [0, 1] or percentage in [0%, 100%]).
 * @param {string} raw
 * @returns {number}
 */
function parseAlphaToken(raw) {
  const trimmed = raw.trim();
  if (/^[+-]?(?:\d+\.?\d*|\.\d+)%$/.test(trimmed)) {
    const pct = Number(trimmed.slice(0, -1));
    if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
      throw badArgs(`Invalid alpha percentage: "${raw}"`, { received: raw });
    }
    return pct / 100;
  }
  if (/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(trimmed)) {
    const num = Number(trimmed);
    if (!Number.isFinite(num) || num < 0 || num > 1) {
      throw badArgs(`Invalid alpha value: "${raw}" (expected 0..1)`, { received: raw });
    }
    return num;
  }
  throw badArgs(`Invalid alpha syntax: "${raw}"`, { received: raw });
}

/**
 * Parse a single RGB channel token (0..255 number or 0%..100% percentage).
 * @param {string} raw
 * @returns {number} Normalized [0, 1]
 */
function parseRgbChannel(raw) {
  const trimmed = raw.trim();
  if (/^[+-]?(?:\d+\.?\d*|\.\d+)%$/.test(trimmed)) {
    const pct = Number(trimmed.slice(0, -1));
    if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
      throw badArgs(`Invalid RGB percentage channel: "${raw}"`, { received: raw });
    }
    return pct / 100;
  }
  if (/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(trimmed)) {
    const num = Number(trimmed);
    if (!Number.isFinite(num) || num < 0 || num > 255) {
      throw badArgs(`Invalid RGB channel value: "${raw}" (expected 0..255)`, { received: raw });
    }
    return num / 255;
  }
  throw badArgs(`Invalid RGB channel syntax: "${raw}"`, { received: raw });
}

/**
 * Parse an OKLCH angle token into degrees (or null for `none`).
 * @param {string} raw
 * @returns {number | null}
 */
function parseAngleToken(raw) {
  const trimmed = raw.trim().toLowerCase();
  if (trimmed === "none") return null;

  const match = /^([+-]?(?:\d+\.?\d*|\.\d+))(deg|rad|grad|turn)?$/.exec(trimmed);
  if (!match) {
    throw badArgs(`Invalid OKLCH hue angle: "${raw}"`, { received: raw });
  }
  const num = Number(match[1]);
  if (!Number.isFinite(num)) {
    throw badArgs(`Invalid OKLCH hue angle: "${raw}"`, { received: raw });
  }
  const unit = match[2] || "deg";
  switch (unit) {
    case "deg":
      return normalizeHue(num);
    case "rad":
      return normalizeHue((num * 180) / Math.PI);
    case "grad":
      return normalizeHue(num * 0.9);
    case "turn":
      return normalizeHue(num * 360);
    default:
      throw badArgs(`Unsupported angle unit: "${unit}"`, { received: raw });
  }
}

/**
 * Parse hex (#rgb, #rgba, #rrggbb, #rrggbbaa), rgb(...), rgba(...), or oklch(L C H [/ a]).
 * Throws structured FormforgeError (`BAD_ARGS`) on invalid color strings.
 *
 * @param {string} input
 * @returns {{
 *   format: 'hex' | 'rgb' | 'oklch',
 *   rgb: { r: number, g: number, b: number, alpha: number },
 *   oklch: { L: number, C: number, H: number | null, alpha: number },
 *   alpha: number,
 *   hex: string,
 *   inSrgbGamut: boolean,
 * }}
 */
export function parseColor(input) {
  if (typeof input !== "string" || input.trim().length === 0) {
    throw badArgs("Color input must be a non-empty string", { received: input });
  }
  const str = input.trim();

  // 1. Hex syntax: #rgb, #rgba, #rrggbb, #rrggbbaa
  if (str.startsWith("#")) {
    const hexBody = str.slice(1);
    if (!/^[0-9a-fA-F]+$/.test(hexBody) || ![3, 4, 6, 8].includes(hexBody.length)) {
      throw badArgs(`Invalid hex color: "${input}"`, { received: input });
    }
    let rHex, gHex, bHex, aHex;
    if (hexBody.length === 3 || hexBody.length === 4) {
      rHex = hexBody[0] + hexBody[0];
      gHex = hexBody[1] + hexBody[1];
      bHex = hexBody[2] + hexBody[2];
      aHex = hexBody.length === 4 ? hexBody[3] + hexBody[3] : "ff";
    } else {
      rHex = hexBody.slice(0, 2);
      gHex = hexBody.slice(2, 4);
      bHex = hexBody.slice(4, 6);
      aHex = hexBody.length === 8 ? hexBody.slice(6, 8) : "ff";
    }
    const r = parseInt(rHex, 16) / 255;
    const g = parseInt(gHex, 16) / 255;
    const b = parseInt(bHex, 16) / 255;
    const alpha = parseInt(aHex, 16) / 255;

    const lab = linearRgbToOklab(srgbToLinear(r), srgbToLinear(g), srgbToLinear(b));
    const lch = oklabToOklch(lab.L, lab.a, lab.b);
    const rgb = { r, g, b, alpha };
    return {
      format: "hex",
      rgb,
      oklch: { L: lch.L, C: lch.C, H: lch.H, alpha },
      alpha,
      hex: formatHex(rgb),
      inSrgbGamut: true,
    };
  }

  // 2. rgb(...) / rgba(...)
  const rgbMatch = /^rgba?\(\s*([^)]+)\s*\)$/i.exec(str);
  if (rgbMatch) {
    const inner = rgbMatch[1].trim();
    let r, g, b, alpha = 1;

    if (inner.includes(",")) {
      if (inner.includes("/")) {
        throw badArgs(`Invalid rgb() syntax mixing commas and slash: "${input}"`, { received: input });
      }
      const parts = inner.split(",").map((p) => p.trim());
      if (parts.length !== 3 && parts.length !== 4) {
        throw badArgs(`Invalid rgb() argument count: "${input}"`, { received: input });
      }
      r = parseRgbChannel(parts[0]);
      g = parseRgbChannel(parts[1]);
      b = parseRgbChannel(parts[2]);
      if (parts.length === 4) {
        alpha = parseAlphaToken(parts[3]);
      }
    } else {
      const slashParts = inner.split("/");
      if (slashParts.length > 2) {
        throw badArgs(`Invalid rgb() slash syntax: "${input}"`, { received: input });
      }
      const chanParts = slashParts[0].trim().split(/\s+/);
      if (chanParts.length !== 3) {
        throw badArgs(`Invalid rgb() channel count: "${input}"`, { received: input });
      }
      r = parseRgbChannel(chanParts[0]);
      g = parseRgbChannel(chanParts[1]);
      b = parseRgbChannel(chanParts[2]);
      if (slashParts.length === 2) {
        alpha = parseAlphaToken(slashParts[1]);
      }
    }

    const lab = linearRgbToOklab(srgbToLinear(r), srgbToLinear(g), srgbToLinear(b));
    const lch = oklabToOklch(lab.L, lab.a, lab.b);
    const rgb = { r, g, b, alpha };
    return {
      format: "rgb",
      rgb,
      oklch: { L: lch.L, C: lch.C, H: lch.H, alpha },
      alpha,
      hex: formatHex(rgb),
      inSrgbGamut: true,
    };
  }

  // 3. oklch(L C H [/ a])
  const oklchMatch = /^oklch\(\s*([^)]+)\s*\)$/i.exec(str);
  if (oklchMatch) {
    const inner = oklchMatch[1].trim();
    if (inner.includes(",")) {
      throw badArgs(`oklch() does not accept comma-separated arguments: "${input}"`, { received: input });
    }
    const slashParts = inner.split("/");
    if (slashParts.length > 2) {
      throw badArgs(`Invalid oklch() slash syntax: "${input}"`, { received: input });
    }
    const parts = slashParts[0].trim().split(/\s+/);
    if (parts.length !== 3) {
      throw badArgs(`oklch() requires 3 components (L C H): "${input}"`, { received: input });
    }

    // Parse L (0..1 or 0%..100%)
    let L;
    if (/^[+-]?(?:\d+\.?\d*|\.\d+)%$/.test(parts[0])) {
      L = Number(parts[0].slice(0, -1)) / 100;
    } else if (/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(parts[0])) {
      L = Number(parts[0]);
    } else {
      throw badArgs(`Invalid OKLCH lightness L: "${parts[0]}"`, { received: input });
    }
    if (!Number.isFinite(L) || L < 0 || L > 1) {
      throw badArgs(`OKLCH lightness L out of range [0, 1]: "${parts[0]}"`, { received: input });
    }

    // Parse C (>= 0, or percentage where 100% = 0.4 per CSS Color 4)
    let C;
    if (/^[+-]?(?:\d+\.?\d*|\.\d+)%$/.test(parts[1])) {
      C = (Number(parts[1].slice(0, -1)) / 100) * 0.4;
    } else if (/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(parts[1])) {
      C = Number(parts[1]);
    } else {
      throw badArgs(`Invalid OKLCH chroma C: "${parts[1]}"`, { received: input });
    }
    if (!Number.isFinite(C) || C < 0) {
      throw badArgs(`OKLCH chroma C must be >= 0: "${parts[1]}"`, { received: input });
    }

    const parsedH = parseAngleToken(parts[2]);
    const H = C < ACHROMATIC_EPSILON ? null : parsedH;
    const alpha = slashParts.length === 2 ? parseAlphaToken(slashParts[1]) : 1;

    const mappedResult = mapToSrgbGamut({ L, C, H, alpha });
    return {
      format: "oklch",
      rgb: mappedResult.rgb,
      oklch: { L, C: C < ACHROMATIC_EPSILON ? 0 : C, H, alpha },
      alpha,
      hex: mappedResult.hex,
      inSrgbGamut: !mappedResult.adjusted,
    };
  }

  throw badArgs(`Unsupported or invalid color format: "${input}"`, { received: input });
}

/**
 * Convert a hex color string to OKLCH ({ L, C, H, alpha }).
 *
 * @param {string} hex
 * @returns {{ L: number, C: number, H: number | null, alpha: number }}
 */
export function hexToOklch(hex) {
  if (typeof hex !== "string" || !hex.trim().startsWith("#")) {
    throw badArgs(`Expected hex color string starting with "#": "${hex}"`, { received: hex });
  }
  return parseColor(hex).oklch;
}

/**
 * Convert an OKLCH color to a gamut-mapped sRGB hex string.
 * Accepts either an object `{ L, C, H, alpha? }` or positional `(L, C, H, alpha?)`.
 *
 * @param {{ L: number, C: number, H: number | null, alpha?: number } | number} colorOrL
 * @param {number} [C]
 * @param {number | null} [H]
 * @param {number} [alpha]
 * @returns {string}
 */
export function oklchToHex(colorOrL, C, H, alpha = 1) {
  if (typeof colorOrL === "object" && colorOrL !== null) {
    return mapToSrgbGamut(colorOrL).hex;
  }
  return mapToSrgbGamut({ L: colorOrL, C, H, alpha }).hex;
}
