/**
 * Formforge v6.0.0-alpha.5 — Rendered Fonts Verification via CDP.
 *
 * - Pure ESM, Node.js >=18.18.0 compatible (zero `import.meta.dirname`).
 * - Compares declared CSS `font-family` + `document.fonts` loaded statuses +
 *   CDP `DOM.enable` / `CSS.enable` / `CSS.getPlatformFontsForNode` actual rendered
 *   platform fonts for representative text nodes (`h1..h3`, `p`, `button`, `code`).
 * - Distinguishes `declared`, `loaded`, and `actuallyRendered` fonts.
 * - Detects `MISSING_REQUIRED_WEBFONT`, `UNEXPECTED_FALLBACK`,
 *   `INTENTIONAL_SYSTEM_FONT`, `GLYPH_FALLBACK`, and `UNVERIFIED_CDP_UNAVAILABLE`.
 * - Never fails intentional system stacks or multilingual/emoji glyph fallback.
 */

export const FONT_AUDIT_STATUS = Object.freeze({
  VERIFIED_WEBFONT: "VERIFIED_WEBFONT",
  INTENTIONAL_SYSTEM_FONT: "INTENTIONAL_SYSTEM_FONT",
  GLYPH_FALLBACK: "GLYPH_FALLBACK",
  MISSING_REQUIRED_WEBFONT: "MISSING_REQUIRED_WEBFONT",
  UNEXPECTED_FALLBACK: "UNEXPECTED_FALLBACK",
  UNVERIFIED_CDP_UNAVAILABLE: "UNVERIFIED_CDP_UNAVAILABLE",
});

const GENERIC_FONT_FAMILIES = new Set([
  "serif",
  "sans-serif",
  "monospace",
  "cursive",
  "fantasy",
  "system-ui",
  "ui-serif",
  "ui-sans-serif",
  "ui-monospace",
  "ui-rounded",
  "emoji",
  "math",
  "fangsong",
]);

const SYSTEM_FONT_FAMILIES = new Set([
  "-apple-system",
  "blinkmacsystemfont",
  "segoe ui",
  "roboto",
  "helvetica neue",
  "helvetica",
  "arial",
  "noto sans",
  "noto serif",
  "noto sans mono",
  "liberation sans",
  "liberation serif",
  "liberation mono",
  "ubuntu",
  "cantarell",
  "dejavu sans",
  "dejavu serif",
  "dejavu sans mono",
  "freesans",
  "freeserif",
  "freemono",
  "times new roman",
  "times",
  "georgia",
  "courier new",
  "courier",
  "sf pro",
  "sf pro text",
  "sf pro display",
  "sf mono",
  "new york",
  "menlo",
  "monaco",
  "consolas",
  "lucida grande",
  "tahoma",
  "verdana",
  "trebuchet ms",
  "garamond",
  "palatino",
  "apple color emoji",
  "segoe ui emoji",
  "noto color emoji",
]);

const DEFAULT_REPRESENTATIVE_TAGS = Object.freeze(["h1", "h2", "h3", "p", "button", "code"]);

/**
 * Normalize a font family name (trim whitespace and surrounding quotes, lowercase).
 * @param {string} name
 * @returns {string}
 */
