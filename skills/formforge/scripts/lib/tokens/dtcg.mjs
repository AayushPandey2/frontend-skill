/**
 * DTCG 2025.10-subset token system generation, alias resolution, multi-format export
 * (DTCG JSON, CSS custom properties, Tailwind CSS v4 @theme), verification, and
 * CLI command runner (`ff tokens generate|verify`) for Formforge v6.0.0-alpha.3.
 *
 * Supported DTCG 2025.10 subset:
 * - Token properties: `$value`, `$type`, `$description`, `$extensions`
 * - Hierarchical token groups with `$type` inheritance
 * - Token aliases: `{group.token}` reference syntax with cycle, missing, depth, and type checks
 * - Token types: `color`, `dimension`, `fontFamily`, `fontWeight`, `number`, `typography`
 *
 * Zero third-party runtime dependencies; Node.js >=18.18.0 ESM only.
 */
import path from "node:path";
import { ArgParseError, parseArgs } from "../core/args.mjs";
import { EXIT_CODES, buildEnvelope, buildErrorEnvelope, createTimer } from "../core/contract.mjs";
import { FormforgeError, badArgs } from "../core/errors.mjs";
import { readJson, writeAtomic, writeJsonAtomic } from "../core/io.mjs";
import { assertWritableProjectPath, getRuntimePaths, resolveProjectRoot } from "../core/paths.mjs";
import { evaluateApcaReport, evaluateWcagReport, wcagContrastRatio } from "./contrast.mjs";
import { checkHueCollision, readTokenHistory, recordTokenHistory } from "./history.mjs";
import { formatOklch, mapToSrgbGamut, parseColor } from "./oklch.mjs";
import { buildTypographyScale, validateTypographyStrategy } from "./typography.mjs";

export const DTCG_SPEC_VERSION = "2025.10-subset";

const SUPPORTED_DTCG_TYPES = new Set([
  "color",
  "dimension",
  "fontFamily",
  "fontWeight",
  "number",
  "typography",
]);

const ALIAS_PATTERN = /^\{([a-zA-Z0-9_.-]+)\}$/;
const ACHROMATIC_EPSILON = 1e-6;

/**
 * Check if a value is a plain non-array JSON object.
 * @param {unknown} v
 * @returns {boolean}
 */
