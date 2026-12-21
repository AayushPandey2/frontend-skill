/**
 * Formforge v6.0.0-alpha.5 — Accessibility, TC-06 Contrast & Reduced-Motion Verification.
 *
 * - Pure ESM, Node.js >=18.18.0 compatible (zero `import.meta.dirname`).
 * - Never eagerly imports `axe-core` or `playwright-core`. Uses `createRequire`
 *   for optional `axe-core/axe.min.js` resolution when installed in host/project.
 * - Falls back cleanly to built-in zero-dependency DOM accessibility checks when
 *   `axe-core` is NOT_INSTALLED.
 * - Maps all rule outcomes strictly to PASS | VIOLATION | INCOMPLETE | INAPPLICABLE | NOT_TESTED | BLOCKED.
 *   Incomplete outcomes NEVER count as PASS.
 * - Reuses normative `evaluateWcagPair`, `compositeOver`, and advisory `apcaContrast`
 *   from `../tokens/contrast.mjs` (zero duplicate contrast calculators).
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import {
  APCA_VERSION,
  apcaContrast,
  compositeOver,
  evaluateWcagPair,
} from "../tokens/contrast.mjs";

export const A11Y_RULE_STATUS = Object.freeze({
  PASS: "PASS",
  VIOLATION: "VIOLATION",
  INCOMPLETE: "INCOMPLETE",
  INAPPLICABLE: "INAPPLICABLE",
  NOT_TESTED: "NOT_TESTED",
  BLOCKED: "BLOCKED",
});

const VALID_RULE_STATUSES = new Set(Object.values(A11Y_RULE_STATUS));

const UNRESOLVED_BG_REGEX =
  /^(?:linear-gradient|radial-gradient|conic-gradient|repeating-linear-gradient|repeating-radial-gradient|url|image-set)\s*\(/i;

/**
 * Normalize any raw rule outcome into the strict Formforge accessibility status enum.
 * Incomplete NEVER maps to PASS.
 *
 * @param {string} rawStatus
 * @returns {'PASS'|'VIOLATION'|'INCOMPLETE'|'INAPPLICABLE'|'NOT_TESTED'|'BLOCKED'}
 */
export function normalizeRuleOutcome(rawStatus) {
  if (typeof rawStatus !== "string") return A11Y_RULE_STATUS.NOT_TESTED;
  const upper = rawStatus.trim().toUpperCase();
  if (VALID_RULE_STATUSES.has(upper)) return upper;
  switch (upper) {
    case "PASSES":
    case "PASSED":
    case "OK":
      return A11Y_RULE_STATUS.PASS;
    case "VIOLATIONS":
    case "FAIL":
    case "FAILED":
      return A11Y_RULE_STATUS.VIOLATION;
    case "NEEDS_REVIEW":
    case "REVIEW":
    case "REQUIRES_RENDERED_EVIDENCE":
      return A11Y_RULE_STATUS.INCOMPLETE;
    case "SKIPPED":
    case "NOT_EVALUATED":
      return A11Y_RULE_STATUS.NOT_TESTED;
    case "ERROR":
    case "UNAVAILABLE":
      return A11Y_RULE_STATUS.BLOCKED;
    default:
      return A11Y_RULE_STATUS.NOT_TESTED;
  }
}

/**
 * Resolve optional `axe-core/axe.min.js` via `createRequire` without ever failing
 * or eagerly importing at module load time.
 *
 * @param {{ projectDir?: string, requireResolve?: (specifier: string) => string }} [options]
 * @returns {{ installed: boolean, status: 'AVAILABLE'|'NOT_INSTALLED', path: string | null, source: string | null }}
 */
export function resolveAxeCore(options = {}) {
  const candidates = [];
  if (typeof options.requireResolve === "function") {
    try {
      const resolved = options.requireResolve("axe-core/axe.min.js");
      if (typeof resolved === "string" && resolved.length > 0) {
        candidates.push(resolved);
      }
    } catch {
      // Not resolvable via custom resolver
    }
  } else {
    if (typeof options.projectDir === "string" && options.projectDir.trim().length > 0) {
      try {
        const projectReq = createRequire(path.join(path.resolve(options.projectDir), "package.json"));
        candidates.push(projectReq.resolve("axe-core/axe.min.js"));
      } catch {
        // Not installed in projectDir
      }
    }
    try {
      const hostReq = createRequire(import.meta.url);
      candidates.push(hostReq.resolve("axe-core/axe.min.js"));
    } catch {
      // Not installed in host/skill environment
    }
  }

  for (const candidatePath of candidates) {
    try {
      const source = fs.readFileSync(candidatePath, "utf8");
      if (source.length > 0) {
        return {
          installed: true,
          status: "AVAILABLE",
          path: candidatePath,
          source,
        };
      }
    } catch {
      // Unreadable candidate; try next
    }
  }

  return {
    installed: false,
    status: "NOT_INSTALLED",
    path: null,
    source: null,
  };
}

/**
 * Map raw `axe.run()` output arrays strictly to Formforge rule outcomes.
 * Incomplete rules NEVER count as PASS.
 *
 * @param {Record<string, any>} axeOutput
 * @returns {Array<{
 *   ruleId: string,
 *   status: 'PASS'|'VIOLATION'|'INCOMPLETE'|'INAPPLICABLE'|'NOT_TESTED'|'BLOCKED',
 *   source: 'axe-core',
 *   impact: string | null,
 *   description: string,
 *   help: string,
 *   helpUrl: string | null,
 *   nodes: Array<{ selector: string | null, html: string | null, failureSummary: string | null }>
 * }>}
 */
export function mapAxeResults(axeOutput) {
  if (!axeOutput || typeof axeOutput !== "object") return [];
  const buckets = [
    { key: "violations", status: A11Y_RULE_STATUS.VIOLATION },
    { key: "incomplete", status: A11Y_RULE_STATUS.INCOMPLETE },
    { key: "passes", status: A11Y_RULE_STATUS.PASS },
    { key: "inapplicable", status: A11Y_RULE_STATUS.INAPPLICABLE },
  ];

  const mapped = [];
  for (const bucket of buckets) {
    const list = Array.isArray(axeOutput[bucket.key]) ? axeOutput[bucket.key] : [];
    for (const rule of list) {
      if (!rule || typeof rule !== "object") continue;
      const nodes = Array.isArray(rule.nodes)
        ? rule.nodes.map((n) => ({
            selector: Array.isArray(n?.target) && n.target.length > 0 ? String(n.target[0]) : null,
            html: typeof n?.html === "string" ? n.html.slice(0, 200) : null,
            failureSummary: typeof n?.failureSummary === "string" ? n.failureSummary : null,
          }))
        : [];
      mapped.push({
        ruleId: String(rule.id || "axe-unknown-rule"),
        status: bucket.status,
        source: "axe-core",
        impact: typeof rule.impact === "string" ? rule.impact : null,
        description: typeof rule.description === "string" ? rule.description : "",
        help: typeof rule.help === "string" ? rule.help : "",
        helpUrl: typeof rule.helpUrl === "string" ? rule.helpUrl : null,
        nodes,
      });
    }
  }
  return mapped;
}

