/**
 * Objective copy hygiene linter for Formforge v6.0.0-alpha.5 (`ff verify`).
 *
 * - Detects Lorem ipsum, unresolved template expressions (`{{...}}`, `${...}`,
 *   `[INSERT ...]`, `TODO:` / `FIXME:`), empty interactive/CTA labels, and missing
 *   accessible button text.
 * - Supports non-English and RTL (`dir="rtl"`, full Unicode) copy cleanly.
 * - Avoids false positives on code/technical snippets (`<code>`, `<pre>`, `<kbd>`, `<samp>`).
 * - Never hardcodes subjective English marketing-phrase bans.
 * - Zero third-party dependencies; Node.js >=18.18.0 pure ESM.
 */

export const COPY_LINT_RULES = Object.freeze({
  COPY_LOREM_IPSUM: Object.freeze({
    id: "COPY_LOREM_IPSUM",
    name: "LoremIpsumPlaceholder",
    severity: "MAJOR",
    shortDescription: "Visible UI copy must not contain Lorem ipsum placeholder text.",
  }),
  COPY_UNRESOLVED_TEMPLATE: Object.freeze({
    id: "COPY_UNRESOLVED_TEMPLATE",
    name: "UnresolvedTemplateExpression",
    severity: "MAJOR",
    shortDescription: "Visible UI copy must not contain unresolved template expressions such as {{...}} or ${...}.",
  }),
  COPY_PLACEHOLDER_MARKER: Object.freeze({
    id: "COPY_PLACEHOLDER_MARKER",
    name: "PlaceholderMarker",
    severity: "MAJOR",
    shortDescription: "Visible UI copy must not contain unresolved [INSERT ...], [TBD], or TODO: markers.",
  }),
  COPY_EMPTY_CTA: Object.freeze({
    id: "COPY_EMPTY_CTA",
    name: "EmptyCtaLabel",
    severity: "MAJOR",
    shortDescription: "Interactive call-to-action controls must have visible or accessible text.",
  }),
  COPY_MISSING_ACCESSIBLE_LABEL: Object.freeze({
    id: "COPY_MISSING_ACCESSIBLE_LABEL",
    name: "MissingAccessibleControlLabel",
    severity: "MAJOR",
    shortDescription: "Interactive buttons and links must expose non-empty accessible text.",
  }),
});

const CODE_TAGS = new Set(["code", "pre", "kbd", "samp", "script", "style", "noscript", "template"]);
const INTERACTIVE_TAGS = new Set(["button", "a", "summary"]);
const INTERACTIVE_ROLES = new Set(["button", "link", "menuitem", "tab"]);