function isPlainObject(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

/**
 * Check if a node is a DTCG leaf token (plain object with own `$value`).
 * @param {unknown} node
 * @returns {boolean}
 */
function isTokenLeaf(node) {
  return isPlainObject(node) && Object.prototype.hasOwnProperty.call(node, "$value");
}

/**
 * Deep clone plain JSON data.
 * @template T
 * @param {T} value
 * @returns {T}
 */
function deepClone(value) {
  return JSON.parse(JSON.stringify(value));
}

/**
 * Resolve all `{group.token}` aliases in a DTCG token tree.
 * Detects missing targets (`MISSING_TOKEN_ALIAS`), cycles (`CYCLIC_TOKEN_ALIAS`),
 * excessive nesting (`ALIAS_DEPTH_EXCEEDED`), and `$type` mismatches (`TOKEN_TYPE_MISMATCH`).
 *
 * @param {Record<string, unknown>} tokenTree
 * @param {{ maxDepth?: number }} [opts]
 * @returns {{
 *   resolvedTree: Record<string, unknown>,
 *   flatTokens: Record<string, {
 *     path: string,
 *     $value: unknown,
 *     $type: string | null,
 *     $description: string | null,
 *     originalValue: unknown,
 *     aliasChain: string[],
 *   }>,
 *   aliasGraph: Record<string, string[]>,
 * }}
 */
export function resolveAliases(tokenTree, opts = {}) {
  if (!isPlainObject(tokenTree)) {
    throw badArgs("Token tree must be a plain object", { received: typeof tokenTree });
  }
  const maxDepth = opts?.maxDepth ?? 16;
  if (!Number.isInteger(maxDepth) || maxDepth < 1) {
    throw badArgs(`maxDepth must be a positive integer (received ${String(maxDepth)})`, {
      field: "maxDepth",
      received: maxDepth,
    });
  }

  /** @type {Map<string, { path: string, $value: unknown, $type: string | null, $description: string | null }>} */
  const leafIndex = new Map();

  function collectLeaves(node, prefix, inheritedType) {
    const groupType = typeof node.$type === "string" ? node.$type : inheritedType;
    for (const [key, child] of Object.entries(node)) {
      if (key.startsWith("$")) continue;
      const childPath = prefix ? `${prefix}.${key}` : key;
      if (isTokenLeaf(child)) {
        const effectiveType = typeof child.$type === "string" ? child.$type : groupType;
        leafIndex.set(childPath, {
          path: childPath,
          $value: child.$value,
          $type: effectiveType ?? null,
          $description: typeof child.$description === "string" ? child.$description : null,
        });
      } else if (isPlainObject(child)) {
        collectLeaves(child, childPath, groupType);
      }
    }
  }

  collectLeaves(tokenTree, "", null);

  /** @type {Record<string, { path: string, $value: unknown, $type: string | null, $description: string | null, originalValue: unknown, aliasChain: string[] }>} */
  const flatTokens = {};
  /** @type {Record<string, string[]>} */
  const aliasGraph = {};

  /**
   * Resolve a single token path recursively.
   * @param {string} tokenPath
   * @param {string[]} stack
   * @param {number} depth
   */
  function resolveTokenPath(tokenPath, stack, depth) {
    if (Object.prototype.hasOwnProperty.call(flatTokens, tokenPath)) {
      return flatTokens[tokenPath];
    }

    const leaf = leafIndex.get(tokenPath);
    if (!leaf) {
      throw new FormforgeError(
        `Missing token alias target "${tokenPath}"`,
        "MISSING_TOKEN_ALIAS",
        EXIT_CODES.CHECK_FAILED,
        { target: tokenPath, chain: stack },
      );
    }

    const rawVal = leaf.$value;
    if (typeof rawVal === "string") {
      const match = ALIAS_PATTERN.exec(rawVal.trim());
      if (match) {
        const targetPath = match[1];
        if (stack.includes(targetPath)) {
          throw new FormforgeError(
            `Cyclic token alias detected: ${[...stack, targetPath].join(" -> ")}`,
            "CYCLIC_TOKEN_ALIAS",
            EXIT_CODES.CHECK_FAILED,
            { cycle: [...stack, targetPath] },
          );
        }
        if (depth >= maxDepth) {
          throw new FormforgeError(
            `Token alias depth exceeded maximum of ${maxDepth} at "${tokenPath}" -> "${targetPath}"`,
            "ALIAS_DEPTH_EXCEEDED",
            EXIT_CODES.CHECK_FAILED,
            { maxDepth, chain: [...stack, targetPath] },
          );
        }
        if (!leafIndex.has(targetPath)) {
          throw new FormforgeError(
            `Token "${tokenPath}" references missing alias "{${targetPath}}"`,
            "MISSING_TOKEN_ALIAS",
            EXIT_CODES.CHECK_FAILED,
            { source: tokenPath, target: targetPath },
          );
        }

        const targetResolved = resolveTokenPath(targetPath, [...stack, targetPath], depth + 1);
        if (leaf.$type && targetResolved.$type && leaf.$type !== targetResolved.$type) {
          throw new FormforgeError(
            `Token type mismatch: "${tokenPath}" ($type="${leaf.$type}") aliases "${targetPath}" ($type="${targetResolved.$type}")`,
            "TOKEN_TYPE_MISMATCH",
            EXIT_CODES.CHECK_FAILED,
            {
              source: tokenPath,
              sourceType: leaf.$type,
              target: targetPath,
              targetType: targetResolved.$type,
            },
          );
        }

        const chain = [targetPath, ...targetResolved.aliasChain];
        if (chain.length > maxDepth) {
          throw new FormforgeError(
            `Token alias depth exceeded maximum of ${maxDepth} at "${tokenPath}" -> "${targetPath}"`,
            "ALIAS_DEPTH_EXCEEDED",
            EXIT_CODES.CHECK_FAILED,
            { maxDepth, chain: [tokenPath, ...chain] },
          );
        }
        aliasGraph[tokenPath] = chain;
        const entry = {
          path: tokenPath,
          $value: targetResolved.$value,
          $type: leaf.$type ?? targetResolved.$type,
          $description: leaf.$description,
          originalValue: rawVal,
          aliasChain: chain,
        };
        flatTokens[tokenPath] = entry;
        return entry;
      }
    }

    // Handle composite typography token values whose properties may contain aliases
    let resolvedValue = rawVal;
    const nestedChain = [];
    if (isPlainObject(rawVal)) {
      resolvedValue = {};
      for (const [prop, propVal] of Object.entries(rawVal)) {
        if (typeof propVal === "string") {
          const propMatch = ALIAS_PATTERN.exec(propVal.trim());
          if (propMatch) {
            const targetPath = propMatch[1];
            if (stack.includes(targetPath)) {
              throw new FormforgeError(
                `Cyclic token alias detected: ${[...stack, targetPath].join(" -> ")}`,
                "CYCLIC_TOKEN_ALIAS",
                EXIT_CODES.CHECK_FAILED,
                { cycle: [...stack, targetPath] },
              );
            }
            if (depth >= maxDepth) {
              throw new FormforgeError(
                `Token alias depth exceeded maximum of ${maxDepth} at "${tokenPath}.${prop}"`,
                "ALIAS_DEPTH_EXCEEDED",
                EXIT_CODES.CHECK_FAILED,
                { maxDepth, chain: [...stack, targetPath] },
              );
            }
            const targetResolved = resolveTokenPath(targetPath, [...stack, targetPath], depth + 1);
            resolvedValue[prop] = targetResolved.$value;
            nestedChain.push(targetPath);
            continue;
          }
        }
        resolvedValue[prop] = propVal;
      }
      if (nestedChain.length > 0) {
        aliasGraph[tokenPath] = nestedChain;
      }
    }

    const entry = {
      path: tokenPath,
      $value: resolvedValue,
      $type: leaf.$type,
      $description: leaf.$description,
      originalValue: rawVal,
      aliasChain: nestedChain,
    };
    flatTokens[tokenPath] = entry;
    return entry;
  }

  for (const tokenPath of leafIndex.keys()) {
    resolveTokenPath(tokenPath, [tokenPath], 0);
  }

  // Reconstruct resolved tree preserving structure and metadata
  const resolvedTree = deepClone(tokenTree);
  function applyResolved(node, prefix) {
    for (const [key, child] of Object.entries(node)) {
      if (key.startsWith("$")) continue;
      const childPath = prefix ? `${prefix}.${key}` : key;
      if (isTokenLeaf(child)) {
        const resolved = flatTokens[childPath];
        if (resolved) {
          child.$value = resolved.$value;
        }
      } else if (isPlainObject(child)) {
        applyResolved(child, childPath);
      }
    }
  }
  applyResolved(resolvedTree, "");

  return { resolvedTree, flatTokens, aliasGraph };
}

/**
 * Create a primitive color token record from OKLCH parameters via deterministic sRGB gamut mapping.
 * @param {number} L
 * @param {number} C
 * @param {number | null} H
 * @param {string} description
 */
function makeColorPrimitive(L, C, H, description) {
  const mapped = mapToSrgbGamut({ L, C, H });
  return {
    hex: mapped.hex,
    oklch: mapped.mapped,
    oklchCss: formatOklch(mapped.mapped),
    gamutAdjusted: mapped.adjusted,
    deltaC: mapped.deltaC,
    description,
  };
}

/**
 * Deterministically tune OKLCH lightness `L` (in bounded binary-search steps) toward
 * darker (`direction = -1`) or lighter (`direction = 1`) until the resulting gamut-mapped
 * color achieves `minContrast` against ALL reference backgrounds.
 *
 * @param {{ L: number, C: number, H: number | null }} baseOklch
 * @param {string[]} backgrounds
 * @param {number} minContrast
 * @param {-1 | 1} direction
 * @returns {{ hex: string, oklch: { L: number, C: number, H: number | null }, adjusted: boolean, minAchieved: number }}
 */
function tuneLightnessForContrast(baseOklch, backgrounds, minContrast, direction) {
  const minRatioFor = (hex) => Math.min(...backgrounds.map((bg) => wcagContrastRatio(hex, bg)));

  const initial = mapToSrgbGamut(baseOklch);
  const initialRatio = minRatioFor(initial.hex);
  if (initialRatio >= minContrast) {
    return {
      hex: initial.hex,
      oklch: initial.mapped,
      adjusted: false,
      minAchieved: initialRatio,
    };
  }

  // Binary search along L in the requested direction
  let low = direction < 0 ? 0.02 : baseOklch.L;
  let high = direction < 0 ? baseOklch.L : 0.99;
  let best = null;

  for (let i = 0; i < 24; i += 1) {
    const mid = (low + high) / 2;
    const cand = mapToSrgbGamut({ L: mid, C: baseOklch.C, H: baseOklch.H });
    const ratio = minRatioFor(cand.hex);
    if (ratio >= minContrast) {
      best = { hex: cand.hex, oklch: cand.mapped, adjusted: true, minAchieved: ratio };
      // Move closer to original L while maintaining contrast
      if (direction < 0) {
        low = mid;
      } else {
        high = mid;
      }
    } else {
      // Move further away from background
      if (direction < 0) {
        high = mid;
      } else {
        low = mid;
      }
    }
  }

  if (best) {
    return best;
  }

  // Fallback to extreme endpoint with reduced chroma if saturated hue couldn't reach ratio
  const extremeL = direction < 0 ? 0.05 : 0.97;
  const fallback = mapToSrgbGamut({ L: extremeL, C: Math.min(baseOklch.C, 0.04), H: baseOklch.H });
  return {
    hex: fallback.hex,
    oklch: fallback.mapped,
    adjusted: true,
    minAchieved: minRatioFor(fallback.hex),
  };
}

/**
 * Pick the highest-contrast foreground neutral alias (`neutral.950`, `neutral.50`,
 * `neutral.1000`, or `neutral.0`) for an interactive/status surface color so it
 * meets >= 4.5:1 WCAG AA text contrast.
 *
 * @param {string} bgHex
 * @param {Record<string, { hex: string }>} neutralPrimitives
 * @returns {string} Primitive alias path (e.g., "{primitive.neutral.50}")
 */
function selectOnColorAlias(bgHex, neutralPrimitives) {
  const dark950 = wcagContrastRatio(neutralPrimitives["950"].hex, bgHex);
  const light50 = wcagContrastRatio(neutralPrimitives["50"].hex, bgHex);

  if (Math.max(dark950, light50) >= 4.5) {
    return dark950 >= light50 ? "{primitive.neutral.950}" : "{primitive.neutral.50}";
  }

  const pureBlack = wcagContrastRatio(neutralPrimitives["1000"].hex, bgHex);
  const pureWhite = wcagContrastRatio(neutralPrimitives["0"].hex, bgHex);
  return pureBlack >= pureWhite ? "{primitive.neutral.1000}" : "{primitive.neutral.0}";
}

/**
 * Build canonical WCAG/APCA contrast pair list for a theme's resolved semantic hex map.
 * @param {string} themeName
 * @param {Record<string, string>} sem
 */
function buildContrastPairsForTheme(themeName, sem) {
  const pairs = [];
  const add = (name, fgKey, bgKey, role) => {
    if (sem[fgKey] && sem[bgKey]) {
      pairs.push({
        id: `${themeName}.${name}`,
        fg: sem[fgKey],
        bg: sem[bgKey],
        role,
      });
    }
  };

  // Text on background and surface (normative 4.5:1 AA / 7.0:1 AAA)
  for (const bgKey of ["background", "surface"]) {
    add(`text-primary-on-${bgKey}`, "text-primary", bgKey, "normal-text");
    add(`text-secondary-on-${bgKey}`, "text-secondary", bgKey, "normal-text");
    add(`text-muted-on-${bgKey}`, "text-muted", bgKey, "normal-text");
  }

  // Inverse text on primary text surface
  add("text-inverse-on-text-primary", "text-inverse", "text-primary", "normal-text");

  // Foreground on interactive/status fills (normative 4.5:1 AA)
  add("on-accent-on-accent", "on-accent", "accent", "normal-text");
  add("on-accent-on-accent-hover", "on-accent", "accent-hover", "normal-text");
  add("on-accent-on-accent-active", "on-accent", "accent-active", "normal-text");
  add("on-success-on-success", "on-success", "success", "normal-text");
  add("on-warning-on-warning", "on-warning", "warning", "normal-text");
  add("on-error-on-error", "on-error", "error", "normal-text");
  add("on-info-on-info", "on-info", "info", "normal-text");

  // UI components against background and surface (normative 3.0:1 AA)
  for (const bgKey of ["background", "surface"]) {
    add(`accent-on-${bgKey}`, "accent", bgKey, "ui-component");
    add(`accent-hover-on-${bgKey}`, "accent-hover", bgKey, "ui-component");
    add(`accent-active-on-${bgKey}`, "accent-active", bgKey, "ui-component");
    add(`border-strong-on-${bgKey}`, "border-strong", bgKey, "ui-component");
    add(`focus-ring-on-${bgKey}`, "focus-ring", bgKey, "ui-component");
    add(`success-on-${bgKey}`, "success", bgKey, "ui-component");
    add(`warning-on-${bgKey}`, "warning", bgKey, "ui-component");
    add(`error-on-${bgKey}`, "error", bgKey, "ui-component");
    add(`info-on-${bgKey}`, "info", bgKey, "ui-component");
  }

  return pairs;
}

/**
 * Generate a complete three-layer Formforge design token system from a seed color.
 *
 * @param {{
 *   seed: string,
 *   theme?: 'both' | 'light' | 'dark',
 *   preserveBrand?: boolean,
 *   typography?: Record<string, unknown> | null,
 *   direction?: Record<string, unknown> | null,
 *   projectDir?: string | null,
 *   name?: string | null,
 * }} config
 */
export function generateTokenSystem(config = {}) {
  if (!config || typeof config !== "object") {
    throw badArgs("generateTokenSystem requires a configuration object", { received: config });
  }
  if (typeof config.seed !== "string" || config.seed.trim().length === 0) {
    throw badArgs("A valid --seed color string is required", { field: "seed", received: config.seed });
  }

  const theme = config.theme ?? "both";
  if (!["both", "light", "dark"].includes(theme)) {
    throw badArgs(`Invalid theme "${theme}" (expected "both", "light", or "dark")`, {
      field: "theme",
      received: theme,
    });
  }

  const preserveBrand = Boolean(config.preserveBrand);
  const parsedSeed = parseColor(config.seed);
  const seedOklch = parsedSeed.oklch;
  const seedHue = seedOklch.H;
  const seedIsAchromatic = seedHue === null || seedOklch.C < ACHROMATIC_EPSILON;
  const seedChroma = seedIsAchromatic ? 0 : Math.min(Math.max(seedOklch.C, 0.08), 0.24);

  // Layer 1: Primitive Palette
  const neutralTintC = seedIsAchromatic ? 0 : Math.min(seedOklch.C * 0.06, 0.008);
  const neutralSteps = {
    0: [1.0, 0],
    50: [0.985, neutralTintC * 0.4],
    100: [0.962, neutralTintC * 0.6],
    200: [0.915, neutralTintC * 0.8],
    300: [0.845, neutralTintC],
    400: [0.715, neutralTintC],
    500: [0.565, neutralTintC],
    600: [0.445, neutralTintC],
    700: [0.355, neutralTintC],
    800: [0.255, neutralTintC],
    850: [0.222, neutralTintC],
    900: [0.192, neutralTintC * 0.9],
    950: [0.135, neutralTintC * 0.7],
    1000: [0.0, 0],
  };

  /** @type {Record<string, ReturnType<typeof makeColorPrimitive>>} */
  const neutral = {};
  for (const [step, [L, C]] of Object.entries(neutralSteps)) {
    neutral[step] = makeColorPrimitive(L, C, C > 0 ? seedHue : null, `Neutral scale step ${step}`);
  }

  // Accent primitive scale anchored to seed hue
  const accentScaleSpec = {
    50: [0.965, seedChroma * 0.18],
    100: [0.925, seedChroma * 0.32],
    200: [0.855, seedChroma * 0.52],
    300: [0.765, seedChroma * 0.72],
    400: [0.665, seedChroma * 0.9],
    500: [0.565, seedChroma],
    600: [0.475, seedChroma * 0.96],
    700: [0.395, seedChroma * 0.86],
    800: [0.315, seedChroma * 0.72],
    900: [0.245, seedChroma * 0.56],
    950: [0.185, seedChroma * 0.42],
  };

  /** @type {Record<string, ReturnType<typeof makeColorPrimitive>>} */
  const accent = {
    seed: makeColorPrimitive(seedOklch.L, seedOklch.C, seedHue, "Original gamut-mapped seed color"),
  };
  for (const [step, [L, C]] of Object.entries(accentScaleSpec)) {
    accent[step] = makeColorPrimitive(L, C, seedIsAchromatic ? null : seedHue, `Accent scale step ${step}`);
  }

  // Compute contrast-tuned semantic interactive & status primitives for light and dark themes
  const lightBgs = [neutral["50"].hex, neutral["100"].hex];
  const darkBgs = [neutral["950"].hex, neutral["900"].hex];

  const brandConflicts = [];
  const contrastAdjustments = [];

  // Light theme accent
  let lightAccentPrim;
  if (preserveBrand) {
    lightAccentPrim = makeColorPrimitive(seedOklch.L, seedOklch.C, seedHue, "Preserved brand seed for light theme");
    const minRatio = Math.min(...lightBgs.map((bg) => wcagContrastRatio(lightAccentPrim.hex, bg)));
    if (minRatio < 3.0) {
      brandConflicts.push({
        theme: "light",
        token: "accent",
        seedHex: lightAccentPrim.hex,
        minContrastRatio: minRatio,
        requiredRatio: 3.0,
        message: `Preserved brand seed ${lightAccentPrim.hex} achieves ${minRatio.toFixed(2)}:1 on light surfaces (< 3.0:1 WCAG AA UI threshold).`,
      });
    }
  } else {
    const tuned = tuneLightnessForContrast(
      { L: Math.min(seedOklch.L, 0.52), C: seedChroma, H: seedHue },
      lightBgs,
      4.5,
      -1,
    );
    lightAccentPrim = makeColorPrimitive(tuned.oklch.L, tuned.oklch.C, tuned.oklch.H, "Contrast-tuned light accent");
    if (tuned.adjusted || lightAccentPrim.hex !== accent.seed.hex) {
      contrastAdjustments.push({
        theme: "light",
        token: "accent",
        from: accent.seed.hex,
        to: lightAccentPrim.hex,
        reason: "bounded-oklch-lightness-tuning-for-wcag-aa",
      });
    }
  }

  const lightHoverBase = tuneLightnessForContrast(
    { L: Math.max(0.18, lightAccentPrim.oklch.L - 0.06), C: lightAccentPrim.oklch.C, H: lightAccentPrim.oklch.H },
    lightBgs,
    preserveBrand ? 1.0 : 4.5,
    -1,
  );
  const lightActiveBase = tuneLightnessForContrast(
    { L: Math.max(0.14, lightAccentPrim.oklch.L - 0.11), C: lightAccentPrim.oklch.C, H: lightAccentPrim.oklch.H },
    lightBgs,
    preserveBrand ? 1.0 : 4.5,
    -1,
  );

  // Dark theme accent (lifted & slightly moderated chroma for dark UI comfort — NOT inverted)
  let darkAccentPrim;
  if (preserveBrand) {
    darkAccentPrim = makeColorPrimitive(seedOklch.L, seedOklch.C, seedHue, "Preserved brand seed for dark theme");
    const minRatio = Math.min(...darkBgs.map((bg) => wcagContrastRatio(darkAccentPrim.hex, bg)));
    if (minRatio < 3.0) {
      brandConflicts.push({
        theme: "dark",
        token: "accent",
        seedHex: darkAccentPrim.hex,
        minContrastRatio: minRatio,
        requiredRatio: 3.0,
        message: `Preserved brand seed ${darkAccentPrim.hex} achieves ${minRatio.toFixed(2)}:1 on dark surfaces (< 3.0:1 WCAG AA UI threshold).`,
      });
    }
  } else {
    const darkChroma = seedIsAchromatic ? 0 : Math.min(seedChroma * 0.9, 0.19);
    const tuned = tuneLightnessForContrast(
      { L: Math.max(seedOklch.L, 0.68), C: darkChroma, H: seedHue },
      darkBgs,
      4.5,
      1,
    );
    darkAccentPrim = makeColorPrimitive(tuned.oklch.L, tuned.oklch.C, tuned.oklch.H, "Contrast-tuned dark accent");
    if (tuned.adjusted || darkAccentPrim.hex !== accent.seed.hex) {
      contrastAdjustments.push({
        theme: "dark",
        token: "accent",
        from: accent.seed.hex,
        to: darkAccentPrim.hex,
        reason: "bounded-oklch-lightness-tuning-for-wcag-aa",
      });
    }
  }

  const darkHoverBase = tuneLightnessForContrast(
    { L: Math.min(0.88, darkAccentPrim.oklch.L + 0.06), C: darkAccentPrim.oklch.C, H: darkAccentPrim.oklch.H },
    darkBgs,
    preserveBrand ? 1.0 : 4.5,
    1,
  );
  const darkActiveBase = tuneLightnessForContrast(
    { L: Math.min(0.92, darkAccentPrim.oklch.L + 0.11), C: darkAccentPrim.oklch.C, H: darkAccentPrim.oklch.H },
    darkBgs,
    preserveBrand ? 1.0 : 4.5,
    1,
  );

  accent["light-base"] = lightAccentPrim;
  accent["light-hover"] = makeColorPrimitive(
    lightHoverBase.oklch.L,
    lightHoverBase.oklch.C,
    lightHoverBase.oklch.H,
    "Light theme accent hover",
  );
  accent["light-active"] = makeColorPrimitive(
    lightActiveBase.oklch.L,
    lightActiveBase.oklch.C,
    lightActiveBase.oklch.H,
    "Light theme accent active",
  );
  accent["dark-base"] = darkAccentPrim;
  accent["dark-hover"] = makeColorPrimitive(
    darkHoverBase.oklch.L,
    darkHoverBase.oklch.C,
    darkHoverBase.oklch.H,
    "Dark theme accent hover",
  );
  accent["dark-active"] = makeColorPrimitive(
    darkActiveBase.oklch.L,
    darkActiveBase.oklch.C,
    darkActiveBase.oklch.H,
    "Dark theme accent active",
  );

  // Focus rings guaranteed >= 3.0:1 against background and surface
  const lightFocusTuned = tuneLightnessForContrast({ L: 0.5, C: seedChroma, H: seedHue }, lightBgs, 3.2, -1);
  const darkFocusTuned = tuneLightnessForContrast({ L: 0.72, C: seedChroma * 0.9, H: seedHue }, darkBgs, 3.2, 1);
  accent["light-focus"] = makeColorPrimitive(
    lightFocusTuned.oklch.L,
    lightFocusTuned.oklch.C,
    lightFocusTuned.oklch.H,
    "Light theme focus ring",
  );
  accent["dark-focus"] = makeColorPrimitive(
    darkFocusTuned.oklch.L,
    darkFocusTuned.oklch.C,
    darkFocusTuned.oklch.H,
    "Dark theme focus ring",
  );

  // Border-strong primitives guaranteed >= 3.0:1 against background and surface
  const lightBorderStrongTuned = tuneLightnessForContrast({ L: 0.55, C: neutralTintC, H: seedHue }, lightBgs, 3.1, -1);
  const darkBorderStrongTuned = tuneLightnessForContrast({ L: 0.55, C: neutralTintC, H: seedHue }, darkBgs, 3.1, 1);
  neutral["light-border-strong"] = makeColorPrimitive(
    lightBorderStrongTuned.oklch.L,
    lightBorderStrongTuned.oklch.C,
    lightBorderStrongTuned.oklch.H,
    "Light theme strong border (>= 3:1 UI contrast)",
  );
  neutral["dark-border-strong"] = makeColorPrimitive(
    darkBorderStrongTuned.oklch.L,
    darkBorderStrongTuned.oklch.C,
    darkBorderStrongTuned.oklch.H,
    "Dark theme strong border (>= 3:1 UI contrast)",
  );

  // Text-muted primitives guaranteed >= 4.5:1 against background and surface
  const lightTextMutedTuned = tuneLightnessForContrast({ L: 0.48, C: neutralTintC, H: seedHue }, lightBgs, 4.6, -1);
  const darkTextMutedTuned = tuneLightnessForContrast({ L: 0.68, C: neutralTintC, H: seedHue }, darkBgs, 4.6, 1);
  neutral["light-text-muted"] = makeColorPrimitive(
    lightTextMutedTuned.oklch.L,
    lightTextMutedTuned.oklch.C,
    lightTextMutedTuned.oklch.H,
    "Light theme muted text (>= 4.5:1 WCAG AA)",
  );
  neutral["dark-text-muted"] = makeColorPrimitive(
    darkTextMutedTuned.oklch.L,
    darkTextMutedTuned.oklch.C,
    darkTextMutedTuned.oklch.H,
    "Dark theme muted text (>= 4.5:1 WCAG AA)",
  );

  // Status primitives (success, warning, error, info) contrast-tuned for both themes
  const statusSpecs = {
    success: { hue: 148, lightC: 0.15, darkC: 0.15 },
    warning: { hue: 72, lightC: 0.15, darkC: 0.15 },
    error: { hue: 25, lightC: 0.19, darkC: 0.17 },
    info: { hue: 245, lightC: 0.16, darkC: 0.15 },
  };

  /** @type {Record<string, ReturnType<typeof makeColorPrimitive>>} */
  const status = {};
  for (const [key, spec] of Object.entries(statusSpecs)) {
    const lightTuned = tuneLightnessForContrast({ L: 0.52, C: spec.lightC, H: spec.hue }, lightBgs, 4.5, -1);
    const darkTuned = tuneLightnessForContrast({ L: 0.72, C: spec.darkC, H: spec.hue }, darkBgs, 4.5, 1);
    status[`${key}-light`] = makeColorPrimitive(
      lightTuned.oklch.L,
      lightTuned.oklch.C,
      lightTuned.oklch.H,
      `Light theme ${key} status color`,
    );
    status[`${key}-dark`] = makeColorPrimitive(
      darkTuned.oklch.L,
      darkTuned.oklch.C,
      darkTuned.oklch.H,
      `Dark theme ${key} status color`,
    );
  }

  // Layer 2: Semantic Tokens (using DTCG aliases to Layer 1 primitives)
  const lightSemantic = {
    background: "{primitive.neutral.50}",
    surface: "{primitive.neutral.100}",
    "surface-elevated": "{primitive.neutral.0}",
    "surface-muted": "{primitive.neutral.200}",
    "text-primary": "{primitive.neutral.950}",
    "text-secondary": "{primitive.neutral.700}",
    "text-muted": "{primitive.neutral.light-text-muted}",
    "text-inverse": "{primitive.neutral.50}",
    border: "{primitive.neutral.300}",
    "border-strong": "{primitive.neutral.light-border-strong}",
    divider: "{primitive.neutral.200}",
    accent: "{primitive.accent.light-base}",
    "accent-hover": "{primitive.accent.light-hover}",
    "accent-active": "{primitive.accent.light-active}",
    "accent-subtle": "{primitive.accent.100}",
    "on-accent": selectOnColorAlias(accent["light-base"].hex, neutral),
    "focus-ring": "{primitive.accent.light-focus}",
    success: "{primitive.status.success-light}",
    "on-success": selectOnColorAlias(status["success-light"].hex, neutral),
    warning: "{primitive.status.warning-light}",
    "on-warning": selectOnColorAlias(status["warning-light"].hex, neutral),
    error: "{primitive.status.error-light}",
    "on-error": selectOnColorAlias(status["error-light"].hex, neutral),
    info: "{primitive.status.info-light}",
    "on-info": selectOnColorAlias(status["info-light"].hex, neutral),
  };

  const darkSemantic = {
    background: "{primitive.neutral.950}",
    surface: "{primitive.neutral.900}",
    "surface-elevated": "{primitive.neutral.800}",
    "surface-muted": "{primitive.neutral.850}",
    "text-primary": "{primitive.neutral.50}",
    "text-secondary": "{primitive.neutral.200}",
    "text-muted": "{primitive.neutral.dark-text-muted}",
    "text-inverse": "{primitive.neutral.950}",
    border: "{primitive.neutral.700}",
    "border-strong": "{primitive.neutral.dark-border-strong}",
    divider: "{primitive.neutral.800}",
    accent: "{primitive.accent.dark-base}",
    "accent-hover": "{primitive.accent.dark-hover}",
    "accent-active": "{primitive.accent.dark-active}",
    "accent-subtle": "{primitive.accent.900}",
    "on-accent": selectOnColorAlias(accent["dark-base"].hex, neutral),
    "focus-ring": "{primitive.accent.dark-focus}",
    success: "{primitive.status.success-dark}",
    "on-success": selectOnColorAlias(status["success-dark"].hex, neutral),
    warning: "{primitive.status.warning-dark}",
    "on-warning": selectOnColorAlias(status["warning-dark"].hex, neutral),
    error: "{primitive.status.error-dark}",
    "on-error": selectOnColorAlias(status["error-dark"].hex, neutral),
    info: "{primitive.status.info-dark}",
    "on-info": selectOnColorAlias(status["info-dark"].hex, neutral),
  };

  /** @type {Record<string, Record<string, string>>} */
  const semantic = {};
  if (theme === "both" || theme === "light") {
    semantic.light = lightSemantic;
  }
  if (theme === "both" || theme === "dark") {
    semantic.dark = darkSemantic;
  }

  // Layer 3: Typography
  const typographyConfig = config.typography ?? config.direction?.brandSpine?.typography ?? config.direction?.typography ?? {};
  const normalizedTypographyInput = (() => {
    if (!isPlainObject(typographyConfig)) return {};
    if (typographyConfig.roles) return { strategy: typographyConfig };
    if (
      isPlainObject(typographyConfig.display) ||
      isPlainObject(typographyConfig.body) ||
      isPlainObject(typographyConfig.mono)
    ) {
      const roles = {};
      if (isPlainObject(typographyConfig.display)) roles.display = typographyConfig.display;
      if (isPlainObject(typographyConfig.body)) roles.body = typographyConfig.body;
      if (isPlainObject(typographyConfig.mono)) roles.mono = typographyConfig.mono;
      return { ...typographyConfig, strategy: { roles } };
    }
    return typographyConfig;
  })();
  const typographyScale = buildTypographyScale(normalizedTypographyInput);
  const typographyValidation = validateTypographyStrategy(typographyScale.strategy);

  // Build DTCG document and resolve aliases for contrast evaluation
  const systemDraft = {
    specVersion: DTCG_SPEC_VERSION,
    name: typeof config.name === "string" && config.name.trim().length > 0 ? config.name.trim() : "formforge",
    seed: {
      input: config.seed,
      hex: parsedSeed.hex,
      oklch: seedOklch,
      oklchCss: formatOklch(seedOklch),
      preserveBrand,
    },
    theme,
    direction: config.direction ?? null,
    primitive: {
      neutral,
      accent,
      status,
    },
    semantic,
    typography: typographyScale,
    typographyValidation,
    brandConflicts,
    contrastAdjustments,
  };

  const dtcg = exportDtcg(systemDraft);
  const resolved = resolveAliases(dtcg);

  // Build contrast pairs across active themes
  const allPairs = [];
  for (const themeName of Object.keys(semantic)) {
    const resolvedThemeMap = {};
    for (const semKey of Object.keys(semantic[themeName])) {
      const flat = resolved.flatTokens[`semantic.${themeName}.${semKey}`];
      if (flat && typeof flat.$value === "string") {
        resolvedThemeMap[semKey] = flat.$value;
      }
    }
    allPairs.push(...buildContrastPairsForTheme(themeName, resolvedThemeMap));
  }

  const wcagReport = evaluateWcagReport(allPairs, { targetLevel: "AA" });
  const apcaReport = evaluateApcaReport(allPairs);

  // Advisory hue collision check if projectDir provided
  let hueCollision = null;
  if (typeof config.projectDir === "string" && config.projectDir.trim().length > 0) {
    const history = readTokenHistory(config.projectDir);
    hueCollision = checkHueCollision(seedOklch, history.entries, { preserveBrand });
  }

  return {
    ...systemDraft,
    dtcg,
    contrast: {
      wcagNormative: wcagReport.wcagNormative,
      apcaAdvisory: apcaReport.apcaAdvisory,
    },
    hueCollision,
  };
}

/**
 * Export a generated token system as a DTCG 2025.10-subset JSON object.
 *
 * @param {Record<string, any>} system
 * @returns {Record<string, any>}
 */
export function exportDtcg(system) {
  if (!system || typeof system !== "object" || !system.primitive || !system.semantic) {
    throw badArgs("exportDtcg requires a generated token system object", { received: typeof system });
  }

  const primitiveGroup = { $type: "color" };
  for (const [groupName, groupTokens] of Object.entries(system.primitive)) {
    primitiveGroup[groupName] = {};
    for (const [tokenKey, tokenObj] of Object.entries(groupTokens)) {
      primitiveGroup[groupName][tokenKey] = {
        $value: tokenObj.hex,
        $type: "color",
        $description: tokenObj.description || `${groupName}.${tokenKey}`,
        $extensions: {
          "com.formforge.oklch": tokenObj.oklchCss,
        },
      };
    }
  }

  const semanticGroup = { $type: "color" };
  for (const [themeName, themeMap] of Object.entries(system.semantic)) {
    semanticGroup[themeName] = {};
    for (const [tokenKey, aliasValue] of Object.entries(themeMap)) {
      semanticGroup[themeName][tokenKey] = {
        $value: aliasValue,
        $type: "color",
        $description: `${themeName} theme semantic token: ${tokenKey}`,
      };
    }
  }

  const typographyGroup = {
    fontFamily: { $type: "fontFamily" },
    fontSize: { $type: "dimension" },
    lineHeight: { $type: "number" },
    fontWeight: { $type: "fontWeight" },
  };

  if (system.typography?.strategy?.roles) {
    for (const [roleKey, roleObj] of Object.entries(system.typography.strategy.roles)) {
      typographyGroup.fontFamily[roleKey] = {
        $value: roleObj.stack,
        $type: "fontFamily",
        $description: `Font stack for ${roleKey} role (${roleObj.licenseClass})`,
      };
    }
  }

  if (system.typography?.steps) {
    for (const [stepKey, stepObj] of Object.entries(system.typography.steps)) {
      typographyGroup.fontSize[stepKey] = {
        $value: stepObj.css,
        $type: "dimension",
        $description: `Typography scale step ${stepKey}`,
      };
      typographyGroup.lineHeight[stepKey] = {
        $value: stepObj.lineHeight,
        $type: "number",
        $description: `Line height for step ${stepKey}`,
      };
    }
  }

  typographyGroup.fontWeight.regular = { $value: 400, $type: "fontWeight" };
  typographyGroup.fontWeight.medium = { $value: 500, $type: "fontWeight" };
  typographyGroup.fontWeight.semibold = { $value: 600, $type: "fontWeight" };
  typographyGroup.fontWeight.bold = { $value: 700, $type: "fontWeight" };

  return {
    $extensions: {
      "com.formforge.specVersion": DTCG_SPEC_VERSION,
      "com.formforge.supportedSubset": [...SUPPORTED_DTCG_TYPES],
      "com.formforge.seed": system.seed?.hex ?? null,
      "com.formforge.theme": system.theme ?? "both",
      "com.formforge.preserveBrand": Boolean(system.seed?.preserveBrand),
    },
    primitive: primitiveGroup,
    semantic: semanticGroup,
    typography: typographyGroup,
  };
}

/**
 * Export a generated token system as standard CSS custom properties.
 *
 * @param {Record<string, any>} system
 * @param {{ darkSelector?: string, prefix?: string }} [opts]
 * @returns {string}
 */
export function exportCss(system, opts = {}) {
  if (!system || typeof system !== "object" || !system.primitive || !system.semantic) {
    throw badArgs("exportCss requires a generated token system object", { received: typeof system });
  }

  const darkSelector = typeof opts?.darkSelector === "string" && opts.darkSelector.trim().length > 0
    ? opts.darkSelector.trim()
    : '[data-theme="dark"]';
  const prefix = typeof opts?.prefix === "string" && opts.prefix.trim().length > 0
    ? opts.prefix.trim().replace(/[^a-zA-Z0-9_-]/g, "-")
    : "ff";

  const dtcg = system.dtcg || exportDtcg(system);
  const { flatTokens } = resolveAliases(dtcg);

  const lines = [
    `/* Formforge Design Tokens — CSS Custom Properties (DTCG ${DTCG_SPEC_VERSION}) */`,
    `/* Seed: ${system.seed?.hex || "unknown"} | Theme: ${system.theme || "both"} */`,
    "",
    ":root {",
  ];

  // Primitive tokens
  for (const [groupName, groupTokens] of Object.entries(system.primitive)) {
    for (const [tokenKey, tokenObj] of Object.entries(groupTokens)) {
      lines.push(`  --${prefix}-primitive-${groupName}-${tokenKey}: ${tokenObj.hex};`);
    }
  }

  lines.push("");

  // Typography tokens
  if (system.typography?.strategy?.roles) {
    for (const [roleKey, roleObj] of Object.entries(system.typography.strategy.roles)) {
      lines.push(`  --${prefix}-font-${roleKey}: ${roleObj.family};`);
    }
  }
  if (system.typography?.steps) {
    for (const [stepKey, stepObj] of Object.entries(system.typography.steps)) {
      const sizeVal = stepObj.fluid ? stepObj.fluid.css : stepObj.css;
      lines.push(`  --${prefix}-text-${stepKey}: ${sizeVal};`);
      lines.push(`  --${prefix}-leading-${stepKey}: ${stepObj.lineHeight};`);
    }
  }

  // Primary root semantic tokens (light if available, otherwise dark)
  const rootTheme = system.semantic.light ? "light" : "dark";
  lines.push("");
  lines.push(`  /* Semantic tokens (${rootTheme}) */`);
  for (const semKey of Object.keys(system.semantic[rootTheme])) {
    const resolved = flatTokens[`semantic.${rootTheme}.${semKey}`];
    lines.push(`  --${prefix}-color-${semKey}: ${resolved.$value};`);
  }
  lines.push("}");

  // Dark theme block when both themes are present (or explicit dark selector when theme === "dark")
  if (system.semantic.dark && system.semantic.light) {
    lines.push("");
    lines.push(`${darkSelector} {`);
    lines.push("  /* Semantic tokens (dark) */");
    for (const semKey of Object.keys(system.semantic.dark)) {
      const resolved = flatTokens[`semantic.dark.${semKey}`];
      lines.push(`  --${prefix}-color-${semKey}: ${resolved.$value};`);
    }
    lines.push("}");
  }

  lines.push("");
  return lines.join("\n");
}

/**
 * Export a generated token system as valid Tailwind CSS v4 `@theme` syntax.
 *
 * @param {Record<string, any>} system
 * @param {{ darkSelector?: string }} [opts]
 * @returns {string}
 */
export function exportTailwindV4(system, opts = {}) {
  if (!system || typeof system !== "object" || !system.primitive || !system.semantic) {
    throw badArgs("exportTailwindV4 requires a generated token system object", { received: typeof system });
  }

  const darkSelector = typeof opts?.darkSelector === "string" && opts.darkSelector.trim().length > 0
    ? opts.darkSelector.trim()
    : '[data-theme="dark"]';

  const dtcg = system.dtcg || exportDtcg(system);
  const { flatTokens } = resolveAliases(dtcg);
  const rootTheme = system.semantic.light ? "light" : "dark";

  const lines = [
    `/* Formforge Design Tokens — Tailwind CSS v4 (@theme directive, requires Tailwind CSS v4.0+) */`,
    `/* DTCG ${DTCG_SPEC_VERSION} | Seed: ${system.seed?.hex || "unknown"} | Theme: ${system.theme || "both"} */`,
    "",
    "@theme {",
  ];

  // Semantic colors mapped to Tailwind v4 --color-* namespace
  for (const semKey of Object.keys(system.semantic[rootTheme])) {
    const resolved = flatTokens[`semantic.${rootTheme}.${semKey}`];
    lines.push(`  --color-${semKey}: ${resolved.$value};`);
  }

  // Typography font families and text sizes
  if (system.typography?.strategy?.roles) {
    lines.push("");
    for (const [roleKey, roleObj] of Object.entries(system.typography.strategy.roles)) {
      lines.push(`  --font-${roleKey}: ${roleObj.family};`);
    }
  }
  if (system.typography?.steps) {
    lines.push("");
    for (const [stepKey, stepObj] of Object.entries(system.typography.steps)) {
      const sizeVal = stepObj.fluid ? stepObj.fluid.css : stepObj.css;
      lines.push(`  --text-${stepKey}: ${sizeVal};`);
    }
  }

  lines.push("}");

  if (system.semantic.dark && system.semantic.light) {
    lines.push("");
    lines.push(`${darkSelector} {`);
    for (const semKey of Object.keys(system.semantic.dark)) {
      const resolved = flatTokens[`semantic.dark.${semKey}`];
      lines.push(`  --color-${semKey}: ${resolved.$value};`);
    }
    lines.push("}");
  }

  lines.push("");
  return lines.join("\n");
}

/**
 * Verify a DTCG token document (or generated token system) for alias integrity,
 * normative WCAG 2.x contrast, and advisory APCA contrast.
 *
 * @param {Record<string, any>} tokenInput
 * @param {{ targetLevel?: 'AA' | 'AAA' }} [opts]
 */
export function verifyTokens(tokenInput, opts = {}) {
  if (!isPlainObject(tokenInput)) {
    throw badArgs("verifyTokens requires a DTCG token object or generated token system", {
      received: typeof tokenInput,
    });
  }
  const targetLevel = opts?.targetLevel ?? "AA";
  if (targetLevel !== "AA" && targetLevel !== "AAA") {
    throw badArgs(`Invalid targetLevel "${targetLevel}" (expected "AA" or "AAA")`, {
      field: "targetLevel",
      received: targetLevel,
    });
  }

  const dtcgTree = isPlainObject(tokenInput.dtcg) ? tokenInput.dtcg : tokenInput;

  let resolved;
  const aliasErrors = [];
  try {
    resolved = resolveAliases(dtcgTree);
  } catch (err) {
    if (err instanceof FormforgeError) {
      aliasErrors.push({
        code: err.code,
        message: err.message,
        details: err.details,
      });
    } else {
      aliasErrors.push({
        code: "ALIAS_RESOLUTION_ERROR",
        message: err instanceof Error ? err.message : String(err),
        details: {},
      });
    }
    const emptyWcag = evaluateWcagReport([], { targetLevel });
    const emptyApca = evaluateApcaReport([]);
    return {
      ok: false,
      specVersion: DTCG_SPEC_VERSION,
      targetLevel,
      aliasValidation: {
        ok: false,
        errors: aliasErrors,
        resolvedCount: 0,
      },
      wcagNormative: emptyWcag.wcagNormative,
      apcaAdvisory: emptyApca.apcaAdvisory,
    };
  }

  // Extract semantic contrast pairs across discovered themes (light/dark) or flat semantic group
  const pairs = [];
  const semanticNode = resolved.resolvedTree.semantic;
  if (isPlainObject(semanticNode)) {
    const hasThemeBuckets = isPlainObject(semanticNode.light) || isPlainObject(semanticNode.dark);
    if (hasThemeBuckets) {
      for (const themeName of ["light", "dark"]) {
        if (!isPlainObject(semanticNode[themeName])) continue;
        const themeMap = {};
        for (const [k, v] of Object.entries(semanticNode[themeName])) {
          if (k.startsWith("$")) continue;
          if (isTokenLeaf(v) && typeof v.$value === "string") {
            themeMap[k] = v.$value;
          }
        }
        pairs.push(...buildContrastPairsForTheme(themeName, themeMap));
      }
    } else {
      const flatMap = {};
      for (const [k, v] of Object.entries(semanticNode)) {
        if (k.startsWith("$")) continue;
        if (isTokenLeaf(v) && typeof v.$value === "string") {
          flatMap[k] = v.$value;
        }
      }
      pairs.push(...buildContrastPairsForTheme("default", flatMap));
    }
  }

  const wcagReport = evaluateWcagReport(pairs, { targetLevel });
  const apcaReport = evaluateApcaReport(pairs);
  const ok = aliasErrors.length === 0 && wcagReport.wcagNormative.failedPairs.length === 0;

  return {
    ok,
    specVersion: DTCG_SPEC_VERSION,
    targetLevel,
    aliasValidation: {
      ok: true,
      errors: [],
      resolvedCount: Object.keys(resolved.flatTokens).length,
    },
    wcagNormative: wcagReport.wcagNormative,
    apcaAdvisory: apcaReport.apcaAdvisory,
  };
}

/**
 * Format help payload for `ff tokens`.
 */
function buildTokensHelpData() {
  return {
    command: "tokens",
    specVersion: DTCG_SPEC_VERSION,
    usage: [
      "ff tokens generate --seed <hex> [--project <dir>] [--format <css|dtcg|tailwind-v4|all>] [--theme <both|light|dark>] [--preserve-brand] [--name <prefix>] [--out <dir>] [--direction <file>] [--json]",
      "ff tokens verify --input <file> [--project <dir>] [--target-level <AA|AAA>] [--json]",
    ],
    subcommands: ["generate", "verify"],
  };
}

/**
 * CLI command runner for `ff tokens <generate|verify>`.
 *
 * @param {string[]} argv
 * @param {{ stdout?: { write: (s: string) => unknown }, stderr?: { write: (s: string) => unknown }, jsonMode?: boolean }} [opts]
 */
export async function runTokensCommand(argv = [], opts = {}) {
  const timer = createTimer();
  const args = Array.isArray(argv) ? argv : [];

  try {
    if (args.length === 0 || args[0] === "--help" || args[0] === "-h") {
      const data = buildTokensHelpData();
      const envelope = await buildEnvelope({
        command: "tokens",
        ok: true,
        exitCode: EXIT_CODES.OK,
        durationMs: timer.elapsedMs(),
        data,
      });
      return {
        envelope,
        exitCode: EXIT_CODES.OK,
        data,
        warnings: [],
        humanText: `Formforge Tokens (${DTCG_SPEC_VERSION})\n${data.usage.join("\n")}\n`,
      };
    }

    const subcommand = args[0];
    const subArgv = args.slice(1);

    if (subArgv.includes("--help")) {
      const data = buildTokensHelpData();
      const envelope = await buildEnvelope({
        command: `tokens ${subcommand}`,
        ok: true,
        exitCode: EXIT_CODES.OK,
        durationMs: timer.elapsedMs(),
        data,
      });
      return {
        envelope,
        exitCode: EXIT_CODES.OK,
        data,
        warnings: [],
        humanText: `Formforge Tokens (${DTCG_SPEC_VERSION})\n${data.usage.join("\n")}\n`,
      };
    }

    if (subcommand === "generate") {
      const parsed = parseArgs(subArgv, {
        options: {
          seed: { type: "string", required: true },
          format: { type: "enum", values: ["css", "dtcg", "tailwind-v4", "all"], default: "all" },
          theme: { type: "enum", values: ["both", "light", "dark"], default: "both" },
          "preserve-brand": { type: "boolean", default: false },
          name: { type: "string" },
          project: { type: "string", default: process.cwd() },
          out: { type: "string" },
          direction: { type: "string" },
          json: { type: "boolean", default: true },
          help: { type: "boolean", default: false },
        },
        positionals: { min: 0, max: 0 },
      });

      const projectDir = resolveProjectRoot(String(parsed.options.project));
      const runtimePaths = getRuntimePaths(projectDir);
      const outDir = parsed.options.out
        ? assertWritableProjectPath(projectDir, path.resolve(projectDir, String(parsed.options.out)))
        : assertWritableProjectPath(projectDir, path.join(runtimePaths.root, "generated-tokens"));

      let directionDoc = null;
      if (parsed.options.direction) {
        directionDoc = readJson(path.resolve(projectDir, String(parsed.options.direction)));
      }

      const system = generateTokenSystem({
        seed: String(parsed.options.seed),
        theme: /** @type {'both' | 'light' | 'dark'} */ (parsed.options.theme),
        preserveBrand: Boolean(parsed.options["preserve-brand"]),
        name: parsed.options.name ? String(parsed.options.name) : undefined,
        direction: directionDoc,
        projectDir,
      });

      const format = String(parsed.options.format);
      const writtenFiles = [];

      if (format === "dtcg" || format === "all") {
        const dtcgPath = assertWritableProjectPath(projectDir, path.join(outDir, "tokens.dtcg.json"));
        const res = writeJsonAtomic(dtcgPath, system.dtcg, { projectDir });
        writtenFiles.push({ format: "dtcg", path: res.path, bytes: res.bytes, sha256: res.sha256 });
      }
      if (format === "css" || format === "all") {
        const cssPath = assertWritableProjectPath(projectDir, path.join(outDir, "tokens.css"));
        const res = writeAtomic(cssPath, exportCss(system, { prefix: system.name }), { projectDir });
        writtenFiles.push({ format: "css", path: res.path, bytes: res.bytes, sha256: res.sha256 });
      }
      if (format === "tailwind-v4" || format === "all") {
        const twPath = assertWritableProjectPath(projectDir, path.join(outDir, "tokens.tailwind.css"));
        const res = writeAtomic(twPath, exportTailwindV4(system), { projectDir });
        writtenFiles.push({ format: "tailwind-v4", path: res.path, bytes: res.bytes, sha256: res.sha256 });
      }

      const historyRecord = recordTokenHistory(projectDir, {
        seedHex: system.seed.hex,
        oklch: system.seed.oklch,
        theme: system.theme,
        preserveBrand: system.seed.preserveBrand,
        name: system.name,
      });

      const warnings = [];
      if (system.hueCollision?.collision && system.hueCollision.advisory) {
        warnings.push(system.hueCollision.advisory);
      }
      for (const conflict of system.brandConflicts) {
        warnings.push(conflict.message);
      }
      if (system.typographyValidation?.warnings?.length) {
        warnings.push(...system.typographyValidation.warnings);
      }

      const data = {
        subcommand: "generate",
        specVersion: DTCG_SPEC_VERSION,
        seed: system.seed,
        theme: system.theme,
        writtenFiles,
        historyPath: historyRecord.path,
        hueCollision: system.hueCollision,
        brandConflicts: system.brandConflicts,
        contrastAdjustments: system.contrastAdjustments,
        wcagSummary: {
          standard: system.contrast.wcagNormative.standard,
          targetLevel: system.contrast.wcagNormative.targetLevel,
          evaluatedCount: system.contrast.wcagNormative.evaluatedPairs.length,
          failedCount: system.contrast.wcagNormative.failedPairs.length,
          notEvaluatedCount: system.contrast.wcagNormative.notEvaluatedPairs.length,
        },
        apcaSummary: {
          implementationVersion: system.contrast.apcaAdvisory.implementationVersion,
          advisoryOnly: true,
          evaluatedCount: system.contrast.apcaAdvisory.evaluatedPairs.length,
        },
      };

      const envelope = await buildEnvelope({
        command: "tokens",
        ok: true,
        exitCode: EXIT_CODES.OK,
        durationMs: timer.elapsedMs(),
        data,
        warnings,
        projectDir,
      });

      return {
        envelope,
        exitCode: EXIT_CODES.OK,
        data: envelope.data,
        warnings,
        projectDir,
        humanText: `Generated ${writtenFiles.length} token artifact(s) for seed ${system.seed.hex} (${system.theme}) in ${outDir}\n`,
      };
    }

    if (subcommand === "verify") {
      const parsed = parseArgs(subArgv, {
        options: {
          input: { type: "string", required: true },
          project: { type: "string", default: process.cwd() },
          "target-level": { type: "enum", values: ["AA", "AAA"], default: "AA" },
          json: { type: "boolean", default: true },
          help: { type: "boolean", default: false },
        },
        positionals: { min: 0, max: 0 },
      });

      const projectDir = resolveProjectRoot(String(parsed.options.project));
      const inputPath = path.resolve(projectDir, String(parsed.options.input));
      const rawTokens = readJson(inputPath);
      const targetLevel = /** @type {'AA' | 'AAA'} */ (parsed.options["target-level"]);

      const verification = verifyTokens(rawTokens, { targetLevel });
      const exitCode = verification.ok ? EXIT_CODES.OK : EXIT_CODES.CHECK_FAILED;

      const data = {
        subcommand: "verify",
        inputPath,
        ...verification,
      };

      const envelope = await buildEnvelope({
        command: "tokens",
        ok: verification.ok,
        exitCode,
        durationMs: timer.elapsedMs(),
        data,
        warnings: [],
        projectDir,
      });

      return {
        envelope,
        exitCode,
        data: envelope.data,
        warnings: [],
        projectDir,
        humanText: `Token verification (${targetLevel}): ${verification.ok ? "PASS" : "FAIL"} (${verification.wcagNormative.failedPairs.length} WCAG failure(s), ${verification.aliasValidation.errors.length} alias error(s))\n`,
      };
    }

    throw badArgs(`Unknown tokens subcommand "${subcommand}" (expected "generate" or "verify")`, {
      received: subcommand,
      expected: ["generate", "verify"],
    });
  } catch (err) {
    if (err instanceof ArgParseError) {
      const envelope = buildErrorEnvelope({
        command: "tokens",
        code: err.code,
        message: err.message,
        exitCode: EXIT_CODES.BAD_ARGS,
        durationMs: timer.elapsedMs(),
        details: err.details,
      });
      return { envelope, exitCode: EXIT_CODES.BAD_ARGS, data: envelope.data, warnings: [] };
    }
    if (err instanceof FormforgeError) {
      const envelope = buildErrorEnvelope({
        command: "tokens",
        code: err.code,
        message: err.message,
        exitCode: err.exitCode,
        durationMs: timer.elapsedMs(),
        details: err.details,
      });
      return { envelope, exitCode: err.exitCode, data: envelope.data, warnings: [] };
    }
    const message = err instanceof Error ? err.message : String(err);
    const envelope = buildErrorEnvelope({
      command: "tokens",
      code: "INTERNAL_ERROR",
      message,
      exitCode: EXIT_CODES.INTERNAL_ERROR,
      durationMs: timer.elapsedMs(),
    });
    return { envelope, exitCode: EXIT_CODES.INTERNAL_ERROR, data: envelope.data, warnings: [] };
  }
}