/**
 * Parse CSS `color(srgb r g b [/ a])` into normalized { r, g, b, alpha } so
 * `evaluateWcagPair` and `apcaContrast` can evaluate it without duplicating math.
 *
 * @param {unknown} value
 * @returns {unknown}
 */
function normalizeCssColorInput(value) {
  if (typeof value !== "string") return value;
  const trimmed = value.trim();
  const srgbMatch = /^color\(\s*srgb\s+([+-]?(?:\d+\.?\d*|\.\d+))\s+([+-]?(?:\d+\.?\d*|\.\d+))\s+([+-]?(?:\d+\.?\d*|\.\d+))(?:\s*\/\s*([+-]?(?:\d+\.?\d*|\.\d+%?)))?\s*\)$/i.exec(
    trimmed,
  );
  if (srgbMatch) {
    const r = Math.min(1, Math.max(0, Number(srgbMatch[1])));
    const g = Math.min(1, Math.max(0, Number(srgbMatch[2])));
    const b = Math.min(1, Math.max(0, Number(srgbMatch[3])));
    let alpha = 1;
    if (srgbMatch[4] !== undefined) {
      alpha = srgbMatch[4].endsWith("%")
        ? Math.min(1, Math.max(0, Number(srgbMatch[4].slice(0, -1)) / 100))
        : Math.min(1, Math.max(0, Number(srgbMatch[4])));
    }
    return { r, g, b, alpha };
  }
  return trimmed;
}

/**
 * Extract alpha [0, 1] from a CSS color string or `{ alpha }` object when determinable.
 * Returns null if unknown.
 *
 * @param {unknown} color
 * @returns {number | null}
 */
