/**
 * Typography strategy validation and scale generation for Formforge v6.0.0-alpha.3.
 *
 * Supports flexible 1-, 2-, or 3-role strategies (display, body/ui, optional mono/technical),
 * allows system-native stacks, enforces honest font license classification (including
 * Fontshare strictly as RUNTIME_DISCOVERABLE, never REDISTRIBUTABLE), and validates
 * finite positive sizes, units, and fluid min <= max constraints.
 *
 * Zero third-party runtime dependencies; Node.js >=18.18.0 ESM only.
 */
import { badArgs } from "../core/errors.mjs";

export const FONT_LICENSE_CLASSES = Object.freeze({
  REDISTRIBUTABLE: "REDISTRIBUTABLE",
  COMMERCIAL_CONDITIONAL: "COMMERCIAL_CONDITIONAL",
  RUNTIME_DISCOVERABLE: "RUNTIME_DISCOVERABLE",
  USER_OWNED: "USER_OWNED",
  UNKNOWN_LICENSE: "UNKNOWN_LICENSE",
  PERMISSION_REQUIRED: "PERMISSION_REQUIRED",
});

const VALID_LICENSE_CLASS_SET = new Set(Object.values(FONT_LICENSE_CLASSES));
const SUPPORTED_UNITS = new Set(["px", "rem", "em"]);
const ALLOWED_ROLE_KEYS = new Set(["display", "body", "ui", "mono", "technical"]);

const SYSTEM_NATIVE_FAMILIES = new Set([
  "system-ui",
  "-apple-system",
  "blinkmacsystemfont",
  "segoe ui",
  "roboto",
  "helvetica neue",
  "arial",
  "ui-sans-serif",
  "ui-serif",
  "ui-monospace",
  "sfmono-regular",
  "menlo",
  "monaco",
  "consolas",
  "georgia",
  "cambria",
  "times new roman",
  "sans-serif",
  "serif",
  "monospace",
]);

const DEFAULT_SCALE_STEPS = Object.freeze([
  { name: "xs", exponent: -2, lineHeight: 1.4, letterSpacing: "0.01em" },
  { name: "sm", exponent: -1, lineHeight: 1.45, letterSpacing: "0.005em" },
  { name: "base", exponent: 0, lineHeight: 1.55, letterSpacing: "0em" },
  { name: "lg", exponent: 1, lineHeight: 1.45, letterSpacing: "-0.005em" },
  { name: "xl", exponent: 2, lineHeight: 1.35, letterSpacing: "-0.01em" },
  { name: "2xl", exponent: 3, lineHeight: 1.25, letterSpacing: "-0.015em" },
  { name: "3xl", exponent: 4, lineHeight: 1.15, letterSpacing: "-0.02em" },
  { name: "4xl", exponent: 5, lineHeight: 1.1, letterSpacing: "-0.025em" },
]);

/**
 * Determine if a font stack consists purely of system-native / generic font families.
 * @param {string[]} stack
 * @returns {boolean}
 */