export function normalizeFontName(name) {
  if (typeof name !== "string") return "";
  return name.trim().replace(/^['"]+|['"]+$/g, "").trim().toLowerCase();
}

/**
 * Parse a CSS `font-family` string into an ordered array of unquoted family names.
 * Handles quoted names with commas or spaces cleanly.
 *
 * @param {string} rawFontFamily
 * @returns {string[]}
 */
export function parseFontFamilyList(rawFontFamily) {
  if (typeof rawFontFamily !== "string" || rawFontFamily.trim().length === 0) {
    return [];
  }
  const result = [];
  let current = "";
  let quote = null;

  for (let i = 0; i < rawFontFamily.length; i += 1) {
    const ch = rawFontFamily[i];
    if (quote) {
      if (ch === quote && rawFontFamily[i - 1] !== "\\") {
        quote = null;
      } else {
        current += ch;
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === ",") {
      const cleaned = current.trim();
      if (cleaned) result.push(cleaned);
      current = "";
      continue;
    }
    current += ch;
  }
  const tail = current.trim();
  if (tail) result.push(tail);
  return result;
}

/**
 * Check whether a font family name is a generic CSS keyword or intentional OS/system font.
 * @param {string} familyName
 * @returns {boolean}
 */
export function isIntentionalSystemOrGenericFont(familyName) {
  const norm = normalizeFontName(familyName);
  if (!norm) return false;
  return GENERIC_FONT_FAMILIES.has(norm) || SYSTEM_FONT_FAMILIES.has(norm);
}

/**
 * Detect whether a text sample consists exclusively of non-Latin scripts, emoji, or symbols
 * (e.g. CJK, Arabic, Devanagari, Cyrillic, Emoji) that legitimately trigger multilingual glyph fallback
 * on Latin-subset webfonts.
 *
 * @param {string} text
 * @returns {boolean}
 */
function hasOnlyNonBasicLatinText(text) {
  if (typeof text !== "string") return false;
  const nonWs = text.replace(/\s+/g, "");
  if (nonWs.length === 0) return false;
  return !/[A-Za-z0-9]/.test(nonWs) && /[^\u0000-\u024F]/.test(nonWs);
}

function hasMultilingualOrSymbolChars(text) {
  if (typeof text !== "string") return false;
  return /[^\u0000-\u024F]/.test(text);
}

function fontMatchesFamily(platformFontFamily, targetFamily) {
  const a = normalizeFontName(platformFontFamily);
  const b = normalizeFontName(targetFamily);
  if (!a || !b) return false;
  if (a === b) return true;
  // Handle PostScript / weight-suffixed platform names (e.g. "Inter Regular" or "Fraunces 72pt")
  return a.startsWith(`${b} `) || a.startsWith(`${b}-`);
}

/**
 * Classify a single representative node's font declaration vs `document.fonts` vs CDP platform fonts.
 *
 * @param {{
 *   tagName: string,
 *   selector: string,
 *   textSample?: string,
 *   declaredFontFamily: string,
 *   documentFonts?: Array<{ family: string, status: string, weight?: string, style?: string }>,
 *   platformFonts?: Array<{ familyName: string, isCustomFont?: boolean, glyphCount?: number }> | null,
 *   cdpAvailable: boolean,
 *   requiredFonts?: string[],
 * }} input
 */
export function classifyNodeFontAudit(input) {
  const declaredStack = parseFontFamilyList(input.declaredFontFamily);
  const primaryDeclared = declaredStack[0] || null;
  const requiredSet = new Set(
    (Array.isArray(input.requiredFonts) ? input.requiredFonts : []).map(normalizeFontName).filter(Boolean),
  );

  const docFonts = Array.isArray(input.documentFonts) ? input.documentFonts : [];
  const primaryDocFonts = primaryDeclared
    ? docFonts.filter((f) => normalizeFontName(f?.family) === normalizeFontName(primaryDeclared))
    : [];

  const loadedFamilies = docFonts
    .filter((f) => f?.status === "loaded")
    .map((f) => f.family);
  const failedDocFont = primaryDocFonts.find((f) => f?.status === "error");
  const unloadedDocFont = primaryDocFonts.find((f) => f?.status === "unloaded" || f?.status === "loading");
  const primaryLoadedInDocFonts = primaryDocFonts.some((f) => f?.status === "loaded");

  const declaredSummary = {
    raw: input.declaredFontFamily || "",
    primary: primaryDeclared,
    stack: declaredStack,
  };

  const loadedSummary = {
    primaryStatus: primaryLoadedInDocFonts
      ? "loaded"
      : failedDocFont
        ? "error"
        : unloadedDocFont
          ? unloadedDocFont.status
          : "not-in-document-fonts",
    matchingEntries: primaryDocFonts,
    allLoadedFamilies: [...new Set(loadedFamilies)],
  };

  const primaryIsSystem =
    primaryDeclared !== null &&
    isIntentionalSystemOrGenericFont(primaryDeclared) &&
    !requiredSet.has(normalizeFontName(primaryDeclared));

  // If CDP is unavailable, we cannot verify rendered platform fonts.
  // However, if document.fonts already explicitly reports an error for a required webfont, surface it honestly.
  if (!input.cdpAvailable || !Array.isArray(input.platformFonts)) {
    if (failedDocFont) {
      return {
        tagName: input.tagName,
        selector: input.selector,
        textSample: input.textSample || "",
        declared: declaredSummary,
        loaded: loadedSummary,
        actuallyRendered: null,
        classification: FONT_AUDIT_STATUS.MISSING_REQUIRED_WEBFONT,
        ok: false,
        reason: `Primary declared webfont "${primaryDeclared}" failed to load in document.fonts (status: error); CDP platform font check unavailable.`,
      };
    }

    if (primaryIsSystem) {
      return {
        tagName: input.tagName,
        selector: input.selector,
        textSample: input.textSample || "",
        declared: declaredSummary,
        loaded: loadedSummary,
        actuallyRendered: null,
        classification: FONT_AUDIT_STATUS.INTENTIONAL_SYSTEM_FONT,
        ok: true,
        reason: `Declared font stack "${primaryDeclared}" is an intentional system/generic font (CDP unavailable).`,
      };
    }

    return {
      tagName: input.tagName,
      selector: input.selector,
      textSample: input.textSample || "",
      declared: declaredSummary,
      loaded: loadedSummary,
      actuallyRendered: null,
      classification: FONT_AUDIT_STATUS.UNVERIFIED_CDP_UNAVAILABLE,
      ok: true,
      verified: false,
      reason: "CDP CSS.getPlatformFontsForNode is unavailable in this backend; rendered platform fonts unverified.",
    };
  }

  const actuallyRendered = input.platformFonts.map((pf) => ({
    familyName: String(pf?.familyName || ""),
    isCustomFont: Boolean(pf?.isCustomFont),
    glyphCount: typeof pf?.glyphCount === "number" ? pf.glyphCount : null,
  }));

  if (primaryIsSystem) {
    return {
      tagName: input.tagName,
      selector: input.selector,
      textSample: input.textSample || "",
      declared: declaredSummary,
      loaded: loadedSummary,
      actuallyRendered,
      classification: FONT_AUDIT_STATUS.INTENTIONAL_SYSTEM_FONT,
      ok: true,
      verified: true,
      reason: `Declared primary font "${primaryDeclared}" is an intentional system or generic font stack.`,
    };
  }

  if (!primaryDeclared) {
    return {
      tagName: input.tagName,
      selector: input.selector,
      textSample: input.textSample || "",
      declared: declaredSummary,
      loaded: loadedSummary,
      actuallyRendered,
      classification: FONT_AUDIT_STATUS.INTENTIONAL_SYSTEM_FONT,
      ok: true,
      verified: true,
      reason: "No explicit custom font declared; browser default system font used.",
    };
  }

  const primaryRendered = actuallyRendered.some(
    (pf) => fontMatchesFamily(pf.familyName, primaryDeclared) && (pf.glyphCount === null || pf.glyphCount > 0),
  );

  if (primaryRendered) {
    const secondaryFonts = actuallyRendered.filter(
      (pf) => !fontMatchesFamily(pf.familyName, primaryDeclared) && (pf.glyphCount === null || pf.glyphCount > 0),
    );
    if (secondaryFonts.length > 0) {
      return {
        tagName: input.tagName,
        selector: input.selector,
        textSample: input.textSample || "",
        declared: declaredSummary,
        loaded: loadedSummary,
        actuallyRendered,
        classification: FONT_AUDIT_STATUS.GLYPH_FALLBACK,
        ok: true,
        verified: true,
        reason: `Primary webfont "${primaryDeclared}" rendered alongside fallback glyph font(s): ${secondaryFonts
          .map((f) => f.familyName)
          .join(", ")}.`,
      };
    }

    return {
      tagName: input.tagName,
      selector: input.selector,
      textSample: input.textSample || "",
      declared: declaredSummary,
      loaded: loadedSummary,
      actuallyRendered,
      classification: FONT_AUDIT_STATUS.VERIFIED_WEBFONT,
      ok: true,
      verified: true,
      reason: `Primary webfont "${primaryDeclared}" loaded and verified as rendered platform font.`,
    };
  }

  // Primary webfont did NOT appear in rendered platform fonts.
  // Check whether this is strictly a multilingual/emoji text node legitimately falling back.
  if (
    primaryLoadedInDocFonts &&
    hasOnlyNonBasicLatinText(input.textSample || "") &&
    actuallyRendered.length > 0
  ) {
    return {
      tagName: input.tagName,
      selector: input.selector,
      textSample: input.textSample || "",
      declared: declaredSummary,
      loaded: loadedSummary,
      actuallyRendered,
      classification: FONT_AUDIT_STATUS.GLYPH_FALLBACK,
      ok: true,
      verified: true,
      reason: `Webfont "${primaryDeclared}" is loaded; non-Latin/emoji text legitimately rendered via glyph fallback (${actuallyRendered
        .map((f) => f.familyName)
        .join(", ")}).`,
    };
  }

  const isRequiredWebfont =
    Boolean(failedDocFont) ||
    Boolean(unloadedDocFont) ||
    requiredSet.has(normalizeFontName(primaryDeclared));

  const renderedNames = actuallyRendered.map((f) => f.familyName).filter(Boolean).join(", ") || "none";
  const multilingualHint = hasMultilingualOrSymbolChars(input.textSample || "")
    ? " (text also contains non-Latin/symbol characters)"
    : "";

  if (isRequiredWebfont) {
    return {
      tagName: input.tagName,
      selector: input.selector,
      textSample: input.textSample || "",
      declared: declaredSummary,
      loaded: loadedSummary,
      actuallyRendered,
      classification: FONT_AUDIT_STATUS.MISSING_REQUIRED_WEBFONT,
      ok: false,
      verified: true,
      reason: `Required webfont "${primaryDeclared}" did not render (document.fonts: ${loadedSummary.primaryStatus}; rendered: ${renderedNames})${multilingualHint}.`,
    };
  }

  return {
    tagName: input.tagName,
    selector: input.selector,
    textSample: input.textSample || "",
    declared: declaredSummary,
    loaded: loadedSummary,
    actuallyRendered,
    classification: FONT_AUDIT_STATUS.UNEXPECTED_FALLBACK,
    ok: false,
    verified: true,
    reason: `Declared webfont "${primaryDeclared}" fell back unexpectedly to [${renderedNames}] (document.fonts: ${loadedSummary.primaryStatus})${multilingualHint}.`,
  };
}

/**
 * Browser-side collector for representative text nodes and `document.fonts` status.
 * Pure read-only DOM query; does not mutate the DOM.
 */
function collectFontProbeNodes(tags) {
  const isVisible = (el) => {
    if (!el || el.nodeType !== 1) return false;
    const cs = window.getComputedStyle(el);
    if (cs.display === "none" || cs.visibility === "hidden") return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  };

  const buildUniqueSelector = (el) => {
    if (!el || el.nodeType !== 1) return "";
    if (el.id) {
      return `#${typeof CSS !== "undefined" && CSS.escape ? CSS.escape(el.id) : el.id}`;
    }
    const parts = [];
    let cur = el;
    while (cur && cur.nodeType === 1 && cur.tagName !== "HTML") {
      const tag = cur.tagName.toLowerCase();
      const parent = cur.parentElement;
      if (!parent) {
        parts.unshift(tag);
        break;
      }
      const sameTagSiblings = Array.from(parent.children).filter((c) => c.tagName === cur.tagName);
      if (sameTagSiblings.length === 1) {
        parts.unshift(tag);
      } else {
        const idx = sameTagSiblings.indexOf(cur) + 1;
        parts.unshift(`${tag}:nth-of-type(${idx})`);
      }
      cur = parent;
    }
    return parts.join(" > ");
  };

  const nodes = [];
  for (const tag of tags) {
    const candidates = Array.from(document.querySelectorAll(tag));
    for (const el of candidates) {
      if (!isVisible(el)) continue;
      const text = (el.innerText || el.textContent || "").trim();
      if (!text) continue;
      const cs = window.getComputedStyle(el);
      nodes.push({
        tagName: tag,
        selector: buildUniqueSelector(el),
        textSample: text.slice(0, 80),
        declaredFontFamily: cs.fontFamily || "",
        fontWeight: cs.fontWeight || "400",
        fontStyle: cs.fontStyle || "normal",
        fontSize: cs.fontSize || "",
      });
      break;
    }
  }

  const documentFonts = [];
  if (document.fonts && typeof document.fonts[Symbol.iterator] === "function") {
    for (const fontFace of document.fonts) {
      documentFonts.push({
        family: fontFace.family,
        status: fontFace.status,
        weight: fontFace.weight,
        style: fontFace.style,
        unicodeRange: fontFace.unicodeRange,
      });
    }
  }

  return {
    nodes,
    documentFonts,
  };
}

function isCdpErrorOrUnsupported(resp) {
  if (resp === null || resp === undefined) return true;
  if (typeof resp === "object" && resp.supported === false) return true;
  return false;
}

/**
 * Run rendered font verification on a page handle using DOM styles, `document.fonts`,
 * and CDP `CSS.enable` / `CSS.getPlatformFontsForNode`.
 *
 * @param {{
 *   evaluate: (fn: Function, arg?: unknown) => Promise<any>,
 *   sendCdp?: (method: string, params?: Record<string, unknown>) => Promise<any>,
 * }} pageHandle
 * @param {{
 *   route?: string,
 *   viewport?: { width: number, height: number, deviceScaleFactor?: number } | null,
 *   tags?: string[],
 *   requiredFonts?: string[],
 * }} [options]
 */
export async function verifyRenderedFonts(pageHandle, options = {}) {
  const route = options.route || "/";
  const viewport = options.viewport ?? null;
  const tags =
    Array.isArray(options.tags) && options.tags.length > 0 ? options.tags : [...DEFAULT_REPRESENTATIVE_TAGS];
  const requiredFonts = Array.isArray(options.requiredFonts) ? options.requiredFonts : [];

  const collected =
    pageHandle && typeof pageHandle.evaluate === "function"
      ? (await pageHandle.evaluate(collectFontProbeNodes, tags)) || { nodes: [], documentFonts: [] }
      : { nodes: [], documentFonts: [] };

  const probeNodes = Array.isArray(collected.nodes) ? collected.nodes : [];
  const documentFonts = Array.isArray(collected.documentFonts) ? collected.documentFonts : [];

  let cdpAvailable = false;
  let rootNodeId = null;

  if (pageHandle && typeof pageHandle.sendCdp === "function") {
    try {
      const domEnable = await pageHandle.sendCdp("DOM.enable", {});
      const cssEnable = await pageHandle.sendCdp("CSS.enable", {});
      if (!isCdpErrorOrUnsupported(domEnable) && !isCdpErrorOrUnsupported(cssEnable)) {
        const docResp = await pageHandle.sendCdp("DOM.getDocument", { depth: 0 });
        if (docResp && docResp.root && typeof docResp.root.nodeId === "number") {
          rootNodeId = docResp.root.nodeId;
          cdpAvailable = true;
        }
      }
    } catch {
      cdpAvailable = false;
    }
  }

  const nodeResults = [];
  for (const node of probeNodes) {
    let platformFonts = null;
    let nodeCdpOk = false;

    if (cdpAvailable && rootNodeId !== null) {
      try {
        let qResp = await pageHandle.sendCdp("DOM.querySelector", {
          nodeId: rootNodeId,
          selector: node.selector,
        });
        if (!qResp || !qResp.nodeId) {
          qResp = await pageHandle.sendCdp("DOM.querySelector", {
            nodeId: rootNodeId,
            selector: node.tagName,
          });
        }
        if (qResp && typeof qResp.nodeId === "number" && qResp.nodeId > 0) {
          const pfResp = await pageHandle.sendCdp("CSS.getPlatformFontsForNode", {
            nodeId: qResp.nodeId,
          });
          if (pfResp && Array.isArray(pfResp.fonts)) {
            platformFonts = pfResp.fonts;
            nodeCdpOk = true;
          }
        }
      } catch {
        nodeCdpOk = false;
      }
    }

    const classified = classifyNodeFontAudit({
      tagName: node.tagName,
      selector: node.selector,
      textSample: node.textSample,
      declaredFontFamily: node.declaredFontFamily,
      documentFonts,
      platformFonts,
      cdpAvailable: cdpAvailable && nodeCdpOk,
      requiredFonts,
    });
    nodeResults.push(classified);
  }

  const counts = {
    VERIFIED_WEBFONT: 0,
    INTENTIONAL_SYSTEM_FONT: 0,
    GLYPH_FALLBACK: 0,
    MISSING_REQUIRED_WEBFONT: 0,
    UNEXPECTED_FALLBACK: 0,
    UNVERIFIED_CDP_UNAVAILABLE: 0,
  };

  for (const r of nodeResults) {
    if (Object.prototype.hasOwnProperty.call(counts, r.classification)) {
      counts[r.classification] += 1;
    }
  }

  const issues = [];
  let issueIdx = 1;

  for (const r of nodeResults) {
    if (r.classification === FONT_AUDIT_STATUS.MISSING_REQUIRED_WEBFONT) {
      issues.push({
        id: `fonts-${String(issueIdx++).padStart(3, "0")}`,
        ruleId: "MISSING_REQUIRED_WEBFONT",
        category: "fonts",
        severity: "MAJOR",
        status: "CONFIRMED",
        route,
        viewport,
        target: {
          role: null,
          accessibleName: null,
          selector: r.selector,
          tagName: r.tagName,
        },
        expected: `Declared webfont "${r.declared.primary}" is loaded and rendered via platform fonts`,
        observed: r.reason,
        reproduction: [`Navigate to ${route}`, `Inspect font rendering on ${r.selector}`],
        evidence: [],
        sourceLocations: [],
        criticalRequirement: true,
        recommendedCorrection: `Ensure @font-face / font asset for "${r.declared.primary}" resolves locally with valid WOFF2 bytes and matching weight/subset.`,
      });
    } else if (r.classification === FONT_AUDIT_STATUS.UNEXPECTED_FALLBACK) {
      issues.push({
        id: `fonts-${String(issueIdx++).padStart(3, "0")}`,
        ruleId: "UNEXPECTED_FALLBACK",
        category: "fonts",
        severity: "MAJOR",
        status: "CONFIRMED",
        route,
        viewport,
        target: {
          role: null,
          accessibleName: null,
          selector: r.selector,
          tagName: r.tagName,
        },
        expected: `Declared font "${r.declared.primary}" renders on ${r.tagName}`,
        observed: r.reason,
        reproduction: [`Navigate to ${route}`, `Inspect computed and platform fonts on ${r.selector}`],
        evidence: [],
        sourceLocations: [],
        criticalRequirement: false,
        recommendedCorrection: `Load "${r.declared.primary}" via @font-face or update font-family stack to an intentional system/loaded font.`,
      });
    }
  }

  if (!cdpAvailable && probeNodes.length > 0 && counts.UNVERIFIED_CDP_UNAVAILABLE > 0) {
    issues.push({
      id: `fonts-${String(issueIdx++).padStart(3, "0")}`,
      ruleId: "UNVERIFIED_CDP_UNAVAILABLE",
      category: "fonts",
      severity: "INFORMATIONAL",
      status: "UNVERIFIED",
      route,
      viewport,
      target: null,
      expected: "CDP CSS.getPlatformFontsForNode available to verify rendered platform fonts",
      observed: "CDP unavailable; inspected declared font-family and document.fonts only",
      reproduction: [`Run ff verify with a CDP-capable Chromium session on ${route}`],
      evidence: [],
      sourceLocations: [],
      criticalRequirement: false,
      recommendedCorrection: "Run verification with live CDP Chromium target to verify platform font glyphs.",
    });
  }

  const hasFailure =
    counts.MISSING_REQUIRED_WEBFONT > 0 || counts.UNEXPECTED_FALLBACK > 0;

  return {
    ok: !hasFailure,
    cdpAvailable,
    status: !cdpAvailable && counts.UNVERIFIED_CDP_UNAVAILABLE > 0
      ? FONT_AUDIT_STATUS.UNVERIFIED_CDP_UNAVAILABLE
      : hasFailure
        ? counts.MISSING_REQUIRED_WEBFONT > 0
          ? FONT_AUDIT_STATUS.MISSING_REQUIRED_WEBFONT
          : FONT_AUDIT_STATUS.UNEXPECTED_FALLBACK
        : counts.GLYPH_FALLBACK > 0
          ? FONT_AUDIT_STATUS.GLYPH_FALLBACK
          : counts.VERIFIED_WEBFONT > 0
            ? FONT_AUDIT_STATUS.VERIFIED_WEBFONT
            : FONT_AUDIT_STATUS.INTENTIONAL_SYSTEM_FONT,
    summary: {
      nodeCount: nodeResults.length,
      ...counts,
    },
    declaredFamilies: [...new Set(nodeResults.map((r) => r.declared.primary).filter(Boolean))],
    loadedFonts: documentFonts,
    actuallyRenderedFamilies: [
      ...new Set(
        nodeResults
          .flatMap((r) => (Array.isArray(r.actuallyRendered) ? r.actuallyRendered : []))
          .map((f) => f.familyName)
          .filter(Boolean),
      ),
    ],
    nodes: nodeResults,
    issues,
  };
}