const LOREM_REGEX = /\blorem\s+ipsum\b|\bdolor\s+sit\s+amet\b|\bconsectetur\s+adipiscing\s+elit\b/giu;
const MUSTACHE_REGEX = /\{\{\s*[^{}]+\s*\}\}/g;
const INTERPOLATION_REGEX = /\$\{\s*[^{}]+\s*\}/g;
const BRACKET_PLACEHOLDER_REGEX = /\[\s*(?:INSERT|PLACEHOLDER|TBD|TODO|FIXME|YOUR\s+[^\]]*HERE)[^\]]*\]/giu;
const TODO_PREFIX_REGEX = /(?:^|[\s(])(?:TODO|FIXME|XXX)\s*:/gmu;

const HAS_LETTER_OR_DIGIT_REGEX = /[\p{L}\p{N}]/u;

/**
 * Strip non-visible or technical code blocks (`<pre>`, `<code>`, `<kbd>`, `<samp>`,
 * `<script>`, `<style>`, HTML comments) from an HTML string before copy scanning.
 *
 * @param {string} html
 * @returns {string}
 */
export function stripNonVisibleMarkup(html) {
  if (typeof html !== "string" || html.length === 0) return "";
  return html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|template|pre|code|kbd|samp)\b[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ");
}

/**
 * Normalize viewport object strictly to issue.schema.json properties.
 * @param {Record<string, any> | null | undefined} viewport
 */
function sanitizeViewport(viewport) {
  if (!viewport || typeof viewport !== "object") return null;
  const width = Number.isInteger(viewport.width) && viewport.width >= 1 ? viewport.width : null;
  const height = Number.isInteger(viewport.height) && viewport.height >= 1 ? viewport.height : null;
  if (!width || !height) return null;
  const out = { width, height };
  if (typeof viewport.deviceScaleFactor === "number" && Number.isFinite(viewport.deviceScaleFactor) && viewport.deviceScaleFactor >= 0.25) {
    out.deviceScaleFactor = viewport.deviceScaleFactor;
  }
  return out;
}

/**
 * Detect objective placeholder defects in plain visible text.
 *
 * @param {string} text
 * @param {{ allowTemplateSyntax?: boolean }} [options]
 * @returns {Array<{ ruleId: string, kind: string, match: string, index: number }>}
 */
export function detectCopyPlaceholders(text, options = {}) {
  if (typeof text !== "string" || text.trim().length === 0) return [];
  const allowTemplateSyntax = Boolean(options.allowTemplateSyntax);
  const hits = [];

  for (const m of text.matchAll(LOREM_REGEX)) {
    hits.push({
      ruleId: "COPY_LOREM_IPSUM",
      kind: "lorem-ipsum",
      match: m[0],
      index: m.index ?? 0,
    });
  }

  if (!allowTemplateSyntax) {
    for (const m of text.matchAll(MUSTACHE_REGEX)) {
      hits.push({
        ruleId: "COPY_UNRESOLVED_TEMPLATE",
        kind: "mustache-template",
        match: m[0],
        index: m.index ?? 0,
      });
    }
    for (const m of text.matchAll(INTERPOLATION_REGEX)) {
      hits.push({
        ruleId: "COPY_UNRESOLVED_TEMPLATE",
        kind: "template-interpolation",
        match: m[0],
        index: m.index ?? 0,
      });
    }
  }

  for (const m of text.matchAll(BRACKET_PLACEHOLDER_REGEX)) {
    hits.push({
      ruleId: "COPY_PLACEHOLDER_MARKER",
      kind: "bracket-placeholder",
      match: m[0],
      index: m.index ?? 0,
    });
  }

  for (const m of text.matchAll(TODO_PREFIX_REGEX)) {
    hits.push({
      ruleId: "COPY_PLACEHOLDER_MARKER",
      kind: "todo-marker",
      match: m[0].trim(),
      index: m.index ?? 0,
    });
  }

  return hits;
}

/**
 * Determine whether a control is interactive and visible enough to require accessible text.
 * @param {Record<string, any>} ctrl
 * @returns {boolean}
 */
function isVisibleInteractiveControl(ctrl) {
  if (!ctrl || typeof ctrl !== "object") return false;
  if (ctrl.visible === false || ctrl.hidden === true || ctrl.ariaHidden === true || ctrl.disabled === true) {
    return false;
  }
  const tag = typeof ctrl.tagName === "string" ? ctrl.tagName.toLowerCase() : "";
  const role = typeof ctrl.role === "string" ? ctrl.role.toLowerCase() : "";
  const type = typeof ctrl.type === "string" ? ctrl.type.toLowerCase() : "";
  if (tag === "input" && (type === "submit" || type === "button" || type === "reset")) {
    return true;
  }
  return INTERACTIVE_TAGS.has(tag) || INTERACTIVE_ROLES.has(role);
}

/**
 * Extract effective accessible label from a control observation.
 * Supports Unicode and RTL strings without penalty.
 * @param {Record<string, any>} ctrl
 * @returns {{ visibleText: string, accessibleName: string, effectiveLabel: string }}
 */
function extractControlLabels(ctrl) {
  const visibleText = typeof ctrl.text === "string" ? ctrl.text.trim() : "";
  const candidates = [
    ctrl.accessibleName,
    ctrl.ariaLabel,
    ctrl.title,
    ctrl.value,
    ctrl.imgAlt,
    visibleText,
  ];
  let accessibleName = "";
  for (const candidate of candidates) {
    if (typeof candidate === "string" && candidate.trim().length > 0) {
      accessibleName = candidate.trim();
      break;
    }
  }
  const effectiveLabel = accessibleName || visibleText;
  return { visibleText, accessibleName, effectiveLabel };
}

/**
 * Build a canonical issue.schema.json-compliant copy issue.
 */
function makeCopyIssue({
  index,
  ruleId,
  severity = "MAJOR",
  route,
  viewport,
  target = null,
  expected,
  observed,
  evidence = [],
  recommendedCorrection,
}) {
  return {
    id: `copy-${String(index).padStart(3, "0")}`,
    ruleId,
    category: "copy",
    severity,
    status: "CONFIRMED",
    route,
    viewport,
    target,
    expected,
    observed,
    reproduction: [`Inspect rendered copy on route ${route}`],
    evidence,
    sourceLocations: [],
    criticalRequirement: false,
    recommendedCorrection,
  };
}

/**
 * Lint rendered DOM text blocks and interactive controls for objective copy defects.
 *
 * @param {{
 *   route?: string,
 *   viewport?: { width: number, height: number, deviceScaleFactor?: number } | null,
 *   textBlocks?: Array<{ text: string, selector?: string, tagName?: string, insideCode?: boolean, dir?: string, lang?: string }>,
 *   bodyText?: string,
 *   html?: string,
 *   controls?: Array<Record<string, any>>,
 * }} [observation]
 * @param {{ allowTemplateSyntax?: boolean }} [options]
 * @returns {{
 *   ok: boolean,
 *   issues: Array<Record<string, any>>,
 *   counts: { total: number, placeholders: number, emptyLabels: number },
 *   checkedControls: number,
 *   checkedTextBlocks: number,
 * }}
 */
export function lintCopy(observation = {}, options = {}) {
  const route = typeof observation?.route === "string" && observation.route.trim() ? observation.route.trim() : "/";
  const viewport = sanitizeViewport(observation?.viewport);
  const issues = [];
  let issueIndex = 1;
  let placeholderCount = 0;
  let emptyLabelCount = 0;

  const blocks = [];
  if (Array.isArray(observation?.textBlocks)) {
    for (const block of observation.textBlocks) {
      if (!block || typeof block !== "object") continue;
      const tag = typeof block.tagName === "string" ? block.tagName.toLowerCase() : "";
      if (block.insideCode === true || block.isCodeBlock === true || CODE_TAGS.has(tag)) {
        continue;
      }
      if (typeof block.text === "string" && block.text.trim().length > 0) {
        blocks.push({
          text: block.text,
          selector: typeof block.selector === "string" ? block.selector : null,
          tagName: tag || null,
          dir: typeof block.dir === "string" ? block.dir : null,
          lang: typeof block.lang === "string" ? block.lang : null,
        });
      }
    }
  }

  if (typeof observation?.bodyText === "string" && observation.bodyText.trim().length > 0) {
    blocks.push({ text: observation.bodyText, selector: "body", tagName: "body", dir: null, lang: null });
  }

  if (typeof observation?.html === "string" && observation.html.trim().length > 0) {
    const visibleHtmlText = stripNonVisibleMarkup(observation.html);
    if (visibleHtmlText.trim().length > 0) {
      blocks.push({ text: visibleHtmlText, selector: "document", tagName: "html", dir: null, lang: null });
    }
  }

  const seenPlaceholderKeys = new Set();
  for (const block of blocks) {
    const hits = detectCopyPlaceholders(block.text, options);
    for (const hit of hits) {
      const dedupeKey = `${hit.ruleId}:${hit.match.toLowerCase()}:${block.selector || ""}`;
      if (seenPlaceholderKeys.has(dedupeKey)) continue;
      seenPlaceholderKeys.add(dedupeKey);

      placeholderCount += 1;
      const ruleInfo = COPY_LINT_RULES[hit.ruleId] || COPY_LINT_RULES.COPY_PLACEHOLDER_MARKER;
      issues.push(
        makeCopyIssue({
          index: issueIndex++,
          ruleId: hit.ruleId,
          severity: ruleInfo.severity,
          route,
          viewport,
          target: block.selector
            ? { role: null, accessibleName: null, selector: block.selector, tagName: block.tagName }
            : null,
          expected: "Grounded production UI copy without Lorem ipsum, unresolved template expressions, or placeholder markers",
          observed: `Detected ${hit.kind} placeholder "${hit.match}" in visible copy on route ${route}`,
          evidence: [{ kind: hit.kind, match: hit.match, dir: block.dir, lang: block.lang }],
          recommendedCorrection: `Replace "${hit.match}" with resolved, domain-appropriate UI copy.`,
        }),
      );
    }
  }

  const controls = Array.isArray(observation?.controls) ? observation.controls : [];
  let checkedControls = 0;
  for (const ctrl of controls) {
    if (!isVisibleInteractiveControl(ctrl)) continue;
    checkedControls += 1;

    const { visibleText, accessibleName, effectiveLabel } = extractControlLabels(ctrl);
    const hasMeaningfulLabel = effectiveLabel.length > 0 && HAS_LETTER_OR_DIGIT_REGEX.test(effectiveLabel);
    if (!hasMeaningfulLabel) {
      emptyLabelCount += 1;
      const isCta = Boolean(ctrl.isCTA) || (typeof ctrl.tagName === "string" && ctrl.tagName.toLowerCase() === "a");
      const ruleId = isCta ? "COPY_EMPTY_CTA" : "COPY_MISSING_ACCESSIBLE_LABEL";
      issues.push(
        makeCopyIssue({
          index: issueIndex++,
          ruleId,
          severity: "MAJOR",
          route,
          viewport,
          target: {
            role: typeof ctrl.role === "string" ? ctrl.role : (typeof ctrl.tagName === "string" ? ctrl.tagName.toLowerCase() : null),
            accessibleName: accessibleName || null,
            selector: typeof ctrl.selector === "string" ? ctrl.selector : null,
            tagName: typeof ctrl.tagName === "string" ? ctrl.tagName.toLowerCase() : null,
          },
          expected: "Visible interactive controls and CTAs must provide non-empty visible or accessible text",
          observed: `Interactive control (${ctrl.selector || ctrl.tagName || "control"}) has empty visible text ("${visibleText}") and no accessible label`,
          evidence: [{ visibleText, accessibleName: accessibleName || null, isCTA: isCta }],
          recommendedCorrection: "Provide descriptive visible label text or an explicit aria-label for icon-only controls.",
        }),
      );
    }
  }

  return {
    ok: issues.length === 0,
    issues,
    counts: {
      total: issues.length,
      placeholders: placeholderCount,
      emptyLabels: emptyLabelCount,
    },
    checkedControls,
    checkedTextBlocks: blocks.length,
  };
}