function isSystemNativeStack(stack) {
  return stack.length > 0 && stack.every((f) => SYSTEM_NATIVE_FAMILIES.has(f.trim().replace(/^["']|["']$/g, "").toLowerCase()));
}

/**
 * Normalize a role's font stack from `stack` array or `family` string.
 * @param {Record<string, unknown>} roleSpec
 * @returns {string[]}
 */
function extractStack(roleSpec) {
  if (Array.isArray(roleSpec.stack)) {
    return roleSpec.stack
      .filter((s) => typeof s === "string" && s.trim().length > 0)
      .map((s) => s.trim());
  }
  if (typeof roleSpec.family === "string" && roleSpec.family.trim().length > 0) {
    return roleSpec.family
      .split(",")
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
  }
  return [];
}

/**
 * Normalize a CSS font-family stack string.
 * @param {string[]} stack
 * @returns {string}
 */
function formatFontStack(stack) {
  return stack
    .map((entry) => {
      const clean = entry.replace(/^["']|["']$/g, "").trim();
      if (SYSTEM_NATIVE_FAMILIES.has(clean.toLowerCase()) || !/\s/.test(clean)) {
        return clean;
      }
      return `"${clean}"`;
    })
    .join(", ");
}

/**
 * Round a finite number to a stable decimal precision.
 * @param {number} n
 * @param {number} [decimals=4]
 * @returns {number}
 */
function roundNum(n, decimals = 4) {
  const factor = Math.pow(10, decimals);
  return Math.round(n * factor) / factor;
}

/**
 * Validate a typography strategy (1-, 2-, or 3-role).
 *
 * @param {Record<string, unknown>} strategy
 * @returns {{
 *   valid: boolean,
 *   errors: Array<{ code: string, message: string, field?: string }>,
 *   warnings: string[],
 *   normalized: {
 *     roleCount: number,
 *     roles: Record<string, {
 *       role: string,
 *       family: string,
 *       stack: string[],
 *       provider: string,
 *       licenseClass: string,
 *       systemNative: boolean,
 *       weights: number[],
 *     }>,
 *     licenseSummary: Record<string, number>,
 *   } | null,
 * }}
 */
export function validateTypographyStrategy(strategy) {
  const errors = [];
  const warnings = [];

  if (!strategy || typeof strategy !== "object" || Array.isArray(strategy)) {
    return {
      valid: false,
      errors: [{ code: "INVALID_STRATEGY", message: "Typography strategy must be a plain object" }],
      warnings,
      normalized: null,
    };
  }

  const rawRoles = strategy.roles && typeof strategy.roles === "object" && !Array.isArray(strategy.roles)
    ? strategy.roles
    : strategy;

  const roleEntries = Object.entries(rawRoles).filter(([key]) => ALLOWED_ROLE_KEYS.has(key));

  // Check for unknown role keys if explicit `roles` container was passed
  if (strategy.roles && typeof strategy.roles === "object" && !Array.isArray(strategy.roles)) {
    for (const key of Object.keys(strategy.roles)) {
      if (!ALLOWED_ROLE_KEYS.has(key)) {
        errors.push({
          code: "UNKNOWN_TYPOGRAPHY_ROLE",
          field: `roles.${key}`,
          message: `Unsupported typography role "${key}" (allowed: display, body, ui, mono, technical)`,
        });
      }
    }
  }

  if (roleEntries.length === 0) {
    errors.push({
      code: "MISSING_TYPOGRAPHY_ROLES",
      field: "roles",
      message: "Typography strategy must declare at least 1 role (e.g., body, ui, or display)",
    });
  }

  // Check contradictory duplicate alias pairs (body+ui or mono+technical)
  const presentKeys = new Set(roleEntries.map(([k]) => k));
  if (presentKeys.has("body") && presentKeys.has("ui")) {
    errors.push({
      code: "CONTRADICTORY_TYPOGRAPHY_ROLES",
      field: "roles",
      message: "Strategy cannot declare both \"body\" and \"ui\" as separate primary text roles; choose one",
    });
  }
  if (presentKeys.has("mono") && presentKeys.has("technical")) {
    errors.push({
      code: "CONTRADICTORY_TYPOGRAPHY_ROLES",
      field: "roles",
      message: "Strategy cannot declare both \"mono\" and \"technical\" as separate monospace roles; choose one",
    });
  }

  if (roleEntries.length > 3) {
    errors.push({
      code: "TOO_MANY_TYPOGRAPHY_ROLES",
      field: "roles",
      message: `Typography strategy supports 1 to 3 roles (received ${roleEntries.length})`,
    });
  }

  // Must include at least a primary text or display role (not mono-only)
  const hasPrimaryRole = presentKeys.has("body") || presentKeys.has("ui") || presentKeys.has("display");
  if (roleEntries.length > 0 && !hasPrimaryRole) {
    errors.push({
      code: "MISSING_PRIMARY_ROLE",
      field: "roles",
      message: "Typography strategy must include a primary role (body, ui, or display)",
    });
  }

  const normalizedRoles = {};
  const licenseSummary = {};

  for (const [roleKey, rawSpec] of roleEntries) {
    if (!rawSpec || typeof rawSpec !== "object" || Array.isArray(rawSpec)) {
      errors.push({
        code: "INVALID_ROLE_SPEC",
        field: `roles.${roleKey}`,
        message: `Role "${roleKey}" specification must be a plain object`,
      });
      continue;
    }

    const stack = extractStack(rawSpec);
    if (stack.length === 0) {
      errors.push({
        code: "EMPTY_FONT_STACK",
        field: `roles.${roleKey}.family`,
        message: `Role "${roleKey}" must specify a non-empty family or stack`,
      });
      continue;
    }

    const systemNative = isSystemNativeStack(stack);
    const provider =
      typeof rawSpec.provider === "string" && rawSpec.provider.trim().length > 0
        ? rawSpec.provider.trim().toLowerCase()
        : systemNative
          ? "system"
          : "unspecified";

    let licenseClass = rawSpec.licenseClass;
    if (licenseClass === undefined || licenseClass === null) {
      if (provider === "fontshare") {
        licenseClass = FONT_LICENSE_CLASSES.RUNTIME_DISCOVERABLE;
      } else if (systemNative || provider === "system") {
        licenseClass = FONT_LICENSE_CLASSES.REDISTRIBUTABLE;
      } else {
        licenseClass = FONT_LICENSE_CLASSES.UNKNOWN_LICENSE;
        warnings.push(`Role "${roleKey}" did not declare licenseClass; classified as UNKNOWN_LICENSE.`);
      }
    } else if (typeof licenseClass !== "string" || !VALID_LICENSE_CLASS_SET.has(licenseClass)) {
      errors.push({
        code: "INVALID_FONT_LICENSE_CLASS",
        field: `roles.${roleKey}.licenseClass`,
        message: `Invalid licenseClass "${String(licenseClass)}" for role "${roleKey}"`,
      });
      continue;
    }

    // Strict Fontshare license policy: Fontshare is RUNTIME_DISCOVERABLE, NEVER REDISTRIBUTABLE
    if (provider === "fontshare" && licenseClass === FONT_LICENSE_CLASSES.REDISTRIBUTABLE) {
      errors.push({
        code: "INVALID_FONTSHARE_LICENSE",
        field: `roles.${roleKey}.licenseClass`,
        message: `Fontshare fonts must be classified as RUNTIME_DISCOVERABLE, never REDISTRIBUTABLE (role "${roleKey}")`,
      });
    } else if (provider === "fontshare" && licenseClass !== FONT_LICENSE_CLASSES.RUNTIME_DISCOVERABLE) {
      warnings.push(
        `Role "${roleKey}" uses Fontshare with licenseClass "${licenseClass}"; canonical classification is RUNTIME_DISCOVERABLE.`,
      );
    }

    // Validate weights if provided
    let weights = [400, 600, 700];
    if (rawSpec.weights !== undefined) {
      if (
        !Array.isArray(rawSpec.weights) ||
        rawSpec.weights.length === 0 ||
        !rawSpec.weights.every((w) => typeof w === "number" && Number.isFinite(w) && w >= 100 && w <= 1000)
      ) {
        errors.push({
          code: "INVALID_FONT_WEIGHTS",
          field: `roles.${roleKey}.weights`,
          message: `Role "${roleKey}" weights must be a non-empty array of finite numbers in [100, 1000]`,
        });
      } else {
        weights = [...rawSpec.weights];
      }
    }

    normalizedRoles[roleKey] = {
      role: roleKey,
      family: formatFontStack(stack),
      stack,
      provider,
      licenseClass,
      systemNative,
      weights,
    };
    licenseSummary[licenseClass] = (licenseSummary[licenseClass] || 0) + 1;
  }

  // Optional embedded scale validation
  if (strategy.scale !== undefined) {
    try {
      buildTypographyScale(strategy.scale);
    } catch (err) {
      errors.push({
        code: "INVALID_TYPOGRAPHY_SCALE",
        field: "scale",
        message: err instanceof Error ? err.message : String(err),
      });
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    normalized:
      errors.length === 0
        ? {
            roleCount: Object.keys(normalizedRoles).length,
            roles: normalizedRoles,
            licenseSummary,
          }
        : null,
  };
}

/**
 * Validate and build a deterministic typography scale with optional fluid clamp() steps.
 *
 * @param {{
 *   baseSize?: number,
 *   unit?: 'px' | 'rem' | 'em',
 *   ratio?: number,
 *   fluid?: {
 *     minViewport?: number,
 *     maxViewport?: number,
 *     minScale?: number,
 *     maxScale?: number,
 *     steps?: Record<string, { min: number, max: number }>,
 *   } | null,
 *   strategy?: Record<string, unknown> | null,
 * }} [config]
 */
export function buildTypographyScale(config = {}) {
  if (!config || typeof config !== "object" || Array.isArray(config)) {
    throw badArgs("Typography scale config must be a plain object", { received: config });
  }

  const unit = config.unit ?? "rem";
  if (typeof unit !== "string" || !SUPPORTED_UNITS.has(unit)) {
    throw badArgs(`Unsupported typography unit "${String(unit)}" (expected px, rem, or em)`, {
      field: "unit",
      received: unit,
      expected: [...SUPPORTED_UNITS],
    });
  }

  const defaultBase = unit === "px" ? 16 : 1;
  const baseSize = config.baseSize === undefined ? defaultBase : config.baseSize;
  if (typeof baseSize !== "number" || !Number.isFinite(baseSize) || baseSize <= 0) {
    throw badArgs(`baseSize must be a finite positive number (received ${String(baseSize)})`, {
      field: "baseSize",
      received: baseSize,
    });
  }

  const ratio = config.ratio === undefined ? 1.25 : config.ratio;
  if (typeof ratio !== "number" || !Number.isFinite(ratio) || ratio <= 1 || ratio > 2.5) {
    throw badArgs(`ratio must be a finite number in (1, 2.5] (received ${String(ratio)})`, {
      field: "ratio",
      received: ratio,
    });
  }

  let fluidConfig = null;
  if (config.fluid !== undefined && config.fluid !== null) {
    if (typeof config.fluid !== "object" || Array.isArray(config.fluid)) {
      throw badArgs("fluid configuration must be a plain object", { field: "fluid" });
    }
    const minViewport = config.fluid.minViewport ?? 360;
    const maxViewport = config.fluid.maxViewport ?? 1280;
    if (
      typeof minViewport !== "number" || !Number.isFinite(minViewport) || minViewport <= 0 ||
      typeof maxViewport !== "number" || !Number.isFinite(maxViewport) || maxViewport <= 0 ||
      minViewport >= maxViewport
    ) {
      throw badArgs("fluid.minViewport and fluid.maxViewport must be finite positive numbers with minViewport < maxViewport", {
        field: "fluid",
        minViewport,
        maxViewport,
      });
    }

    const minScale = config.fluid.minScale ?? 0.9;
    const maxScale = config.fluid.maxScale ?? 1.1;
    if (
      typeof minScale !== "number" || !Number.isFinite(minScale) || minScale <= 0 ||
      typeof maxScale !== "number" || !Number.isFinite(maxScale) || maxScale <= 0 ||
      minScale > maxScale
    ) {
      throw badArgs("fluid.minScale and fluid.maxScale must be finite positive numbers with minScale <= maxScale", {
        field: "fluid",
        minScale,
        maxScale,
      });
    }

    const customSteps = {};
    if (config.fluid.steps !== undefined) {
      if (!config.fluid.steps || typeof config.fluid.steps !== "object" || Array.isArray(config.fluid.steps)) {
        throw badArgs("fluid.steps must be a plain object", { field: "fluid.steps" });
      }
      for (const [stepName, bounds] of Object.entries(config.fluid.steps)) {
        if (
          !bounds || typeof bounds !== "object" ||
          typeof bounds.min !== "number" || !Number.isFinite(bounds.min) || bounds.min <= 0 ||
          typeof bounds.max !== "number" || !Number.isFinite(bounds.max) || bounds.max <= 0 ||
          bounds.min > bounds.max
        ) {
          throw badArgs(
            `Fluid step "${stepName}" must have finite positive min <= max (received min=${bounds?.min}, max=${bounds?.max})`,
            { field: `fluid.steps.${stepName}`, received: bounds },
          );
        }
        customSteps[stepName] = { min: bounds.min, max: bounds.max };
      }
    }

    fluidConfig = { minViewport, maxViewport, minScale, maxScale, customSteps };
  }

  let validatedStrategy = null;
  if (config.strategy !== undefined && config.strategy !== null) {
    const check = validateTypographyStrategy(config.strategy);
    if (!check.valid) {
      throw badArgs(`Invalid typography strategy: ${check.errors.map((e) => e.message).join("; ")}`, {
        errors: check.errors,
      });
    }
    validatedStrategy = check.normalized;
  } else {
    // Clean default 2-role system-native strategy (no forced mono)
    validatedStrategy = validateTypographyStrategy({
      roles: {
        display: {
          stack: ["system-ui", "-apple-system", "Segoe UI", "sans-serif"],
          provider: "system",
          licenseClass: FONT_LICENSE_CLASSES.REDISTRIBUTABLE,
          weights: [600, 700],
        },
        body: {
          stack: ["system-ui", "-apple-system", "Segoe UI", "sans-serif"],
          provider: "system",
          licenseClass: FONT_LICENSE_CLASSES.REDISTRIBUTABLE,
          weights: [400, 500, 600],
        },
      },
    }).normalized;
  }

  const steps = {};
  for (const def of DEFAULT_SCALE_STEPS) {
    const rawValue = roundNum(baseSize * Math.pow(ratio, def.exponent), 4);
    const entry = {
      value: rawValue,
      unit,
      css: `${rawValue}${unit}`,
      lineHeight: def.lineHeight,
      letterSpacing: def.letterSpacing,
    };

    if (fluidConfig) {
      const override = fluidConfig.customSteps[def.name];
      const minVal = override ? override.min : roundNum(rawValue * fluidConfig.minScale, 4);
      const maxVal = override ? override.max : roundNum(rawValue * fluidConfig.maxScale, 4);
      const pxFactor = unit === "px" ? 1 : 16;
      const slope = ((maxVal - minVal) * pxFactor) / (fluidConfig.maxViewport - fluidConfig.minViewport);
      const slopeVw = roundNum(slope * 100, 4);
      const intercept = roundNum(minVal - (slope * fluidConfig.minViewport) / pxFactor, 4);
      const preferred =
        intercept >= 0
          ? `${intercept}${unit} + ${slopeVw}vw`
          : `${slopeVw}vw - ${Math.abs(intercept)}${unit}`;
      entry.fluid = {
        min: minVal,
        max: maxVal,
        css: `clamp(${minVal}${unit}, ${preferred}, ${maxVal}${unit})`,
      };
    }

    steps[def.name] = entry;
  }

  return {
    baseSize,
    unit,
    ratio,
    fluid: Boolean(fluidConfig),
    strategy: validatedStrategy,
    steps,
  };
}