function extractAlpha(color) {
  if (color && typeof color === "object" && typeof color.alpha === "number") {
    return color.alpha;
  }
  if (typeof color !== "string") return null;
  const s = color.trim().toLowerCase();
  if (s === "transparent") return 0;
  const rgbaComma = /^rgba\(\s*[^,]+,\s*[^,]+,\s*[^,]+,\s*([+-]?(?:\d+\.?\d*|\.\d+))\s*\)$/.exec(s);
  if (rgbaComma) return Number(rgbaComma[1]);
  const slashAlpha = /\/\s*([+-]?(?:\d+\.?\d*|\.\d+)(%?))\s*\)$/.exec(s);
  if (slashAlpha) {
    const n = Number(slashAlpha[1].replace("%", ""));
    return slashAlpha[2] === "%" ? n / 100 : n;
  }
  if (/^rgb\(/i.test(s) || /^#[0-9a-f]{3}$/i.test(s) || /^#[0-9a-f]{6}$/i.test(s)) return 1;
  if (/^#[0-9a-f]{4}$/i.test(s)) return parseInt(s[4] + s[4], 16) / 255;
  if (/^#[0-9a-f]{8}$/i.test(s)) return parseInt(s.slice(7, 9), 16) / 255;
  return null;
}

/**
 * Resolve an ordered list of ancestor background layers (closest element first, root last)
 * into either an opaque solid color or an explicit gradient/image/translucent uncertainty signal.
 *
 * @param {Array<{ backgroundColor?: string | null, backgroundImage?: string | null }>} layers
 * @returns {{
 *   resolved: boolean,
 *   backgroundType: 'solid' | 'gradient-or-image',
 *   color: string | { r: number, g: number, b: number, alpha: number } | null,
 *   backgroundImage: string,
 *   reason: string | null
 * }}
 */
export function resolveBackgroundLayers(layers) {
  if (!Array.isArray(layers) || layers.length === 0) {
    return {
      resolved: false,
      backgroundType: "gradient-or-image",
      color: null,
      backgroundImage: "none",
      reason: "missing-background-layers",
    };
  }

  const stack = [];
  for (const layer of layers) {
    const bgImg = typeof layer?.backgroundImage === "string" ? layer.backgroundImage.trim() : "none";
    const hasNonTrivialImage =
      bgImg !== "" && bgImg.toLowerCase() !== "none";
    if (hasNonTrivialImage) {
      return {
        resolved: false,
        backgroundType: "gradient-or-image",
        color: null,
        backgroundImage: bgImg,
        reason: UNRESOLVED_BG_REGEX.test(bgImg) ? "gradient-or-image-surface" : "layered-background-image",
      };
    }

    const rawColor = layer?.backgroundColor;
    if (typeof rawColor === "string" && UNRESOLVED_BG_REGEX.test(rawColor.trim())) {
      return {
        resolved: false,
        backgroundType: "gradient-or-image",
        color: null,
        backgroundImage: rawColor.trim(),
        reason: "gradient-or-image-color",
      };
    }

    const norm = normalizeCssColorInput(rawColor);
    const alpha = extractAlpha(norm);
    if (alpha === null) {
      return {
        resolved: false,
        backgroundType: "gradient-or-image",
        color: null,
        backgroundImage: "none",
        reason: "unresolved-background-color",
      };
    }
    if (alpha > 1e-6) {
      stack.push({ color: norm, alpha });
    }
    if (alpha >= 1 - 1e-6) {
      // Composite from deepest opaque backdrop up to the element's own translucent tint.
      let acc = stack[stack.length - 1].color;
      for (let i = stack.length - 2; i >= 0; i -= 1) {
        try {
          acc = compositeOver(stack[i].color, acc);
        } catch {
          return {
            resolved: false,
            backgroundType: "gradient-or-image",
            color: null,
            backgroundImage: "none",
            reason: "uncomposable-background-layer",
          };
        }
      }
      return {
        resolved: true,
        backgroundType: "solid",
        color: acc,
        backgroundImage: "none",
        reason: null,
      };
    }
  }

  return {
    resolved: false,
    backgroundType: "gradient-or-image",
    color: null,
    backgroundImage: "none",
    reason: "unresolved-transparent-or-translucent-backdrop",
  };
}

/**
 * Determine WCAG 2.x contrast role (`large-text` vs `normal-text`) from computed font metrics.
 *
 * @param {number} fontSizePx
 * @param {number | string} fontWeight
 * @param {string} [explicitRole]
 * @returns {'normal-text' | 'large-text' | 'ui-component' | 'decorative' | 'disabled'}
 */
export function classifyContrastRole(fontSizePx, fontWeight, explicitRole) {
  if (
    explicitRole === "ui-component" ||
    explicitRole === "decorative" ||
    explicitRole === "disabled" ||
    explicitRole === "large-text" ||
    explicitRole === "normal-text"
  ) {
    return explicitRole;
  }
  const size = Number(fontSizePx);
  const weightNum =
    typeof fontWeight === "number"
      ? fontWeight
      : String(fontWeight).toLowerCase() === "bold"
        ? 700
        : Number(fontWeight) || 400;
  if (Number.isFinite(size)) {
    if (size >= 24) return "large-text";
    if (size >= 18.66 && weightNum >= 700) return "large-text";
  }
  return "normal-text";
}

function buildRequiresRenderedEvidenceItem({
  id,
  selector,
  tagName,
  textSample,
  role,
  fg,
  bg,
  backgroundImage,
  targetLevel,
  reason,
}) {
  return {
    id,
    selector: selector ?? null,
    tagName: tagName ?? null,
    textSample: textSample ?? null,
    role,
    fg: typeof fg === "string" ? fg : null,
    bg: typeof bg === "string" ? bg : null,
    backgroundImage: backgroundImage ?? "none",
    backgroundType: "gradient-or-image",
    reason: reason ?? "gradient-or-image-or-unresolved-alpha",
    wcagNormative: {
      status: "REQUIRES_RENDERED_EVIDENCE",
      normative: true,
      standard: "WCAG 2.2",
      targetLevel,
      threshold: null,
      ratio: null,
      pass: null,
    },
    apcaAdvisory: {
      status: "REQUIRES_RENDERED_EVIDENCE",
      normative: false,
      advisoryOnly: true,
      implementationVersion: APCA_VERSION,
      lc: null,
      absLc: null,
      polarity: "none",
    },
    requiresPixelInspection: true,
  };
}

/**
 * Evaluate a list of sampled DOM contrast items per TC-06:
 * - Strictly separates normative WCAG 2.x (`wcagNormative.normative: true`)
 *   from advisory APCA 0.0.98G-4g (`apcaAdvisory.normative: false, advisoryOnly: true`).
 * - Reuses `evaluateWcagPair` & `apcaContrast` from `../tokens/contrast.mjs`.
 * - Never invents `0.0` contrast on transparent/gradient/image/layered surfaces.
 *
 * @param {Array<{
 *   id?: string,
 *   selector?: string,
 *   tagName?: string,
 *   textSample?: string,
 *   fg: string,
 *   bg?: string,
 *   backgroundImage?: string,
 *   backgroundLayers?: Array<{ backgroundColor?: string, backgroundImage?: string }>,
 *   fontSizePx?: number,
 *   fontWeight?: number | string,
 *   role?: string,
 * }>} samples
 * @param {{ targetLevel?: 'AA' | 'AAA' }} [options]
 */
export function evaluateDomContrastSamples(samples, options = {}) {
  const targetLevel = options.targetLevel === "AAA" ? "AAA" : "AA";
  const items = [];

  for (let i = 0; i < (Array.isArray(samples) ? samples.length : 0); i += 1) {
    const sample = samples[i];
    if (!sample || typeof sample !== "object") continue;

    const id = sample.id || `contrast-${i + 1}`;
    const role = classifyContrastRole(sample.fontSizePx, sample.fontWeight, sample.role);
    const bgImage = typeof sample.backgroundImage === "string" ? sample.backgroundImage.trim() : "none";

    // Explicit gradient / image / layered surface check
    if (bgImage !== "" && bgImage.toLowerCase() !== "none") {
      items.push(
        buildRequiresRenderedEvidenceItem({
          id,
          selector: sample.selector,
          tagName: sample.tagName,
          textSample: sample.textSample,
          role,
          fg: sample.fg,
          bg: sample.bg ?? null,
          backgroundImage: bgImage,
          targetLevel,
          reason: "background-image-or-gradient",
        }),
      );
      continue;
    }

    const layers = Array.isArray(sample.backgroundLayers)
      ? sample.backgroundLayers
      : [{ backgroundColor: sample.bg, backgroundImage: bgImage }];

    const bgResolution = resolveBackgroundLayers(layers);
    if (!bgResolution.resolved) {
      items.push(
        buildRequiresRenderedEvidenceItem({
          id,
          selector: sample.selector,
          tagName: sample.tagName,
          textSample: sample.textSample,
          role,
          fg: sample.fg,
          bg: sample.bg ?? null,
          backgroundImage: bgResolution.backgroundImage,
          targetLevel,
          reason: bgResolution.reason,
        }),
      );
      continue;
    }

    const normFg = normalizeCssColorInput(sample.fg);
    const fgAlpha = extractAlpha(normFg);
    if (fgAlpha !== null && fgAlpha <= 0) {
      items.push(
        buildRequiresRenderedEvidenceItem({
          id,
          selector: sample.selector,
          tagName: sample.tagName,
          textSample: sample.textSample,
          role,
          fg: sample.fg,
          bg: typeof bgResolution.color === "string" ? bgResolution.color : sample.bg,
          backgroundImage: "none",
          targetLevel,
          reason: "transparent-foreground",
        }),
      );
      continue;
    }

    try {
      const wcag = evaluateWcagPair({
        id,
        fg: normFg,
        bg: bgResolution.color,
        role,
        targetLevel,
      });

      if (wcag.status === "UNRESOLVED") {
        items.push(
          buildRequiresRenderedEvidenceItem({
            id,
            selector: sample.selector,
            tagName: sample.tagName,
            textSample: sample.textSample,
            role,
            fg: sample.fg,
            bg: sample.bg ?? null,
            backgroundImage: bgImage,
            targetLevel,
            reason: wcag.reason,
          }),
        );
        continue;
      }

      if (wcag.status === "NOT_EVALUATED") {
        items.push({
          id,
          selector: sample.selector ?? null,
          tagName: sample.tagName ?? null,
          textSample: sample.textSample ?? null,
          role,
          fg: wcag.fg,
          bg: wcag.bg,
          backgroundImage: "none",
          backgroundType: "solid",
          wcagNormative: {
            status: "NOT_EVALUATED",
            normative: true,
            standard: "WCAG 2.2",
            targetLevel,
            threshold: null,
            ratio: null,
            pass: null,
            reason: wcag.reason,
          },
          apcaAdvisory: {
            status: "NOT_EVALUATED",
            normative: false,
            advisoryOnly: true,
            implementationVersion: APCA_VERSION,
            lc: null,
            absLc: null,
            polarity: "none",
          },
          requiresPixelInspection: false,
        });
        continue;
      }

      const apca = apcaContrast(normFg, bgResolution.color);
      items.push({
        id,
        selector: sample.selector ?? null,
        tagName: sample.tagName ?? null,
        textSample: sample.textSample ?? null,
        role,
        fg: wcag.fg,
        bg: wcag.bg,
        backgroundImage: "none",
        backgroundType: "solid",
        wcagNormative: {
          status: wcag.status,
          normative: true,
          standard: "WCAG 2.2",
          targetLevel: wcag.targetLevel,
          threshold: wcag.threshold,
          ratio: wcag.ratio,
          pass: wcag.pass,
        },
        apcaAdvisory: {
          status: "EVALUATED",
          normative: false,
          advisoryOnly: true,
          implementationVersion: APCA_VERSION,
          lc: apca.lc,
          absLc: apca.absLc,
          polarity: apca.polarity,
        },
        requiresPixelInspection: false,
      });
    } catch {
      items.push(
        buildRequiresRenderedEvidenceItem({
          id,
          selector: sample.selector,
          tagName: sample.tagName,
          textSample: sample.textSample,
          role,
          fg: sample.fg,
          bg: sample.bg ?? null,
          backgroundImage: bgImage,
          targetLevel,
          reason: "unsupported-css-color-syntax",
        }),
      );
    }
  }

  let evaluatedCount = 0;
  let passedCount = 0;
  let failedCount = 0;
  let requiresRenderedEvidenceCount = 0;

  for (const item of items) {
    if (item.wcagNormative.status === "PASS") {
      evaluatedCount += 1;
      passedCount += 1;
    } else if (item.wcagNormative.status === "FAIL") {
      evaluatedCount += 1;
      failedCount += 1;
    } else if (item.wcagNormative.status === "REQUIRES_RENDERED_EVIDENCE") {
      requiresRenderedEvidenceCount += 1;
    }
  }

  return {
    wcagNormative: {
      normative: true,
      standard: "WCAG 2.2",
      targetLevel,
      evaluatedCount,
      passedCount,
      failedCount,
      requiresRenderedEvidenceCount,
      pass: failedCount === 0,
    },
    apcaAdvisory: {
      implementationVersion: APCA_VERSION,
      normative: false,
      advisoryOnly: true,
      evaluatedCount,
      requiresRenderedEvidenceCount,
    },
    requiresPixelInspection: requiresRenderedEvidenceCount > 0,
    items,
  };
}

/**
 * Browser-side DOM inspection script covering zero-dependency accessibility checks
 * and contrast layer sampling. Must remain self-contained (serializable via `.evaluate()`).
 */
function collectBuiltInDomA11yAndContrast() {
  const isVisible = (el) => {
    if (!el || el.nodeType !== 1) return false;
    const style = window.getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) === 0) {
      return false;
    }
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  };

  const getSelector = (el) => {
    if (!el || el.nodeType !== 1) return null;
    if (el.id) return `#${el.id}`;
    const tag = el.tagName.toLowerCase();
    const parent = el.parentElement;
    if (!parent) return tag;
    const siblings = Array.from(parent.children).filter((c) => c.tagName === el.tagName);
    const idx = siblings.indexOf(el) + 1;
    return `${tag}:nth-of-type(${idx})`;
  };

  const getAccessibleName = (el) => {
    const ariaLabel = el.getAttribute("aria-label");
    if (ariaLabel && ariaLabel.trim()) return ariaLabel.trim();

    const labelledBy = el.getAttribute("aria-labelledby");
    if (labelledBy && labelledBy.trim()) {
      const parts = labelledBy
        .trim()
        .split(/\s+/)
        .map((id) => document.getElementById(id)?.textContent?.trim() || "")
        .filter(Boolean);
      if (parts.length > 0) return parts.join(" ");
    }

    if (el.id) {
      const label = document.querySelector(`label[for="${CSS.escape ? CSS.escape(el.id) : el.id}"]`);
      if (label && label.textContent?.trim()) return label.textContent.trim();
    }

    const wrappingLabel = el.closest("label");
    if (wrappingLabel && wrappingLabel.textContent?.trim()) return wrappingLabel.textContent.trim();

    if (el.tagName === "INPUT") {
      const type = (el.getAttribute("type") || "text").toLowerCase();
      if (["submit", "button", "reset"].includes(type)) {
        const val = el.getAttribute("value");
        if (val && val.trim()) return val.trim();
      }
      const placeholder = el.getAttribute("placeholder");
      if (placeholder && placeholder.trim()) return placeholder.trim();
    }

    const text = (el.innerText || el.textContent || "").trim();
    if (text) return text;

    const imgAlt = el.querySelector("img[alt]");
    if (imgAlt && imgAlt.getAttribute("alt")?.trim()) return imgAlt.getAttribute("alt").trim();

    const svgTitle = el.querySelector("svg title");
    if (svgTitle && svgTitle.textContent?.trim()) return svgTitle.textContent.trim();

    const title = el.getAttribute("title");
    if (title && title.trim()) return title.trim();

    return "";
  };

  const checks = [];

  // 1. Document language & title
  const htmlLang = document.documentElement.getAttribute("lang");
  checks.push({
    ruleId: "html-has-lang",
    status: htmlLang && htmlLang.trim().length > 0 ? "PASS" : "VIOLATION",
    impact: "serious",
    description: "<html> element must have a non-empty lang attribute.",
    nodes: htmlLang && htmlLang.trim() ? [] : [{ selector: "html", html: "<html...>", failureSummary: "Missing lang attribute" }],
  });

  const titleText = document.title ? document.title.trim() : "";
  checks.push({
    ruleId: "document-title",
    status: titleText.length > 0 ? "PASS" : "VIOLATION",
    impact: "serious",
    description: "Document must have a non-empty <title>.",
    nodes: titleText ? [] : [{ selector: "head > title", html: "<title></title>", failureSummary: "Missing or empty document title" }],
  });

  // 2. Landmarks
  const mains = Array.from(document.querySelectorAll('main, [role="main"]')).filter(isVisible);
  checks.push({
    ruleId: "landmark-one-main",
    status: mains.length === 1 ? "PASS" : "VIOLATION",
    impact: "moderate",
    description: "Document should have exactly one visible main landmark.",
    nodes:
      mains.length === 1
        ? []
        : [{ selector: "body", html: null, failureSummary: `Found ${mains.length} main landmarks` }],
  });

  // 3. Heading order
  const headings = Array.from(document.querySelectorAll('h1, h2, h3, h4, h5, h6, [role="heading"]')).filter(isVisible);
  const headingViolations = [];
  let prevLevel = 0;
  for (const h of headings) {
    const level =
      h.tagName.startsWith("H") && /^H[1-6]$/.test(h.tagName)
        ? Number(h.tagName.slice(1))
        : Number(h.getAttribute("aria-level")) || 2;
    if (prevLevel > 0 && level > prevLevel + 1) {
      headingViolations.push({
        selector: getSelector(h),
        html: h.outerHTML.slice(0, 160),
        failureSummary: `Heading level skipped from h${prevLevel} to h${level}`,
      });
    }
    prevLevel = level;
  }
  checks.push({
    ruleId: "heading-order",
    status: headings.length === 0 ? "INAPPLICABLE" : headingViolations.length === 0 ? "PASS" : "VIOLATION",
    impact: "moderate",
    description: "Heading levels should increase by at most one level at a time.",
    nodes: headingViolations,
  });

  // 4. Image alt attributes
  const imgs = Array.from(document.querySelectorAll("img"));
  const imgViolations = [];
  for (const img of imgs) {
    if (!img.hasAttribute("alt")) {
      imgViolations.push({
        selector: getSelector(img),
        html: img.outerHTML.slice(0, 160),
        failureSummary: "<img> element is missing an alt attribute",
      });
    }
  }
  checks.push({
    ruleId: "image-alt",
    status: imgs.length === 0 ? "INAPPLICABLE" : imgViolations.length === 0 ? "PASS" : "VIOLATION",
    impact: "critical",
    description: "All <img> elements must have an alt attribute.",
    nodes: imgViolations,
  });

  // 5. Form labels
  const formControls = Array.from(
    document.querySelectorAll('input:not([type="hidden"]):not([type="submit"]):not([type="button"]):not([type="reset"]), select, textarea'),
  ).filter(isVisible);
  const labelViolations = [];
  for (const ctrl of formControls) {
    const hasExplicitLabel =
      (ctrl.getAttribute("aria-label") || "").trim().length > 0 ||
      (ctrl.getAttribute("aria-labelledby") || "").trim().length > 0 ||
      Boolean(ctrl.closest("label")) ||
      (ctrl.id && Boolean(document.querySelector(`label[for="${CSS.escape ? CSS.escape(ctrl.id) : ctrl.id}"]`)));
    if (!hasExplicitLabel) {
      labelViolations.push({
        selector: getSelector(ctrl),
        html: ctrl.outerHTML.slice(0, 160),
        failureSummary: "Form control is missing an associated label",
      });
    }
  }
  checks.push({
    ruleId: "label",
    status: formControls.length === 0 ? "INAPPLICABLE" : labelViolations.length === 0 ? "PASS" : "VIOLATION",
    impact: "critical",
    description: "Form controls must have an associated <label>, aria-label, or aria-labelledby.",
    nodes: labelViolations,
  });

  // 6. Accessible names on interactive controls
  const interactive = Array.from(
    document.querySelectorAll('button, a[href], [role="button"], [role="link"], [role="tab"], [role="menuitem"]'),
  ).filter(isVisible);
  const nameViolations = [];
  for (const el of interactive) {
    const name = getAccessibleName(el);
    if (!name) {
      nameViolations.push({
        selector: getSelector(el),
        html: el.outerHTML.slice(0, 160),
        failureSummary: "Interactive control lacks a discernible accessible name",
      });
    }
  }
  checks.push({
    ruleId: "accessible-name",
    status: interactive.length === 0 ? "INAPPLICABLE" : nameViolations.length === 0 ? "PASS" : "VIOLATION",
    impact: "serious",
    description: "Interactive controls must have a discernible accessible name.",
    nodes: nameViolations,
  });

  // 7. ARIA relations & semantic role completeness
  const ariaRefViolations = [];
  const refEls = Array.from(document.querySelectorAll("[aria-labelledby], [aria-describedby], [aria-controls], [aria-owns]"));
  for (const el of refEls) {
    for (const attr of ["aria-labelledby", "aria-describedby", "aria-controls", "aria-owns"]) {
      const val = el.getAttribute(attr);
      if (!val || !val.trim()) continue;
      for (const id of val.trim().split(/\s+/)) {
        if (!document.getElementById(id)) {
          ariaRefViolations.push({
            selector: getSelector(el),
            html: el.outerHTML.slice(0, 160),
            failureSummary: `${attr} references missing element id "${id}"`,
          });
        }
      }
    }
  }
  checks.push({
    ruleId: "aria-valid-attr-value",
    status: refEls.length === 0 ? "INAPPLICABLE" : ariaRefViolations.length === 0 ? "PASS" : "VIOLATION",
    impact: "serious",
    description: "ARIA IDREF attributes must reference existing elements in the document.",
    nodes: ariaRefViolations,
  });

  // 8. Keyboard focusability & tabindex sanity
  const focusViolations = [];
  const clickableNonNative = Array.from(document.querySelectorAll("div[onclick], span[onclick], [role=\"button\"], [role=\"link\"], [role=\"tab\"]")).filter(isVisible);
  for (const el of clickableNonNative) {
    const tag = el.tagName;
    const isNativeFocusable = ["A", "BUTTON", "INPUT", "SELECT", "TEXTAREA", "SUMMARY"].includes(tag);
    const tabIdx = el.getAttribute("tabindex");
    if (!isNativeFocusable && (tabIdx === null || Number(tabIdx) < 0)) {
      focusViolations.push({
        selector: getSelector(el),
        html: el.outerHTML.slice(0, 160),
        failureSummary: "Custom interactive element is not keyboard focusable (missing tabindex >= 0)",
      });
    }
  }
  const positiveTabindex = Array.from(document.querySelectorAll("[tabindex]")).filter((el) => {
    const n = Number(el.getAttribute("tabindex"));
    return Number.isFinite(n) && n > 0;
  });
  for (const el of positiveTabindex) {
    focusViolations.push({
      selector: getSelector(el),
      html: el.outerHTML.slice(0, 160),
      failureSummary: `Positive tabindex="${el.getAttribute("tabindex")}" disrupts natural focus order`,
    });
  }
  checks.push({
    ruleId: "keyboard-focusable",
    status:
      clickableNonNative.length === 0 && positiveTabindex.length === 0
        ? "PASS"
        : focusViolations.length === 0
          ? "PASS"
          : "VIOLATION",
    impact: "serious",
    description: "Interactive controls must be keyboard focusable without positive tabindex overrides.",
    nodes: focusViolations,
  });

  // 9. Visible focus styles (inspect stylesheets & active focus on sample controls)
  const focusStyleViolations = [];
  let inspectedStylesheetRules = 0;
  try {
    for (const sheet of Array.from(document.styleSheets)) {
      let rules;
      try {
        rules = sheet.cssRules;
      } catch {
        continue;
      }
      if (!rules) continue;
      for (const rule of Array.from(rules)) {
        const sel = rule.selectorText || "";
        if (/:focus\b|:focus-visible\b/.test(sel)) {
          inspectedStylesheetRules += 1;
          const style = rule.style;
          const suppressesOutline =
            (style.outlineStyle === "none" || style.outlineWidth === "0px" || style.outline === "none" || style.outline === "0") &&
            !style.boxShadow &&
            !style.borderColor &&
            !style.backgroundColor;
          if (suppressesOutline) {
            focusStyleViolations.push({
              selector: sel,
              html: null,
              failureSummary: `Focus rule "${sel}" removes outline without providing a replacement focus indicator`,
            });
          }
        }
      }
    }
  } catch {
    // Ignore restricted stylesheets
  }
  checks.push({
    ruleId: "focus-visible-style",
    status: focusStyleViolations.length > 0 ? "VIOLATION" : inspectedStylesheetRules > 0 ? "PASS" : "INCOMPLETE",
    impact: "serious",
    description: "Focus styles must remain visible and never suppress outline without an alternative indicator.",
    nodes: focusStyleViolations,
  });

  // 10. Sample contrast pairs (up to 40 representative visible text elements)
  const textCandidates = Array.from(
    document.querySelectorAll("h1, h2, h3, h4, p, a, button, label, li, span, td, th, code"),
  ).filter((el) => {
    if (!isVisible(el)) return false;
    // Check direct text nodes so wrapper containers aren't double-counted
    for (const child of Array.from(el.childNodes)) {
      if (child.nodeType === 3 && child.nodeValue && child.nodeValue.trim().length > 0) {
        return true;
      }
    }
    return false;
  });

  const contrastSamples = [];
  for (const el of textCandidates.slice(0, 40)) {
    const cs = window.getComputedStyle(el);
    const layers = [];
    let cur = el;
    while (cur && cur.nodeType === 1) {
      const curStyle = window.getComputedStyle(cur);
      layers.push({
        backgroundColor: curStyle.backgroundColor,
        backgroundImage: curStyle.backgroundImage,
      });
      cur = cur.parentElement;
    }
    contrastSamples.push({
      id: `el-${contrastSamples.length + 1}`,
      selector: getSelector(el),
      tagName: el.tagName.toLowerCase(),
      textSample: (el.innerText || el.textContent || "").trim().slice(0, 60),
      fg: cs.color,
      bg: cs.backgroundColor,
      backgroundImage: cs.backgroundImage,
      backgroundLayers: layers,
      fontSizePx: parseFloat(cs.fontSize) || 16,
      fontWeight: cs.fontWeight,
    });
  }

  return {
    checks,
    contrastSamples,
    route: window.location.pathname || "/",
  };
}

/**
 * Verify `prefers-reduced-motion: reduce` behavior via `pageHandle.setReducedMotion(true)`.
 * Checks media query match, animation/transition durations, and confirms essential controls remain usable.
 *
 * @param {{
 *   setReducedMotion?: (enabled: boolean) => Promise<unknown>,
 *   evaluate: (fn: Function, arg?: unknown) => Promise<any>,
 *   url?: () => string,
 * }} pageHandle
 * @param {{ route?: string, viewport?: Record<string, unknown> | null, maxAllowedDurationMs?: number, restore?: boolean }} [options]
 */
export async function verifyReducedMotion(pageHandle, options = {}) {
  const route = options.route || "/";
  const viewport = options.viewport ?? null;
  const maxAllowedDurationMs = Number.isFinite(options.maxAllowedDurationMs) ? options.maxAllowedDurationMs : 200;

  if (!pageHandle || typeof pageHandle.setReducedMotion !== "function") {
    return {
      status: A11Y_RULE_STATUS.NOT_TESTED,
      mediaQueryMatched: null,
      longAnimations: [],
      stuckHiddenControls: [],
      essentialControlsUsable: null,
      reason: "pageHandle.setReducedMotion is unavailable",
      issues: [],
    };
  }

  try {
    const emulationResult = await pageHandle.setReducedMotion(true);
    if (emulationResult && typeof emulationResult === "object" && emulationResult.supported === false) {
      return {
        status: A11Y_RULE_STATUS.NOT_TESTED,
        mediaQueryMatched: null,
        longAnimations: [],
        stuckHiddenControls: [],
        essentialControlsUsable: null,
        reason: emulationResult.reason || "Reduced motion emulation unsupported by backend",
        issues: [],
      };
    }

    const obs = await pageHandle.evaluate((maxMs) => {
      const parseDurationMs = (raw) => {
        if (!raw || typeof raw !== "string") return 0;
        let max = 0;
        for (const part of raw.split(",")) {
          const t = part.trim().toLowerCase();
          if (t.endsWith("ms")) {
            const v = parseFloat(t.slice(0, -2));
            if (Number.isFinite(v) && v > max) max = v;
          } else if (t.endsWith("s")) {
            const v = parseFloat(t.slice(0, -1)) * 1000;
            if (Number.isFinite(v) && v > max) max = v;
          }
        }
        return max;
      };

      const mediaQueryMatched =
        typeof window.matchMedia === "function"
          ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
          : null;

      const longAnimations = [];
      const stuckHiddenControls = [];
      const allEls = Array.from(document.querySelectorAll("*")).slice(0, 500);

      for (const el of allEls) {
        const cs = window.getComputedStyle(el);
        const animDur = parseDurationMs(cs.animationDuration);
        const transDur = parseDurationMs(cs.transitionDuration);
        const hasAnimName = cs.animationName && cs.animationName !== "none";
        const iter = cs.animationIterationCount;

        if ((hasAnimName && (animDur > maxMs || iter === "infinite")) || transDur > maxMs * 2) {
          longAnimations.push({
            tagName: el.tagName.toLowerCase(),
            id: el.id || null,
            animationName: cs.animationName,
            animationDurationMs: animDur,
            animationIterationCount: iter,
            transitionDurationMs: transDur,
          });
        }
      }

      const essentialControls = Array.from(
        document.querySelectorAll('main, h1, button, a[href], input:not([type="hidden"]), [role="button"]'),
      );
      for (const ctrl of essentialControls) {
        const cs = window.getComputedStyle(ctrl);
        if (cs.opacity === "0" || cs.visibility === "hidden" || cs.pointerEvents === "none") {
          stuckHiddenControls.push({
            tagName: ctrl.tagName.toLowerCase(),
            id: ctrl.id || null,
            text: (ctrl.innerText || ctrl.textContent || "").trim().slice(0, 60),
            opacity: cs.opacity,
            visibility: cs.visibility,
            pointerEvents: cs.pointerEvents,
          });
        }
      }

      return {
        mediaQueryMatched,
        longAnimations,
        stuckHiddenControls,
        essentialControlCount: essentialControls.length,
        essentialControlsUsable: stuckHiddenControls.length === 0,
      };
    }, maxAllowedDurationMs);

    const issues = [];
    if (obs.mediaQueryMatched === false) {
      issues.push({
        id: "motion-reduced-media-query-unmatched",
        ruleId: "REDUCED_MOTION_EMULATION_UNMATCHED",
        category: "motion",
        severity: "MAJOR",
        status: "UNVERIFIED",
        route,
        viewport,
        target: null,
        expected: "(prefers-reduced-motion: reduce) matches after emulation",
        observed: "window.matchMedia('(prefers-reduced-motion: reduce)').matches returned false",
        reproduction: [`Enable reduced-motion emulation on ${route}`],
        evidence: [],
        sourceLocations: [],
        criticalRequirement: false,
        recommendedCorrection: "Verify browser emulation support for prefers-reduced-motion.",
      });
    }

    if (Array.isArray(obs.longAnimations) && obs.longAnimations.length > 0) {
      issues.push({
        id: "motion-reduced-animations-active",
        ruleId: "REDUCED_MOTION_NOT_RESPECTED",
        category: "motion",
        severity: "MAJOR",
        status: "CONFIRMED",
        route,
        viewport,
        target: {
          role: null,
          accessibleName: null,
          selector: obs.longAnimations[0].id ? `#${obs.longAnimations[0].id}` : obs.longAnimations[0].tagName,
          tagName: obs.longAnimations[0].tagName,
        },
        expected: `Animations <= ${maxAllowedDurationMs}ms and non-infinite under prefers-reduced-motion: reduce`,
        observed: `${obs.longAnimations.length} element(s) still animate under reduced motion (e.g. ${obs.longAnimations[0].animationName || "transition"} ${obs.longAnimations[0].animationDurationMs}ms)`,
        reproduction: [`Navigate to ${route}`, "Emulate prefers-reduced-motion: reduce"],
        evidence: [],
        sourceLocations: [],
        criticalRequirement: false,
        recommendedCorrection:
          "Add @media (prefers-reduced-motion: reduce) rules to reduce/disable non-essential animations and transitions.",
      });
    }

    if (Array.isArray(obs.stuckHiddenControls) && obs.stuckHiddenControls.length > 0) {
      issues.push({
        id: "motion-reduced-hidden-controls",
        ruleId: "REDUCED_MOTION_HIDES_CONTROLS",
        category: "motion",
        severity: "CRITICAL",
        status: "CONFIRMED",
        route,
        viewport,
        target: {
          role: null,
          accessibleName: obs.stuckHiddenControls[0].text || null,
          selector: obs.stuckHiddenControls[0].id
            ? `#${obs.stuckHiddenControls[0].id}`
            : obs.stuckHiddenControls[0].tagName,
          tagName: obs.stuckHiddenControls[0].tagName,
        },
        expected: "Essential controls and content remain visible and usable under prefers-reduced-motion: reduce",
        observed: `${obs.stuckHiddenControls.length} essential control(s) stuck hidden/unusable (opacity: ${obs.stuckHiddenControls[0].opacity}, visibility: ${obs.stuckHiddenControls[0].visibility})`,
        reproduction: [`Navigate to ${route}`, "Emulate prefers-reduced-motion: reduce"],
        evidence: [],
        sourceLocations: [],
        criticalRequirement: true,
        recommendedCorrection:
          "Ensure reduced-motion styles set final visible state (opacity: 1, visibility: visible) instead of halting entrance animations at frame 0.",
      });
    }

    const hasViolation =
      (obs.longAnimations && obs.longAnimations.length > 0) ||
      (obs.stuckHiddenControls && obs.stuckHiddenControls.length > 0);
    const status = hasViolation
      ? A11Y_RULE_STATUS.VIOLATION
      : obs.mediaQueryMatched === false
        ? A11Y_RULE_STATUS.INCOMPLETE
        : A11Y_RULE_STATUS.PASS;

    return {
      status,
      mediaQueryMatched: obs.mediaQueryMatched,
      longAnimations: obs.longAnimations || [],
      stuckHiddenControls: obs.stuckHiddenControls || [],
      essentialControlsUsable: Boolean(obs.essentialControlsUsable),
      issues,
    };
  } catch (err) {
    return {
      status: A11Y_RULE_STATUS.BLOCKED,
      mediaQueryMatched: null,
      longAnimations: [],
      stuckHiddenControls: [],
      essentialControlsUsable: null,
      reason: err instanceof Error ? err.message : String(err),
      issues: [],
    };
  } finally {
    if (options.restore !== false) {
      try {
        await pageHandle.setReducedMotion(false);
      } catch {
        // Ignore cleanup errors
      }
    }
  }
}

/**
 * Summarize rule outcomes. Incomplete NEVER counts toward `pass`.
 *
 * @param {Array<{ status: string }>} rules
 */
export function summarizeRuleStatuses(rules) {
  const counts = {
    pass: 0,
    violation: 0,
    incomplete: 0,
    inapplicable: 0,
    notTested: 0,
    blocked: 0,
    totalRules: 0,
  };

  for (const rule of Array.isArray(rules) ? rules : []) {
    const status = normalizeRuleOutcome(rule?.status);
    counts.totalRules += 1;
    switch (status) {
      case A11Y_RULE_STATUS.PASS:
        counts.pass += 1;
        break;
      case A11Y_RULE_STATUS.VIOLATION:
        counts.violation += 1;
        break;
      case A11Y_RULE_STATUS.INCOMPLETE:
        counts.incomplete += 1;
        break;
      case A11Y_RULE_STATUS.INAPPLICABLE:
        counts.inapplicable += 1;
        break;
      case A11Y_RULE_STATUS.NOT_TESTED:
        counts.notTested += 1;
        break;
      case A11Y_RULE_STATUS.BLOCKED:
        counts.blocked += 1;
        break;
      default:
        break;
    }
  }
  return counts;
}

/**
 * Run complete accessibility, TC-06 contrast, and reduced-motion verification on a page handle.
 *
 * @param {{
 *   evaluate: (fn: Function, arg?: unknown) => Promise<any>,
 *   setReducedMotion?: (enabled: boolean) => Promise<unknown>,
 *   url?: () => string,
 * }} pageHandle
 * @param {{
 *   projectDir?: string,
 *   route?: string,
 *   viewport?: { width: number, height: number, deviceScaleFactor?: number } | null,
 *   targetLevel?: 'AA' | 'AAA',
 *   includeReducedMotion?: boolean,
 *   requireResolve?: (specifier: string) => string,
 *   contrastSamples?: Array<Record<string, any>>,
 * }} [options]
 */
export async function runA11yVerification(pageHandle, options = {}) {
  const route = options.route || "/";
  const viewport = options.viewport ?? null;
  const targetLevel = options.targetLevel === "AAA" ? "AAA" : "AA";

  const axeResolution = resolveAxeCore({
    projectDir: options.projectDir,
    requireResolve: options.requireResolve,
  });

  let axeStatus = axeResolution.status;
  let axeVersion = null;
  let axeRules = [];

  if (axeResolution.installed && axeResolution.source && pageHandle && typeof pageHandle.evaluate === "function") {
    try {
      const axeRaw = await pageHandle.evaluate((source) => {
        if (!window.axe) {
          // eslint-disable-next-line no-eval
          (0, eval)(source);
        }
        return window.axe.run(document, { resultTypes: ["violations", "incomplete", "passes", "inapplicable"] });
      }, axeResolution.source);
      axeVersion = axeRaw?.testEngine?.version ?? null;
      axeRules = mapAxeResults(axeRaw);
      axeStatus = "AVAILABLE";
    } catch {
      axeStatus = "BLOCKED";
    }
  }

  // Always run built-in zero-dependency DOM checks + contrast sample collection
  let builtInDom = { checks: [], contrastSamples: [] };
  if (pageHandle && typeof pageHandle.evaluate === "function") {
    builtInDom = (await pageHandle.evaluate(collectBuiltInDomA11yAndContrast)) || {
      checks: [],
      contrastSamples: [],
    };
  }

  const builtInRules = (Array.isArray(builtInDom.checks) ? builtInDom.checks : []).map((chk) => ({
    ruleId: chk.ruleId,
    status: normalizeRuleOutcome(chk.status),
    source: "builtin",
    impact: chk.impact || null,
    description: chk.description || "",
    help: chk.description || "",
    helpUrl: null,
    nodes: Array.isArray(chk.nodes) ? chk.nodes : [],
  }));

  // Merge rules: if axe-core ran, include axe rules plus built-in rules whose ruleId wasn't covered by axe
  const coveredIds = new Set(axeRules.map((r) => r.ruleId));
  const rules = [...axeRules, ...builtInRules.filter((r) => !coveredIds.has(r.ruleId))];

  const contrastSamples = Array.isArray(options.contrastSamples)
    ? options.contrastSamples
    : builtInDom.contrastSamples || [];
  const contrast = evaluateDomContrastSamples(contrastSamples, { targetLevel });

  const reducedMotion =
    options.includeReducedMotion === false
      ? {
          status: A11Y_RULE_STATUS.NOT_TESTED,
          mediaQueryMatched: null,
          longAnimations: [],
          stuckHiddenControls: [],
          essentialControlsUsable: null,
          issues: [],
        }
      : await verifyReducedMotion(pageHandle, { route, viewport });

  const summary = summarizeRuleStatuses(rules);
  const issues = [];
  let issueIdx = 1;

  for (const rule of rules) {
    if (rule.status === A11Y_RULE_STATUS.VIOLATION || rule.status === A11Y_RULE_STATUS.INCOMPLETE) {
      const firstNode = rule.nodes[0] || null;
      const isViolation = rule.status === A11Y_RULE_STATUS.VIOLATION;
      issues.push({
        id: `a11y-${String(issueIdx++).padStart(3, "0")}`,
        ruleId: `A11Y_${rule.ruleId.toUpperCase().replace(/[^A-Z0-9._-]+/g, "_")}`,
        category: "accessibility",
        severity: isViolation ? (rule.impact === "critical" ? "CRITICAL" : "MAJOR") : "INFORMATIONAL",
        status: isViolation ? "CONFIRMED" : "INCOMPLETE",
        route,
        viewport,
        target: firstNode
          ? {
              role: null,
              accessibleName: null,
              selector: firstNode.selector,
              tagName: null,
            }
          : null,
        expected: rule.description || `Rule ${rule.ruleId} passes`,
        observed:
          firstNode?.failureSummary ||
          `${rule.ruleId} reported ${rule.status} (${rule.nodes.length} node(s))`,
        reproduction: [`Navigate to ${route}`],
        evidence: [],
        sourceLocations: [],
        criticalRequirement: isViolation && (rule.impact === "critical" || rule.impact === "serious"),
        recommendedCorrection: rule.help || `Resolve ${rule.ruleId} accessibility finding.`,
      });
    }
  }

  for (const item of contrast.items) {
    if (item.wcagNormative.status === "FAIL") {
      issues.push({
        id: `contrast-${String(issueIdx++).padStart(3, "0")}`,
        ruleId: "WCAG_CONTRAST_FAILURE",
        category: "contrast",
        severity: "MAJOR",
        status: "CONFIRMED",
        route,
        viewport,
        target: {
          role: item.role,
          accessibleName: item.textSample || null,
          selector: item.selector,
          tagName: item.tagName,
        },
        expected: `WCAG 2.2 ${item.wcagNormative.targetLevel} contrast ratio >= ${item.wcagNormative.threshold}:1`,
        observed: `Measured contrast ratio ${item.wcagNormative.ratio.toFixed(2)}:1 (${item.fg} on ${item.bg})`,
        reproduction: [`Navigate to ${route}`, `Inspect ${item.selector || item.id}`],
        evidence: [],
        sourceLocations: [],
        criticalRequirement: true,
        recommendedCorrection: "Adjust foreground or background color tokens to meet normative WCAG 2.2 contrast threshold.",
      });
    } else if (item.wcagNormative.status === "REQUIRES_RENDERED_EVIDENCE") {
      issues.push({
        id: `contrast-${String(issueIdx++).padStart(3, "0")}`,
        ruleId: "CONTRAST_REQUIRES_RENDERED_EVIDENCE",
        category: "contrast",
        severity: "INFORMATIONAL",
        status: "INCOMPLETE",
        route,
        viewport,
        target: {
          role: item.role,
          accessibleName: item.textSample || null,
          selector: item.selector,
          tagName: item.tagName,
        },
        expected: "Resolved solid contrast or composited pixel inspection over gradient/image",
        observed: `Background is ${item.backgroundType} (${item.reason}); requires rendered pixel inspection`,
        reproduction: [`Navigate to ${route}`, `Capture screenshot and sample pixels for ${item.selector || item.id}`],
        evidence: [],
        sourceLocations: [],
        criticalRequirement: false,
        recommendedCorrection: "Verify contrast via composited pixel sampling or add an opaque scrim behind text.",
      });
    }
  }

  for (const motionIssue of reducedMotion.issues || []) {
    issues.push({
      ...motionIssue,
      id: `motion-${String(issueIdx++).padStart(3, "0")}`,
    });
  }

  const ok =
    summary.violation === 0 &&
    summary.blocked === 0 &&
    contrast.wcagNormative.failedCount === 0 &&
    reducedMotion.status !== A11Y_RULE_STATUS.VIOLATION &&
    reducedMotion.status !== A11Y_RULE_STATUS.BLOCKED;

  return {
    ok,
    axeStatus,
    axeVersion,
    summary,
    rules,
    contrast,
    reducedMotion,
    issues,
  };
}
