/**
 * Formforge v6.0.0-alpha.5 Functional Probe v3, Route Coverage & Responsive Matrix.
 *
 * Implements:
 * - Control discovery & 8-state eligibility classification (never clicks destructive/payment actions)
 * - TC-01 Cosmetic no-op filter (classes, animations, unrelated DOM, analytics, non-ARIA data-* filtered unless explicitly predicated)
 * - TC-02 Polling expected-state waiters (default 2500ms, [50..30000], early-exit, ZERO fixed 400ms sleeps)
 * - TC-03 Priority-ranked route discovery (removes hard 4-route cap; default maxRoutes=8; untestedRoutes + untestedCriticalRequirements)
 * - Overlay/portal focus & Escape dismissal, safe-data form validation/error-recovery, keyboard navigation + visible focus
 * - Responsive viewport matrix ([320,390,768,1440] baseline; +[360,1024,1920] fullMatrix) with overflow/clipping/overlap/occlusion & PNG evidence
 *
 * Pure ESM (Node >=18.18.0), zero third-party dependencies, zero import.meta.dirname, zero eager browser imports.
 */
import path from "node:path";
import { badArgs, FormforgeError, EXIT_CODES } from "../core/errors.mjs";
import { POLICY_ROOT, getRuntimePaths, routeSlug } from "../core/paths.mjs";
import { ensureDir, readJson } from "../core/io.mjs";
import { validateSchema } from "../core/schema.mjs";

export const TRANSITION_STATUSES = Object.freeze({
  VERIFIED_TRANSITION: "VERIFIED_TRANSITION",
  COSMETIC_CHANGE_ONLY: "COSMETIC_CHANGE_ONLY",
  NO_EXPECTED_TRANSITION: "NO_EXPECTED_TRANSITION",
  AMBIGUOUS_TRANSITION: "AMBIGUOUS_TRANSITION",
  TIMEOUT: "TIMEOUT",
  UNSUPPORTED: "UNSUPPORTED",
});

export const ELIGIBILITY_CLASSES = Object.freeze({
  SAFE: "safe",
  DISABLED: "disabled",
  HIDDEN: "hidden",
  DECORATIVE: "decorative",
  EXTERNAL: "external",
  DESTRUCTIVE: "destructive",
  AUTH_REQUIRED: "auth-required",
  ALREADY_SELECTED_IDEMPOTENT: "already-selected-idempotent",
});

export const SKIP_ROUTE_REASONS = Object.freeze({
  TEMPLATE_DUPLICATE: "TEMPLATE_DUPLICATE",
  BUDGET_CAP: "BUDGET_CAP",
});

const INTERACTIVE_ROLES = new Set([
  "button",
  "tab",
  "menuitem",
  "menuitemcheckbox",
  "menuitemradio",
  "switch",
  "checkbox",
  "radio",
  "combobox",
  "link",
  "option",
]);

const DEFAULT_DESTRUCTIVE_PATTERNS = Object.freeze([
  "delete",
  "remove account",
  "destroy",
  "purge",
  "pay now",
  "place order",
  "checkout",
  "complete purchase",
  "send payment",
  "unsubscribe permanently",
]);

const AUTH_GATE_PATTERNS = Object.freeze([
  "login required",
  "sign in required",
  "authentication required",
  "requires authentication",
  "members only",
  "sign in to continue",
  "log in to continue",
]);

const ANALYTICS_URL_PATTERNS = Object.freeze([
  /analytics/i,
  /telemetry/i,
  /gtag\/js/i,
  /google-analytics/i,
  /googletagmanager/i,
  /segment\.(com|io)/i,
  /mixpanel/i,
  /plausible\.io/i,
  /posthog/i,
  /\/collect(\?|$)/i,
  /\/beacon(\?|$)/i,
  /\/track(\?|$)/i,
]);

const CRITICAL_ROUTE_KEYWORDS = new Set([
  "dashboard",
  "app",
  "workspace",
  "settings",
  "account",
  "profile",
  "search",
  "admin",
  "editor",
  "projects",
  "tasks",
  "orders",
  "users",
  "reports",
  "analytics",
  "forms",
  "login",
  "signin",
  "signup",
  "register",
  "onboarding",
]);

const TRANSACTIONAL_ROUTE_KEYWORDS = new Set([
  "pricing",
  "plans",
  "cart",
  "checkout",
  "billing",
  "subscribe",
  "subscription",
  "payment",
  "booking",
  "book",
  "quote",
  "contact",
  "trial",
  "upgrade",
]);

let cachedPolicy = null;

/**
 * Load and cache verification policy from assets/policy/quality-gates.json.
 * @returns {Record<string, any>}
 */
export function loadVerifyPolicy() {
  if (!cachedPolicy) {
    cachedPolicy = readJson(path.join(POLICY_ROOT, "quality-gates.json"));
  }
  return cachedPolicy;
}

/**
 * Validate settle timeout against policy bounds [50..30000].
 * @param {unknown} value
 * @returns {number}
 */
export function validateSettleTimeoutMs(value) {
  const policy = loadVerifyPolicy();
  const min = policy?.probe?.minSettleTimeoutMs ?? 50;
  const max = policy?.probe?.maxSettleTimeoutMs ?? 30000;
  const def = policy?.probe?.defaultSettleTimeoutMs ?? 2500;
  if (value === undefined || value === null) return def;
  const num = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
  if (typeof num !== "number" || !Number.isFinite(num) || num < min || num > max) {
    throw badArgs(`settleTimeoutMs must be a finite number between ${min} and ${max}`, {
      flag: "--settle-timeout-ms",
      expected: `${min}..${max}`,
      received: value,
    });
  }
  return Math.round(num);
}

/**
 * Validate maxRoutes against policy bounds [1..64].
 * @param {unknown} value
 * @returns {number}
 */
export function validateMaxRoutes(value) {
  const policy = loadVerifyPolicy();
  const def = policy?.probe?.defaultMaxRoutes ?? 8;
  const max = policy?.probe?.maxAllowableRoutes ?? 64;
  if (value === undefined || value === null) return def;
  const num = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
  if (typeof num !== "number" || !Number.isInteger(num) || num < 1 || num > max) {
    throw badArgs(`maxRoutes must be an integer between 1 and ${max}`, {
      flag: "--max-routes",
      expected: `1..${max}`,
      received: value,
    });
  }
  return num;
}

/**
 * Delay helper using Promise + setTimeout (never used for fixed 400ms sleeps).
 * @param {number} ms
 * @returns {Promise<void>}
 */
function sleepTick(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Build and validate a verification issue conforming to assets/schemas/issue.schema.json.
 * @param {Record<string, any>} fields
 * @returns {Record<string, any>}
 */
export function createVerificationIssue(fields) {
  const viewport = fields.viewport
    ? {
        width: Math.max(1, Math.round(fields.viewport.width)),
        height: Math.max(1, Math.round(fields.viewport.height)),
        deviceScaleFactor:
          typeof fields.viewport.deviceScaleFactor === "number" &&
          Number.isFinite(fields.viewport.deviceScaleFactor) &&
          fields.viewport.deviceScaleFactor >= 0.25
            ? fields.viewport.deviceScaleFactor
            : 1,
      }
    : null;

  const rawId = String(fields.id || `issue-${Date.now()}`)
    .replace(/[^a-zA-Z0-9._-]/g, "-")
    .replace(/^[^a-zA-Z0-9]+/, "i");

  const issue = {
    id: rawId || `issue-${Date.now()}`,
    ruleId: String(fields.ruleId || "FUNCTIONAL_CHECK_FAILED").replace(/[^A-Za-z0-9._-]/g, "_"),
    category: fields.category || "functional",
    severity: fields.severity || "MAJOR",
    status: fields.status || "CONFIRMED",
    route: typeof fields.route === "string" && fields.route.trim() ? fields.route.trim() : "/",
    viewport,
    target: fields.target ?? null,
    expected:
      typeof fields.expected === "string" && fields.expected.trim()
        ? fields.expected.trim()
        : "Expected state transition",
    observed:
      typeof fields.observed === "string" && fields.observed.trim()
        ? fields.observed.trim()
        : "Observed unexpected state",
    reproduction: Array.isArray(fields.reproduction) ? fields.reproduction.map(String) : [],
    evidence: Array.isArray(fields.evidence) ? fields.evidence : [],
    sourceLocations: Array.isArray(fields.sourceLocations) ? fields.sourceLocations : [],
    criticalRequirement: Boolean(fields.criticalRequirement),
    recommendedCorrection:
      fields.recommendedCorrection === undefined ? null : fields.recommendedCorrection,
  };

  const check = validateSchema("issue", issue);
  if (!check.valid) {
    throw new FormforgeError(
      `Generated invalid verification issue: ${check.errors.map((e) => e.message).join("; ")}`,
      "INTERNAL_ERROR",
      EXIT_CODES.INTERNAL_ERROR,
      { errors: check.errors, issue },
    );
  }
  return issue;
}

/**
 * Determine whether an href points to an external origin or non-app URI scheme.
 * @param {string | null | undefined} href
 * @param {string | null | undefined} baseUrl
 * @returns {boolean}
 */
function isExternalHref(href, baseUrl = null) {
  if (typeof href !== "string") return false;
  const trimmed = href.trim();
  if (!trimmed || trimmed.startsWith("#") || trimmed.startsWith("/") || trimmed.startsWith("./") || trimmed.startsWith("../")) {
    return false;
  }
  if (/^(mailto|tel|sms|javascript):/i.test(trimmed)) {
    return !/^javascript:/i.test(trimmed);
  }
  if (/^https?:\/\//i.test(trimmed)) {
    if (!baseUrl) return true;
    try {
      const targetOrigin = new URL(trimmed).origin;
      const baseOrigin = new URL(baseUrl).origin;
      return targetOrigin !== baseOrigin;
    } catch {
      return true;
    }
  }
  return false;
}

/**
 * Check if a candidate text/label matches any pattern in a list with boundary awareness.
 * @param {string} haystack
 * @param {string[]} patterns
 * @returns {string | null}
 */
function matchPattern(haystack, patterns) {
  if (!haystack) return null;
  const normalized = haystack.toLowerCase().replace(/\s+/g, " ").trim();
  for (const pattern of patterns) {
    const p = String(pattern || "").toLowerCase().trim();
    if (!p) continue;
    const escaped = p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
    const re = new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, "i");
    if (re.test(normalized)) {
      return pattern;
    }
  }
  return null;
}

/**
 * Classify a discovered interactive control into one of the 8 eligibility states.
 *
 * @param {Record<string, any>} control
 * @param {{ baseUrl?: string | null, currentRoute?: string | null, destructivePatterns?: string[] }} [options]
 * @returns {{ eligible: boolean, classification: string, reason: string, matchedPattern?: string | null }}
 */
export function classifyControlEligibility(control, options = {}) {
  if (!control || typeof control !== "object") {
    return {
      eligible: false,
      classification: ELIGIBILITY_CLASSES.HIDDEN,
      reason: "Missing control descriptor",
    };
  }

  const policy = loadVerifyPolicy();
  const destructivePatterns = Array.isArray(options.destructivePatterns)
    ? options.destructivePatterns
    : policy?.probe?.destructiveTextPatterns ?? DEFAULT_DESTRUCTIVE_PATTERNS;

  const role = String(control.role || "").toLowerCase();
  const tagName = String(control.tagName || "").toLowerCase();
  const inputType = String(control.type || "").toLowerCase();
  const ariaDisabled = String(control.ariaDisabled ?? "").toLowerCase();
  const ariaHidden = String(control.ariaHidden ?? "").toLowerCase();

  if (control.disabled === true || ariaDisabled === "true") {
    return {
      eligible: false,
      classification: ELIGIBILITY_CLASSES.DISABLED,
      reason: "Control is disabled via disabled attribute or aria-disabled='true'",
    };
  }

  if (
    control.hidden === true ||
    control.visible === false ||
    (tagName === "input" && inputType === "hidden")
  ) {
    return {
      eligible: false,
      classification: ELIGIBILITY_CLASSES.HIDDEN,
      reason: "Control is hidden or has zero rendered bounding box",
    };
  }

  if (
    control.decorative === true ||
    role === "presentation" ||
    role === "none" ||
    ariaHidden === "true" ||
    control.dataDecorative === "true"
  ) {
    return {
      eligible: false,
      classification: ELIGIBILITY_CLASSES.DECORATIVE,
      reason: "Control is decorative (presentation/none/aria-hidden)",
    };
  }

  const combinedText = [
    control.accessibleName,
    control.text,
    control.ariaLabel,
    control.title,
    control.name,
    control.id,
    control.dataAction,
  ]
    .filter((v) => typeof v === "string" && v.trim())
    .join(" ");

  const matchedDestructive =
    control.destructive === true || control.dataDestructive === "true"
      ? "explicit-destructive"
      : matchPattern(combinedText, destructivePatterns);

  if (matchedDestructive) {
    return {
      eligible: false,
      classification: ELIGIBILITY_CLASSES.DESTRUCTIVE,
      reason: `Control matches destructive/payment safety policy (${matchedDestructive})`,
      matchedPattern: matchedDestructive,
    };
  }

  if (
    control.external === true ||
    control.rel === "external" ||
    isExternalHref(control.href, options.baseUrl ?? control.origin ?? null)
  ) {
    return {
      eligible: false,
      classification: ELIGIBILITY_CLASSES.EXTERNAL,
      reason: `Control navigates to external destination (${control.href || "external"})`,
    };
  }

  const matchedAuth =
    control.authRequired === true ||
    control.requiresAuth === true ||
    control.dataAuthRequired === "true" ||
    control.dataRequiresAuth === "true"
      ? "explicit-auth-required"
      : matchPattern(combinedText, AUTH_GATE_PATTERNS);

  if (matchedAuth) {
    return {
      eligible: false,
      classification: ELIGIBILITY_CLASSES.AUTH_REQUIRED,
      reason: `Control requires prior authentication (${matchedAuth})`,
      matchedPattern: matchedAuth,
    };
  }

  const ariaSelected = String(control.ariaSelected ?? "").toLowerCase();
  const ariaChecked = String(control.ariaChecked ?? "").toLowerCase();
  const ariaCurrent = String(control.ariaCurrent ?? "").toLowerCase();

  const isSelectedTab = role === "tab" && ariaSelected === "true";
  const isSelectedRadio =
    (role === "radio" || role === "menuitemradio" || (tagName === "input" && inputType === "radio")) &&
    (control.checked === true || ariaChecked === "true");
  const isCurrentPageLink =
    (tagName === "a" || role === "link") &&
    ((ariaCurrent === "page" && (!options.currentRoute || !control.href || control.href === options.currentRoute)) ||
      (() => {
        if (!options.currentRoute || !control.href) return false;
        const raw = String(control.href).trim();
        if (raw.startsWith("#") || raw.startsWith("javascript:")) return false;
        try {
          const parsed = new URL(raw, options.baseUrl || "http://localhost");
          if (parsed.hash && parsed.hash.length > 0) return false;
          const normTarget = parsed.pathname.length > 1 && parsed.pathname.endsWith("/") ? parsed.pathname.slice(0, -1) : parsed.pathname;
          const normCur = options.currentRoute.length > 1 && options.currentRoute.endsWith("/") ? options.currentRoute.slice(0, -1) : options.currentRoute;
          return normTarget === normCur;
        } catch {
          return false;
        }
      })());

  if (control.alreadySelected === true || isSelectedTab || isSelectedRadio || isCurrentPageLink) {
    return {
      eligible: false,
      classification: ELIGIBILITY_CLASSES.ALREADY_SELECTED_IDEMPOTENT,
      reason: "Control is already active/selected (idempotent re-activation skipped)",
    };
  }

  return {
    eligible: true,
    classification: ELIGIBILITY_CLASSES.SAFE,
    reason: "Interactive control eligible for probing",
  };
}

/**
 * Browser-context script to discover interactive controls.
 * Completely self-contained (zero Node closures) for Page.evaluate / Playwright evaluate.
 * @param {Record<string, any>} _arg
 */
function browserDiscoverControls(_arg) {
  const doc = globalThis.document;
  const win = globalThis.window;
  if (!doc) return [];

  const selectorQuery = [
    "button",
    "a[href]",
    "input",
    "select",
    "textarea",
    "summary",
    "[popovertarget]",
    "[aria-haspopup]",
    "[role='button']",
    "[role='tab']",
    "[role='menuitem']",
    "[role='menuitemcheckbox']",
    "[role='menuitemradio']",
    "[role='switch']",
    "[role='checkbox']",
    "[role='radio']",
    "[role='combobox']",
    "[role='link']",
  ].join(",");

  const nodes = Array.from(doc.querySelectorAll(selectorQuery));
  const seen = new Set();

  function buildSelector(el) {
    if (el.id && /^[a-zA-Z_][a-zA-Z0-9_-]*$/.test(el.id)) {
      return `#${el.id}`;
    }
    const testId = el.getAttribute("data-testid");
    if (testId) {
      return `[data-testid="${testId.replace(/"/g, '\\"')}"]`;
    }
    const parts = [];
    let cur = el;
    while (cur && cur.nodeType === 1 && cur !== doc.body) {
      let part = cur.tagName.toLowerCase();
      if (cur.id && /^[a-zA-Z_][a-zA-Z0-9_-]*$/.test(cur.id)) {
        parts.unshift(`#${cur.id}`);
        break;
      }
      const parent = cur.parentElement;
      if (parent) {
        const siblings = Array.from(parent.children).filter((c) => c.tagName === cur.tagName);
        if (siblings.length > 1) {
          part += `:nth-of-type(${siblings.indexOf(cur) + 1})`;
        }
      }
      parts.unshift(part);
      cur = parent;
    }
    return parts.join(" > ");
  }

  function getAccessibleName(el) {
    const ariaLabel = el.getAttribute("aria-label");
    if (ariaLabel && ariaLabel.trim()) return ariaLabel.trim();
    const labelledBy = el.getAttribute("aria-labelledby");
    if (labelledBy) {
      const text = labelledBy
        .split(/\s+/)
        .map((id) => doc.getElementById(id)?.textContent?.trim() || "")
        .filter(Boolean)
        .join(" ");
      if (text) return text;
    }
    if (el.id) {
      const label = doc.querySelector(`label[for="${el.id.replace(/"/g, '\\"')}"]`);
      if (label && label.textContent?.trim()) return label.textContent.trim();
    }
    const closestLabel = el.closest?.("label");
    if (closestLabel && closestLabel.textContent?.trim()) return closestLabel.textContent.trim();
    if (el.tagName.toLowerCase() === "input" && el.value && ["button", "submit", "reset"].includes((el.type || "").toLowerCase())) {
      return String(el.value).trim();
    }
    const imgAlt = el.querySelector?.("img[alt]")?.getAttribute("alt");
    if (el.textContent?.trim()) return el.textContent.trim().replace(/\s+/g, " ");
    if (imgAlt && imgAlt.trim()) return imgAlt.trim();
    const title = el.getAttribute("title");
    return title ? title.trim() : "";
  }

  function inferRole(el) {
    const explicit = el.getAttribute("role");
    if (explicit) return explicit.toLowerCase();
    const tag = el.tagName.toLowerCase();
    if (tag === "button" || tag === "summary") return "button";
    if (tag === "a") return "link";
    if (tag === "select") return "combobox";
    if (tag === "textarea") return "textbox";
    if (tag === "input") {
      const type = (el.getAttribute("type") || "text").toLowerCase();
      if (type === "checkbox") return "checkbox";
      if (type === "radio") return "radio";
      if (type === "button" || type === "submit" || type === "reset") return "button";
      return "textbox";
    }
    return tag;
  }

  function isElementVisible(el) {
    let cur = el;
    while (cur && cur.nodeType === 1) {
      if (cur.hasAttribute("hidden") || cur.hasAttribute("inert")) return false;
      const style = win?.getComputedStyle ? win.getComputedStyle(cur) : null;
      if (style) {
        if (style.display === "none" || style.visibility === "hidden" || style.visibility === "collapse") {
          return false;
        }
        if (parseFloat(style.opacity) === 0) return false;
      }
      cur = cur.parentElement;
    }
    const rect = el.getBoundingClientRect ? el.getBoundingClientRect() : { width: 1, height: 1 };
    return rect.width > 0 && rect.height > 0;
  }

  const results = [];
  for (const el of nodes) {
    if (seen.has(el)) continue;
    seen.add(el);
    const tagName = el.tagName.toLowerCase();
    const type = tagName === "input" || tagName === "button" ? (el.getAttribute("type") || "").toLowerCase() : null;
    const role = inferRole(el);
    const visible = isElementVisible(el);
    const rect = el.getBoundingClientRect ? el.getBoundingClientRect() : { left: 0, top: 0, width: 0, height: 0 };

    results.push({
      selector: buildSelector(el),
      tagName,
      type,
      role,
      id: el.id || null,
      name: el.getAttribute("name") || null,
      accessibleName: getAccessibleName(el),
      text: (el.textContent || el.value || "").trim().replace(/\s+/g, " ").slice(0, 160),
      ariaLabel: el.getAttribute("aria-label"),
      title: el.getAttribute("title"),
      href: tagName === "a" ? el.getAttribute("href") : null,
      rel: el.getAttribute("rel"),
      origin: win?.location?.origin || null,
      disabled: Boolean(el.disabled) || el.getAttribute("aria-disabled") === "true" || el.hasAttribute("disabled"),
      hidden: !visible || (tagName === "input" && type === "hidden"),
      visible,
      ariaHidden: el.getAttribute("aria-hidden"),
      ariaExpanded: el.getAttribute("aria-expanded"),
      ariaSelected: el.getAttribute("aria-selected"),
      ariaChecked: el.getAttribute("aria-checked"),
      ariaPressed: el.getAttribute("aria-pressed"),
      ariaCurrent: el.getAttribute("aria-current"),
      ariaControls: el.getAttribute("aria-controls"),
      ariaHaspopup: el.getAttribute("aria-haspopup"),
      checked: typeof el.checked === "boolean" ? el.checked : null,
      value: typeof el.value === "string" ? el.value : null,
      inForm: Boolean(el.closest?.("form")),
      dataDestructive: el.getAttribute("data-destructive"),
      dataDecorative: el.getAttribute("data-decorative"),
      dataAuthRequired: el.getAttribute("data-auth-required"),
      dataRequiresAuth: el.getAttribute("data-requires-auth"),
      dataAction: el.getAttribute("data-action"),
      rect: {
        left: Math.round(rect.left),
        top: Math.round(rect.top),
        width: Math.round(rect.width),
        height: Math.round(rect.height),
      },
    });
  }
  return results;
}

/**
 * Discover interactive controls on the active page and classify their eligibility.
 *
 * @param {Record<string, any>} pageHandle
 * @param {{ baseUrl?: string | null, currentRoute?: string | null, destructivePatterns?: string[] }} [options]
 * @returns {Promise<{ controls: Array<Record<string, any>>, safeControls: Array<Record<string, any>>, skippedControls: Array<Record<string, any>> }>}
 */
export async function discoverInteractiveControls(pageHandle, options = {}) {
  if (!pageHandle || typeof pageHandle.evaluate !== "function") {
    throw badArgs("discoverInteractiveControls requires a valid pageHandle with evaluate()");
  }
  const currentUrl = typeof pageHandle.url === "function" ? pageHandle.url() : null;
  const baseUrl = options.baseUrl ?? currentUrl ?? null;
  const rawControls = await pageHandle.evaluate(browserDiscoverControls, {
    op: "discoverControls",
    baseUrl,
  });

  const controls = [];
  const safeControls = [];
  const skippedControls = [];

  for (const raw of Array.isArray(rawControls) ? rawControls : []) {
    const role = String(raw.role || "").toLowerCase();
    const tag = String(raw.tagName || "").toLowerCase();
    if (!INTERACTIVE_ROLES.has(role) && !["button", "a", "input", "select", "textarea", "summary"].includes(tag)) {
      continue;
    }
    const eligibility = classifyControlEligibility(raw, {
      baseUrl,
      currentRoute: options.currentRoute ?? null,
      destructivePatterns: options.destructivePatterns,
    });
    const enriched = { ...raw, eligibility };
    controls.push(enriched);
    if (eligibility.eligible) {
      safeControls.push(enriched);
    } else {
      skippedControls.push(enriched);
    }
  }

  return { controls, safeControls, skippedControls };
}

/**
 * Browser-context script to capture a semantic & cosmetic DOM state snapshot.
 * @param {{ targetSelector?: string | null, watchedSelectors?: string[] }} [arg]
 */
function browserCaptureSnapshot(arg = {}) {
  const doc = globalThis.document;
  const win = globalThis.window;
  if (!doc) return null;

  function collectDataAttrs(el) {
    const map = {};
    if (!el || !el.attributes) return map;
    for (const attr of Array.from(el.attributes)) {
      if (attr.name.startsWith("data-")) {
        map[attr.name] = attr.value;
      }
    }
    return map;
  }

  function isVisible(el) {
    if (!el) return false;
    let cur = el;
    while (cur && cur.nodeType === 1) {
      if (cur.hasAttribute("hidden")) return false;
      const st = win?.getComputedStyle ? win.getComputedStyle(cur) : null;
      if (st && (st.display === "none" || st.visibility === "hidden" || parseFloat(st.opacity) === 0)) {
        return false;
      }
      cur = cur.parentElement;
    }
    const r = el.getBoundingClientRect ? el.getBoundingClientRect() : { width: 1, height: 1 };
    return r.width > 0 && r.height > 0;
  }

  function describeEl(el, overrideSelector = null) {
    if (!el) return null;
    const style = win?.getComputedStyle ? win.getComputedStyle(el) : null;
    return {
      selector: overrideSelector || (el.id ? `#${el.id}` : el.tagName?.toLowerCase() || null),
      tagName: el.tagName?.toLowerCase() || null,
      role: el.getAttribute?.("role") || null,
      className: typeof el.className === "string" ? el.className : "",
      styleAttr: el.getAttribute?.("style") || "",
      animationName: style?.animationName || "none",
      transitionProperty: style?.transitionProperty || "all",
      ariaExpanded: el.getAttribute?.("aria-expanded") ?? null,
      ariaSelected: el.getAttribute?.("aria-selected") ?? null,
      ariaChecked: el.getAttribute?.("aria-checked") ?? null,
      ariaPressed: el.getAttribute?.("aria-pressed") ?? null,
      ariaInvalid: el.getAttribute?.("aria-invalid") ?? null,
      ariaHidden: el.getAttribute?.("aria-hidden") ?? null,
      hidden: el.hasAttribute?.("hidden") || false,
      visible: isVisible(el),
      checked: typeof el.checked === "boolean" ? el.checked : null,
      value: typeof el.value === "string" ? el.value : null,
      validationMessage: typeof el.validationMessage === "string" ? el.validationMessage : "",
      text: (el.textContent || "").trim().replace(/\s+/g, " ").slice(0, 300),
      dataAttributes: collectDataAttrs(el),
    };
  }

  const targetEl = arg?.targetSelector ? doc.querySelector(arg.targetSelector) : null;
  const watched = {};
  for (const sel of Array.isArray(arg?.watchedSelectors) ? arg.watchedSelectors : []) {
    watched[sel] = describeEl(doc.querySelector(sel));
  }

  const ariaStates = {};
  const ariaNodes = doc.querySelectorAll("[aria-expanded],[aria-selected],[aria-checked],[aria-pressed],[aria-invalid],[role='tabpanel'],[role='menu'],[role='listbox'],dialog");
  let idx = 0;
  for (const node of Array.from(ariaNodes)) {
    const key = node.id ? `#${node.id}` : `${node.tagName.toLowerCase()}[${idx}]`;
    idx += 1;
    ariaStates[key] = {
      ariaExpanded: node.getAttribute("aria-expanded"),
      ariaSelected: node.getAttribute("aria-selected"),
      ariaChecked: node.getAttribute("aria-checked"),
      ariaPressed: node.getAttribute("aria-pressed"),
      ariaInvalid: node.getAttribute("aria-invalid"),
      open: Boolean(node.open),
      visible: isVisible(node),
      className: typeof node.className === "string" ? node.className : "",
      dataAttributes: collectDataAttrs(node),
    };
  }

  const openModals = [];
  for (const m of Array.from(doc.querySelectorAll("dialog[open], [role='dialog'], [role='alertdialog'], [aria-modal='true']"))) {
    if (isVisible(m)) {
      openModals.push({
        selector: m.id ? `#${m.id}` : m.tagName.toLowerCase(),
        role: m.getAttribute("role") || "dialog",
        text: (m.textContent || "").trim().replace(/\s+/g, " ").slice(0, 120),
      });
    }
  }

  const liveRegions = Array.from(doc.querySelectorAll("[role='status'], [role='alert'], [aria-live]"))
    .filter((n) => isVisible(n))
    .map((n) => (n.textContent || "").trim().replace(/\s+/g, " "))
    .filter(Boolean);

  const validationMessages = [];
  for (const f of Array.from(doc.querySelectorAll("input, select, textarea"))) {
    if (typeof f.validationMessage === "string" && f.validationMessage.trim()) {
      validationMessages.push(f.validationMessage.trim());
    }
  }
  for (const e of Array.from(doc.querySelectorAll("[aria-invalid='true'], [data-error], .error-message, [role='alert']"))) {
    if (isVisible(e) && e.textContent?.trim()) {
      validationMessages.push(e.textContent.trim().replace(/\s+/g, " "));
    }
  }

  const activeEl = doc.activeElement;
  const activeStyle = activeEl && win?.getComputedStyle ? win.getComputedStyle(activeEl) : null;
  let focusVisible = false;
  if (activeEl && activeEl !== doc.body && activeEl !== doc.documentElement) {
    try {
      focusVisible = activeEl.matches(":focus-visible") ||
        (activeStyle ? activeStyle.outlineStyle !== "none" && parseFloat(activeStyle.outlineWidth || "0") > 0 : false) ||
        (activeStyle ? Boolean(activeStyle.boxShadow && activeStyle.boxShadow !== "none") : false);
    } catch {
      focusVisible = false;
    }
  }

  // Visible semantic text excludes aria-hidden="true" decorative nodes
  const textParts = [];
  const walkerRoot = doc.body || doc.documentElement;
  const walker = doc.createTreeWalker && walkerRoot ? doc.createTreeWalker(walkerRoot, 4) : null;
  if (walker) {
    let textNode;
    while ((textNode = walker.nextNode())) {
      const parent = textNode.parentElement;
      if (!parent) continue;
      if (parent.closest?.("[aria-hidden='true'], script, style, noscript")) continue;
      if (!isVisible(parent)) continue;
      const t = textNode.nodeValue?.trim();
      if (t) textParts.push(t);
    }
  }

  const decorativeNodes = doc.querySelectorAll("[aria-hidden='true'], [data-decorative='true'], [data-ripple]").length;

  const rawHash = win?.location?.hash || "";
  let hashTargetExists = true;
  if (rawHash && rawHash.length > 1) {
    const frag = rawHash.slice(1);
    if (frag.toLowerCase() !== "top") {
      try {
        const escaped = win?.CSS?.escape ? win.CSS.escape(frag) : frag.replace(/["\\]/g, "\\$&");
        hashTargetExists = Boolean(doc.getElementById(frag) || doc.querySelector(`[name="${escaped}"]`));
      } catch {
        hashTargetExists = Boolean(doc.getElementById(frag));
      }
    }
  }

  return {
    url: win?.location?.href || "",
    route: `${win?.location?.pathname || "/"}${win?.location?.search || ""}`,
    hash: rawHash,
    hashTargetExists,
    title: doc.title || "",
    target: describeEl(targetEl, arg?.targetSelector || null),
    watched,
    ariaStates,
    openModals,
    liveRegions,
    validationMessages,
    activeElement: activeEl
      ? {
          selector: activeEl.id ? `#${activeEl.id}` : activeEl.tagName?.toLowerCase() || null,
          tagName: activeEl.tagName?.toLowerCase() || null,
          role: activeEl.getAttribute?.("role") || null,
          focusVisible,
        }
      : null,
    semanticText: (textParts.length > 0 ? textParts.join(" ") : doc.body?.innerText || "").replace(/\s+/g, " ").trim(),
    decorativeNodeCount: decorativeNodes,
  };
}

/**
 * Browser-context script to evaluate explicit expected-state predicates directly against the DOM.
 * @param {{ expected?: Record<string, any>, targetSelector?: string | null }} arg
 */
function browserEvaluateExpected(arg = {}) {
  const doc = globalThis.document;
  const win = globalThis.window;
  const expected = arg?.expected || {};
  if (!doc) return { evaluated: false };

  function isVisible(el) {
    if (!el) return false;
    let cur = el;
    while (cur && cur.nodeType === 1) {
      if (cur.hasAttribute("hidden")) return false;
      const st = win?.getComputedStyle ? win.getComputedStyle(cur) : null;
      if (st && (st.display === "none" || st.visibility === "hidden" || parseFloat(st.opacity) === 0)) {
        return false;
      }
      cur = cur.parentElement;
    }
    const r = el.getBoundingClientRect ? el.getBoundingClientRect() : { width: 1, height: 1 };
    return r.width > 0 && r.height > 0;
  }

  const results = {};

  if (expected.visibleTarget) {
    const el = doc.querySelector(expected.visibleTarget);
    results.visibleTarget = isVisible(el);
  }
  if (expected.hiddenTarget) {
    const el = doc.querySelector(expected.hiddenTarget);
    results.hiddenTarget = !el || !isVisible(el);
  }
  if (expected.textContains) {
    const spec = typeof expected.textContains === "string"
      ? { selector: null, text: expected.textContains }
      : expected.textContains;
    const scope = spec.selector ? doc.querySelector(spec.selector) : doc.body;
    const content = scope ? (scope.textContent || "").replace(/\s+/g, " ") : "";
    results.textContains = content.includes(spec.text);
  }
  if (expected.modalOpen !== undefined) {
    const modals = Array.from(doc.querySelectorAll("dialog[open], [role='dialog'], [role='alertdialog'], [aria-modal='true']")).filter(isVisible);
    if (typeof expected.modalOpen === "string") {
      const m = doc.querySelector(expected.modalOpen);
      results.modalOpen = isVisible(m);
    } else {
      results.modalOpen = expected.modalOpen ? modals.length > 0 : modals.length === 0;
    }
  }
  if (expected.focusTarget) {
    const target = doc.querySelector(expected.focusTarget);
    const active = doc.activeElement;
    results.focusTarget = Boolean(target && active && (active === target || target.contains(active)));
  }
  if (expected.validationMessage !== undefined) {
    const target = expected.selector
      ? doc.querySelector(expected.selector)
      : arg.targetSelector
        ? doc.querySelector(arg.targetSelector)
        : null;
    const msgs = [];
    if (target && target.validationMessage) msgs.push(target.validationMessage);
    for (const f of Array.from(doc.querySelectorAll("input, select, textarea"))) {
      if (f.validationMessage) msgs.push(f.validationMessage);
    }
    for (const a of Array.from(doc.querySelectorAll("[aria-invalid='true'], [role='alert'], [data-error]"))) {
      if (isVisible(a) && a.textContent?.trim()) msgs.push(a.textContent.trim());
    }
    if (typeof expected.validationMessage === "string") {
      results.validationMessage = msgs.some((m) => m.toLowerCase().includes(expected.validationMessage.toLowerCase()));
    } else {
      results.validationMessage = expected.validationMessage ? msgs.length > 0 : msgs.length === 0;
    }
  }
  if (expected.dataAttribute) {
    const spec = expected.dataAttribute;
    const el = spec.selector
      ? doc.querySelector(spec.selector)
      : arg.targetSelector
        ? doc.querySelector(arg.targetSelector)
        : null;
    if (!el) {
      results.dataAttribute = false;
    } else {
      const attrName = spec.name.startsWith("data-") ? spec.name : `data-${spec.name}`;
      const actual = el.getAttribute(attrName);
      results.dataAttribute = spec.value === undefined ? actual !== null : actual === String(spec.value);
    }
  }

  return { evaluated: true, results };
}

/**
 * Determine if a network request URL is purely an analytics/telemetry beacon.
 * @param {string} url
 * @returns {boolean}
 */
function isAnalyticsRequestUrl(url) {
  if (typeof url !== "string") return false;
  return ANALYTICS_URL_PATTERNS.some((re) => re.test(url));
}

/**
 * Compute semantic vs cosmetic differences between two snapshots (TC-01).
 *
 * Cosmetic changes (CSS classes, inline styles, animations, unrelated decorative nodes,
 * analytics requests, and non-ARIA data-* attributes NOT referenced by expected.dataAttribute)
 * are tracked separately and never counted as semanticChanges.
 *
 * @param {Record<string, any> | null} before
 * @param {Record<string, any> | null} after
 * @param {Record<string, any> | null} [expectedSpec]
 * @param {{ networkBefore?: any[], networkAfter?: any[] }} [context]
 * @returns {{ semanticChanges: string[], cosmeticChanges: string[], predicatedDataMatch: boolean }}
 */
export function computeStateDiff(before, after, expectedSpec = null, context = {}) {
  const semanticChanges = [];
  const cosmeticChanges = [];
  let predicatedDataMatch = false;

  if (!before || !after) {
    return { semanticChanges, cosmeticChanges, predicatedDataMatch };
  }

  const stripHash = (u) => String(u || "").split("#")[0];
  if (stripHash(before.url) !== stripHash(after.url) || before.route !== after.route) {
    semanticChanges.push("route-change");
  }
  if (before.hash !== after.hash) {
    if (after.hashTargetExists === false && expectedSpec?.hash === undefined && expectedSpec?.hashChange === undefined) {
      cosmeticChanges.push("broken-hash-fragment");
    } else {
      semanticChanges.push("hash-change");
    }
  }
  if (before.title !== after.title) {
    semanticChanges.push("title-change");
  }

  const beforeModals = JSON.stringify(before.openModals || []);
  const afterModals = JSON.stringify(after.openModals || []);
  if (beforeModals !== afterModals) {
    semanticChanges.push("modal-state-change");
  }

  const beforeLive = JSON.stringify(before.liveRegions || []);
  const afterLive = JSON.stringify(after.liveRegions || []);
  if (beforeLive !== afterLive) {
    semanticChanges.push("live-region-change");
  }

  const beforeValidation = JSON.stringify(before.validationMessages || []);
  const afterValidation = JSON.stringify(after.validationMessages || []);
  if (beforeValidation !== afterValidation) {
    semanticChanges.push("validation-change");
  }

  if ((before.semanticText || "") !== (after.semanticText || "")) {
    semanticChanges.push("semantic-text-change");
  }

  // Target ARIA, value, checked, visibility changes vs cosmetic class/style/data-*
  const bt = before.target;
  const at = after.target;
  if (bt && at) {
    for (const key of ["ariaExpanded", "ariaSelected", "ariaChecked", "ariaPressed", "ariaInvalid", "ariaHidden", "hidden", "visible", "checked", "value", "validationMessage"]) {
      if (bt[key] !== at[key]) {
        semanticChanges.push(`target:${key}`);
      }
    }
    if (bt.className !== at.className) {
      cosmeticChanges.push("target:className");
    }
    if (bt.styleAttr !== at.styleAttr || bt.animationName !== at.animationName) {
      cosmeticChanges.push("target:style-animation");
    }
  }

  // Compare ariaStates map
  const allAriaKeys = new Set([
    ...Object.keys(before.ariaStates || {}),
    ...Object.keys(after.ariaStates || {}),
  ]);
  for (const key of allAriaKeys) {
    const ba = before.ariaStates?.[key];
    const aa = after.ariaStates?.[key];
    if (!ba || !aa) {
      semanticChanges.push(`aria-node:${key}`);
      continue;
    }
    for (const prop of ["ariaExpanded", "ariaSelected", "ariaChecked", "ariaPressed", "ariaInvalid", "open", "visible"]) {
      if (ba[prop] !== aa[prop]) {
        semanticChanges.push(`aria:${key}:${prop}`);
      }
    }
    if (ba.className !== aa.className) {
      cosmeticChanges.push(`aria:${key}:className`);
    }
  }

  // Check data-* attribute mutations on target & ariaStates & watched
  const expectedDataAttr = expectedSpec?.dataAttribute
    ? {
        selector: expectedSpec.dataAttribute.selector || null,
        name: expectedSpec.dataAttribute.name.startsWith("data-")
          ? expectedSpec.dataAttribute.name
          : `data-${expectedSpec.dataAttribute.name}`,
        value: expectedSpec.dataAttribute.value,
      }
    : null;

  function inspectDataDiff(label, bMap = {}, aMap = {}, matchesExpectedSelector = false) {
    const keys = new Set([...Object.keys(bMap || {}), ...Object.keys(aMap || {})]);
    for (const k of keys) {
      if ((bMap || {})[k] !== (aMap || {})[k]) {
        if (
          expectedDataAttr &&
          expectedDataAttr.name === k &&
          (!expectedDataAttr.selector || matchesExpectedSelector || expectedDataAttr.selector === label)
        ) {
          const matchesVal =
            expectedDataAttr.value === undefined
              ? (aMap || {})[k] !== undefined
              : String((aMap || {})[k]) === String(expectedDataAttr.value);
          if (matchesVal) {
            predicatedDataMatch = true;
            semanticChanges.push(`predicated-data:${k}`);
            continue;
          }
        }
        cosmeticChanges.push(`non-aria-data:${label}:${k}`);
      }
    }
  }

  if (bt || at) {
    inspectDataDiff(
      at?.selector || bt?.selector || "target",
      bt?.dataAttributes,
      at?.dataAttributes,
      Boolean(expectedDataAttr && (!expectedDataAttr.selector || expectedDataAttr.selector === bt?.selector || expectedDataAttr.selector === at?.selector)),
    );
  }

  for (const key of allAriaKeys) {
    inspectDataDiff(
      key,
      before.ariaStates?.[key]?.dataAttributes,
      after.ariaStates?.[key]?.dataAttributes,
      Boolean(expectedDataAttr && expectedDataAttr.selector === key),
    );
  }

  const allWatchedKeys = new Set([
    ...Object.keys(before.watched || {}),
    ...Object.keys(after.watched || {}),
  ]);
  for (const key of allWatchedKeys) {
    const bw = before.watched?.[key];
    const aw = after.watched?.[key];
    if (bw && aw) {
      for (const prop of ["visible", "hidden", "text", "ariaExpanded", "ariaSelected", "ariaChecked"]) {
        if (bw[prop] !== aw[prop]) {
          semanticChanges.push(`watched:${key}:${prop}`);
        }
      }
      if (bw.className !== aw.className) cosmeticChanges.push(`watched:${key}:className`);
      if (bw.styleAttr !== aw.styleAttr || bw.animationName !== aw.animationName) {
        cosmeticChanges.push(`watched:${key}:style-animation`);
      }
    } else if (bw !== aw) {
      semanticChanges.push(`watched:${key}:presence`);
    }
    inspectDataDiff(
      key,
      bw?.dataAttributes,
      aw?.dataAttributes,
      Boolean(expectedDataAttr && expectedDataAttr.selector === key),
    );
  }

  // Unrelated / decorative DOM node mutations
  if ((before.decorativeNodeCount || 0) !== (after.decorativeNodeCount || 0)) {
    cosmeticChanges.push("decorative-dom-mutation");
  }
  if (typeof after.unrelatedDomMutationCount === "number" && after.unrelatedDomMutationCount > 0) {
    cosmeticChanges.push("unrelated-dom-mutation");
  }
  if (Array.isArray(after.cosmeticMutations) && after.cosmeticMutations.length > 0) {
    for (const c of after.cosmeticMutations) cosmeticChanges.push(String(c));
  }

  // Focus changes: only count as semantic if expected focusTarget or moved into an opened modal/landmark
  const prevActive = before.activeElement?.selector || null;
  const nextActive = after.activeElement?.selector || null;
  if (prevActive !== nextActive && (expectedSpec?.focusTarget || (after.openModals?.length || 0) > (before.openModals?.length || 0))) {
    semanticChanges.push("focus-transition");
  }

  // Network delta: analytics requests are strictly cosmetic
  const netBeforeCount = Array.isArray(context.networkBefore) ? context.networkBefore.length : 0;
  const netAfter = Array.isArray(context.networkAfter) ? context.networkAfter : [];
  if (netAfter.length > netBeforeCount) {
    const delta = netAfter.slice(netBeforeCount);
    const hasOnlyAnalytics = delta.every((req) => isAnalyticsRequestUrl(req?.url || ""));
    if (hasOnlyAnalytics) {
      cosmeticChanges.push("analytics-network-request");
    }
  }

  return {
    semanticChanges: [...new Set(semanticChanges)],
    cosmeticChanges: [...new Set(cosmeticChanges)],
    predicatedDataMatch,
  };
}

/**
 * Evaluate whether an expected-state specification is satisfied given snapshots & DOM eval results.
 * @param {Record<string, any> | null} expectedSpec
 * @param {Record<string, any> | null} beforeSnapshot
 * @param {Record<string, any> | null} afterSnapshot
 * @param {Record<string, any> | null} domEval
 * @returns {{ hasExpectations: boolean, allMatched: boolean, matched: string[], unmatched: string[], ambiguous: boolean, unsupported: boolean }}
 */
function evaluateExpectedPredicates(expectedSpec, beforeSnapshot, afterSnapshot, domEval) {
  if (!expectedSpec || typeof expectedSpec !== "object") {
    return { hasExpectations: false, allMatched: false, matched: [], unmatched: [], ambiguous: false, unsupported: false };
  }

  const supportedKeys = new Set([
    "route",
    "routeChange",
    "urlIncludes",
    "hash",
    "hashChange",
    "ariaExpanded",
    "ariaSelected",
    "ariaChecked",
    "ariaPressed",
    "visibleTarget",
    "hiddenTarget",
    "textContains",
    "modalOpen",
    "focusTarget",
    "validationMessage",
    "dataAttribute",
    "selector",
    "predicate",
  ]);

  for (const key of Object.keys(expectedSpec)) {
    if (!supportedKeys.has(key)) {
      return { hasExpectations: true, allMatched: false, matched: [], unmatched: [key], ambiguous: false, unsupported: true };
    }
  }

  const matched = [];
  const unmatched = [];
  let ambiguous = false;

  const evalResults = domEval?.results || {};

  if (expectedSpec.route !== undefined || expectedSpec.routeChange !== undefined) {
    const targetRoute = expectedSpec.route ?? expectedSpec.routeChange;
    const afterRoute = afterSnapshot?.route || "";
    const beforeRoute = beforeSnapshot?.route || "";
    let ok = false;
    if (targetRoute === true) {
      ok = afterRoute !== beforeRoute;
    } else if (targetRoute instanceof RegExp) {
      ok = targetRoute.test(afterRoute);
    } else {
      ok = afterRoute === targetRoute || afterSnapshot?.url?.includes(String(targetRoute));
    }
    (ok ? matched : unmatched).push("routeChange");
  }

  if (expectedSpec.urlIncludes !== undefined) {
    const ok = String(afterSnapshot?.url || "").includes(String(expectedSpec.urlIncludes));
    (ok ? matched : unmatched).push("urlIncludes");
  }

  if (expectedSpec.hash !== undefined || expectedSpec.hashChange !== undefined) {
    const targetHash = expectedSpec.hash ?? expectedSpec.hashChange;
    const afterHash = afterSnapshot?.hash || "";
    const beforeHash = beforeSnapshot?.hash || "";
    const ok = targetHash === true ? afterHash !== beforeHash : afterHash === String(targetHash);
    (ok ? matched : unmatched).push("hashChange");
  }

  for (const ariaKey of ["ariaExpanded", "ariaSelected", "ariaChecked", "ariaPressed"]) {
    if (expectedSpec[ariaKey] !== undefined) {
      const targetNode =
        expectedSpec.selector && afterSnapshot?.watched?.[expectedSpec.selector]
          ? afterSnapshot.watched[expectedSpec.selector]
          : expectedSpec.selector && afterSnapshot?.ariaStates?.[expectedSpec.selector]
            ? afterSnapshot.ariaStates[expectedSpec.selector]
            : afterSnapshot?.target;
      const actual = targetNode?.[ariaKey];
      const ok = actual !== null && actual !== undefined && String(actual) === String(expectedSpec[ariaKey]);
      (ok ? matched : unmatched).push(ariaKey);
    }
  }

  for (const domKey of ["visibleTarget", "hiddenTarget", "textContains", "modalOpen", "focusTarget", "validationMessage", "dataAttribute"]) {
    if (expectedSpec[domKey] !== undefined) {
      if (evalResults[domKey] === true) {
        matched.push(domKey);
      } else if (domKey === "modalOpen" && evalResults[domKey] === undefined) {
        const count = (afterSnapshot?.openModals || []).length;
        const ok = expectedSpec.modalOpen ? count > 0 : count === 0;
        (ok ? matched : unmatched).push(domKey);
      } else if (domKey === "textContains" && evalResults[domKey] === undefined) {
        const needle = typeof expectedSpec.textContains === "string" ? expectedSpec.textContains : expectedSpec.textContains?.text;
        const ok = String(afterSnapshot?.semanticText || "").includes(String(needle || ""));
        (ok ? matched : unmatched).push(domKey);
      } else if (domKey === "dataAttribute" && evalResults[domKey] === undefined) {
        const spec = expectedSpec.dataAttribute;
        const attrName = spec.name.startsWith("data-") ? spec.name : `data-${spec.name}`;
        const node = spec.selector && afterSnapshot?.watched?.[spec.selector]
          ? afterSnapshot.watched[spec.selector]
          : afterSnapshot?.target;
        const actual = node?.dataAttributes?.[attrName];
        const ok = spec.value === undefined ? actual !== undefined && actual !== null : String(actual) === String(spec.value);
        (ok ? matched : unmatched).push(domKey);
      } else {
        unmatched.push(domKey);
      }
    }
  }

  if (typeof expectedSpec.predicate === "function") {
    const res = expectedSpec.predicate(afterSnapshot, { beforeSnapshot, domEval });
    if (res && typeof res === "object") {
      if (res.ambiguous) ambiguous = true;
      (res.matched ? matched : unmatched).push("predicate");
    } else {
      (res ? matched : unmatched).push("predicate");
    }
  }

  const hasExpectations = matched.length + unmatched.length > 0;
  return {
    hasExpectations,
    allMatched: hasExpectations && unmatched.length === 0 && !ambiguous,
    matched,
    unmatched,
    ambiguous,
    unsupported: false,
  };
}

/**
 * Classify a transition outcome into one of the 6 canonical TC-01 transition statuses.
 *
 * @param {{
 *   beforeSnapshot: Record<string, any> | null,
 *   afterSnapshot: Record<string, any> | null,
 *   expectedSpec?: Record<string, any> | null,
 *   domEval?: Record<string, any> | null,
 *   timedOut?: boolean,
 *   networkBefore?: any[],
 *   networkAfter?: any[],
 * }} params
 */
export function classifyTransition({
  beforeSnapshot,
  afterSnapshot,
  expectedSpec = null,
  domEval = null,
  timedOut = false,
  networkBefore = [],
  networkAfter = [],
}) {
  if (!beforeSnapshot || !afterSnapshot) {
    return {
      status: TRANSITION_STATUSES.UNSUPPORTED,
      passed: false,
      semanticChanges: [],
      cosmeticChanges: [],
      matchedPredicates: [],
      unmatchedPredicates: [],
    };
  }

  const diff = computeStateDiff(beforeSnapshot, afterSnapshot, expectedSpec, {
    networkBefore,
    networkAfter,
  });
  const evalCheck = evaluateExpectedPredicates(expectedSpec, beforeSnapshot, afterSnapshot, domEval);

  if (evalCheck.unsupported) {
    return {
      status: TRANSITION_STATUSES.UNSUPPORTED,
      passed: false,
      semanticChanges: diff.semanticChanges,
      cosmeticChanges: diff.cosmeticChanges,
      matchedPredicates: evalCheck.matched,
      unmatchedPredicates: evalCheck.unmatched,
    };
  }

  if (evalCheck.ambiguous || afterSnapshot?.ambiguous === true) {
    return {
      status: TRANSITION_STATUSES.AMBIGUOUS_TRANSITION,
      passed: false,
      semanticChanges: diff.semanticChanges,
      cosmeticChanges: diff.cosmeticChanges,
      matchedPredicates: evalCheck.matched,
      unmatchedPredicates: evalCheck.unmatched,
    };
  }

  if (evalCheck.hasExpectations) {
    if (evalCheck.allMatched) {
      // Even if a predicate matched, block if it ONLY matched a non-ARIA data-* attribute not explicitly predicated
      return {
        status: TRANSITION_STATUSES.VERIFIED_TRANSITION,
        passed: true,
        semanticChanges: diff.semanticChanges,
        cosmeticChanges: diff.cosmeticChanges,
        matchedPredicates: evalCheck.matched,
        unmatchedPredicates: [],
      };
    }

    if (diff.cosmeticChanges.length > 0 && diff.semanticChanges.length === 0) {
      return {
        status: TRANSITION_STATUSES.COSMETIC_CHANGE_ONLY,
        passed: false,
        semanticChanges: [],
        cosmeticChanges: diff.cosmeticChanges,
        matchedPredicates: evalCheck.matched,
        unmatchedPredicates: evalCheck.unmatched,
      };
    }

    if (diff.semanticChanges.length > 0) {
      return {
        status: TRANSITION_STATUSES.NO_EXPECTED_TRANSITION,
        passed: false,
        semanticChanges: diff.semanticChanges,
        cosmeticChanges: diff.cosmeticChanges,
        matchedPredicates: evalCheck.matched,
        unmatchedPredicates: evalCheck.unmatched,
      };
    }

    return {
      status: timedOut ? TRANSITION_STATUSES.TIMEOUT : TRANSITION_STATUSES.NO_EXPECTED_TRANSITION,
      passed: false,
      semanticChanges: [],
      cosmeticChanges: diff.cosmeticChanges,
      matchedPredicates: evalCheck.matched,
      unmatchedPredicates: evalCheck.unmatched,
    };
  }

  // Exploratory mode (no explicit expectedSpec)
  if (diff.semanticChanges.length > 0) {
    return {
      status: TRANSITION_STATUSES.VERIFIED_TRANSITION,
      passed: true,
      semanticChanges: diff.semanticChanges,
      cosmeticChanges: diff.cosmeticChanges,
      matchedPredicates: [],
      unmatchedPredicates: [],
    };
  }

  if (diff.cosmeticChanges.length > 0) {
    return {
      status: TRANSITION_STATUSES.COSMETIC_CHANGE_ONLY,
      passed: false,
      semanticChanges: [],
      cosmeticChanges: diff.cosmeticChanges,
      matchedPredicates: [],
      unmatchedPredicates: [],
    };
  }

  return {
    status: TRANSITION_STATUSES.NO_EXPECTED_TRANSITION,
    passed: false,
    semanticChanges: [],
    cosmeticChanges: [],
    matchedPredicates: [],
    unmatchedPredicates: [],
  };
}

/**
 * Collect watched CSS selectors from an expected-state spec.
 * @param {Record<string, any> | null} expectedSpec
 * @returns {string[]}
 */
function collectWatchedSelectors(expectedSpec) {
  if (!expectedSpec || typeof expectedSpec !== "object") return [];
  const selectors = [];
  for (const key of ["selector", "visibleTarget", "hiddenTarget", "focusTarget"]) {
    if (typeof expectedSpec[key] === "string" && expectedSpec[key]) {
      selectors.push(expectedSpec[key]);
    }
  }
  if (typeof expectedSpec.modalOpen === "string") selectors.push(expectedSpec.modalOpen);
  if (typeof expectedSpec.textContains === "object" && expectedSpec.textContains?.selector) {
    selectors.push(expectedSpec.textContains.selector);
  }
  if (typeof expectedSpec.dataAttribute === "object" && expectedSpec.dataAttribute?.selector) {
    selectors.push(expectedSpec.dataAttribute.selector);
  }
  return [...new Set(selectors)];
}

/**
 * Poll for an expected state (or exploratory semantic transition) with early-exit and zero fixed 400ms sleeps (TC-02).
 *
 * @param {Record<string, any>} pageHandle
 * @param {Record<string, any> | null} expectedSpec
 * @param {{
 *   settleTimeoutMs?: number,
 *   pollIntervalMs?: number,
 *   targetSelector?: string | null,
 *   beforeSnapshot?: Record<string, any> | null,
 *   networkBefore?: any[],
 * }} [options]
 */
export async function waitForExpectedState(pageHandle, expectedSpec = null, options = {}) {
  if (!pageHandle || typeof pageHandle.evaluate !== "function") {
    return {
      status: TRANSITION_STATUSES.UNSUPPORTED,
      passed: false,
      elapsedMs: 0,
      earlyExit: false,
      polls: 0,
      semanticChanges: [],
      cosmeticChanges: [],
      beforeSnapshot: null,
      afterSnapshot: null,
    };
  }

  const policy = loadVerifyPolicy();
  const settleTimeoutMs = validateSettleTimeoutMs(options.settleTimeoutMs);
  const rawPoll = options.pollIntervalMs ?? policy?.probe?.pollIntervalMs ?? 25;
  const pollIntervalMs = Math.max(1, Math.min(settleTimeoutMs, Math.round(rawPoll)));
  const watchedSelectors = collectWatchedSelectors(expectedSpec);
  const targetSelector = options.targetSelector ?? expectedSpec?.selector ?? null;

  const beforeSnapshot =
    options.beforeSnapshot ??
    (await pageHandle.evaluate(browserCaptureSnapshot, {
      op: "captureSnapshot",
      targetSelector,
      watchedSelectors,
    }));

  const networkBefore =
    options.networkBefore ??
    (typeof pageHandle.getNetworkEntries === "function" ? [...(await pageHandle.getNetworkEntries())] : []);

  const startMs = Date.now();
  let polls = 0;
  let lastSnapshot = beforeSnapshot;
  let lastEval = null;
  let lastNetwork = networkBefore;

  while (true) {
    polls += 1;
    lastSnapshot = await pageHandle.evaluate(browserCaptureSnapshot, {
      op: "captureSnapshot",
      targetSelector,
      watchedSelectors,
    });
    lastEval = expectedSpec
      ? await pageHandle.evaluate(browserEvaluateExpected, {
          op: "evaluateExpected",
          expected: expectedSpec,
          targetSelector,
        })
      : null;
    lastNetwork = typeof pageHandle.getNetworkEntries === "function" ? await pageHandle.getNetworkEntries() : [];

    const elapsedMs = Date.now() - startMs;
    const tentative = classifyTransition({
      beforeSnapshot,
      afterSnapshot: lastSnapshot,
      expectedSpec,
      domEval: lastEval,
      timedOut: false,
      networkBefore,
      networkAfter: lastNetwork,
    });

    if (
      tentative.status === TRANSITION_STATUSES.VERIFIED_TRANSITION ||
      tentative.status === TRANSITION_STATUSES.AMBIGUOUS_TRANSITION ||
      tentative.status === TRANSITION_STATUSES.UNSUPPORTED
    ) {
      return {
        ...tentative,
        elapsedMs,
        earlyExit: elapsedMs < settleTimeoutMs,
        polls,
        beforeSnapshot,
        afterSnapshot: lastSnapshot,
      };
    }

    if (elapsedMs >= settleTimeoutMs) {
      const finalClassification = classifyTransition({
        beforeSnapshot,
        afterSnapshot: lastSnapshot,
        expectedSpec,
        domEval: lastEval,
        timedOut: true,
        networkBefore,
        networkAfter: lastNetwork,
      });
      return {
        ...finalClassification,
        elapsedMs,
        earlyExit: false,
        polls,
        beforeSnapshot,
        afterSnapshot: lastSnapshot,
      };
    }

    const remaining = settleTimeoutMs - elapsedMs;
    await sleepTick(Math.min(pollIntervalMs, remaining));
  }
}

/**
 * Trigger and verify a single control interaction using eligibility filtering + TC-01 + TC-02.
 *
 * @param {Record<string, any>} pageHandle
 * @param {Record<string, any>} control
 * @param {{
 *   route?: string,
 *   viewport?: { width: number, height: number, deviceScaleFactor?: number } | null,
 *   expected?: Record<string, any> | null,
 *   settleTimeoutMs?: number,
 *   pollIntervalMs?: number,
 *   criticalRequirement?: boolean,
 *   baseUrl?: string | null,
 * }} [options]
 */
export async function verifyControlInteraction(pageHandle, control, options = {}) {
  const route = options.route || "/";
  const eligibility = control.eligibility || classifyControlEligibility(control, {
    baseUrl: options.baseUrl ?? (typeof pageHandle?.url === "function" ? pageHandle.url() : null),
    currentRoute: route,
  });

  if (!eligibility.eligible) {
    return {
      skipped: true,
      eligibility,
      status: null,
      passed: true,
      issue: null,
    };
  }

  if (!pageHandle || typeof pageHandle.evaluate !== "function" || typeof pageHandle.clickSelector !== "function") {
    const issue = createVerificationIssue({
      id: `probe-unsupported-${Date.now()}`,
      ruleId: "FUNCTIONAL_PROBE_UNSUPPORTED",
      category: "functional",
      severity: "MAJOR",
      status: "UNSUPPORTED",
      route,
      viewport: options.viewport ?? null,
      target: {
        role: control.role ?? null,
        accessibleName: control.accessibleName ?? null,
        selector: control.selector ?? null,
        tagName: control.tagName ?? null,
      },
      expected: "Interactive control can be triggered and observed",
      observed: "Page handle lacks required interaction capabilities",
      criticalRequirement: Boolean(options.criticalRequirement),
    });
    return {
      skipped: false,
      eligibility,
      status: TRANSITION_STATUSES.UNSUPPORTED,
      passed: false,
      issue,
    };
  }

  const expectedSpec = options.expected ?? control.expected ?? null;
  const watchedSelectors = collectWatchedSelectors(expectedSpec);
  const beforeSnapshot = await pageHandle.evaluate(browserCaptureSnapshot, {
    op: "captureSnapshot",
    targetSelector: control.selector,
    watchedSelectors,
  });
  const networkBefore = typeof pageHandle.getNetworkEntries === "function" ? [...(await pageHandle.getNetworkEntries())] : [];

  // Trigger safe interaction based on control type
  const tag = String(control.tagName || "").toLowerCase();
  const type = String(control.type || "").toLowerCase();
  if (tag === "select" && typeof pageHandle.selectOption === "function" && options.selectValue !== undefined) {
    await pageHandle.selectOption(control.selector, options.selectValue);
  } else if ((tag === "input" || tag === "textarea") && !["button", "submit", "reset", "checkbox", "radio"].includes(type) && typeof pageHandle.fillSelector === "function") {
    const safeVal = type === "email" ? "alex.tester@example.com" : type === "number" ? "42" : "Sample input";
    await pageHandle.fillSelector(control.selector, options.fillValue ?? safeVal);
  } else {
    await pageHandle.clickSelector(control.selector);
  }

  const result = await waitForExpectedState(pageHandle, expectedSpec, {
    settleTimeoutMs: options.settleTimeoutMs,
    pollIntervalMs: options.pollIntervalMs,
    targetSelector: control.selector,
    beforeSnapshot,
    networkBefore,
  });

  let issue = null;
  if (!result.passed) {
    const ruleMap = {
      [TRANSITION_STATUSES.COSMETIC_CHANGE_ONLY]: "FUNCTIONAL_COSMETIC_NOOP",
      [TRANSITION_STATUSES.NO_EXPECTED_TRANSITION]: "FUNCTIONAL_EXPECTED_STATE_MISSING",
      [TRANSITION_STATUSES.AMBIGUOUS_TRANSITION]: "FUNCTIONAL_AMBIGUOUS_TRANSITION",
      [TRANSITION_STATUSES.TIMEOUT]: "FUNCTIONAL_TRANSITION_TIMEOUT",
      [TRANSITION_STATUSES.UNSUPPORTED]: "FUNCTIONAL_PROBE_UNSUPPORTED",
    };
    const statusMap = {
      [TRANSITION_STATUSES.AMBIGUOUS_TRANSITION]: "REVIEW_SIGNAL",
      [TRANSITION_STATUSES.UNSUPPORTED]: "UNSUPPORTED",
    };
    issue = createVerificationIssue({
      id: `probe-${result.status.toLowerCase()}-${String(control.selector || "ctrl").replace(/[^a-zA-Z0-9_-]/g, "-")}`.slice(0, 64),
      ruleId: ruleMap[result.status] || "FUNCTIONAL_EXPECTED_STATE_MISSING",
      category: "functional",
      severity: options.criticalRequirement ? "CRITICAL" : "MAJOR",
      status: statusMap[result.status] || "CONFIRMED",
      route,
      viewport: options.viewport ?? null,
      target: {
        role: control.role ?? null,
        accessibleName: control.accessibleName ?? null,
        selector: control.selector ?? null,
        tagName: control.tagName ?? null,
      },
      expected: expectedSpec ? `Expected semantic state transition (${JSON.stringify(expectedSpec)})` : "Control triggers observable semantic DOM, ARIA, route, or validation transition",
      observed:
        result.status === TRANSITION_STATUSES.COSMETIC_CHANGE_ONLY
          ? `Only cosmetic changes observed (${result.cosmeticChanges.join(", ")}) with zero semantic transition`
          : `Transition status ${result.status} after ${result.elapsedMs}ms`,
      reproduction: [`Navigate to ${route}`, `Interact with ${control.selector || control.accessibleName || "control"}`],
      criticalRequirement: Boolean(options.criticalRequirement),
      recommendedCorrection:
        result.status === TRANSITION_STATUSES.COSMETIC_CHANGE_ONLY
          ? "Update semantic ARIA/DOM/route state in addition to visual styling classes"
          : "Ensure the control handler updates DOM, ARIA, validation, or route state reliably",
    });
  }

  return {
    skipped: false,
    eligibility,
    ...result,
    issue,
  };
}

/**
 * Verify overlay/portal focus management and Escape key dismissal.
 * @param {Record<string, any>} pageHandle
 * @param {Record<string, any>} triggerControl
 * @param {{ route?: string, viewport?: Record<string, any> | null, settleTimeoutMs?: number, pollIntervalMs?: number }} [options]
 */
export async function verifyOverlayDismissal(pageHandle, triggerControl, options = {}) {
  const route = options.route || "/";
  const issues = [];

  const openWait = await waitForExpectedState(pageHandle, { modalOpen: true }, {
    settleTimeoutMs: options.settleTimeoutMs,
    pollIntervalMs: options.pollIntervalMs,
    targetSelector: triggerControl?.selector ?? null,
  });

  if (!openWait.passed) {
    issues.push(
      createVerificationIssue({
        id: `overlay-open-fail-${String(triggerControl?.selector || "modal").replace(/[^a-zA-Z0-9_-]/g, "-")}`.slice(0, 64),
        ruleId: "OVERLAY_DID_NOT_OPEN",
        category: "functional",
        severity: "MAJOR",
        status: "CONFIRMED",
        route,
        viewport: options.viewport ?? null,
        target: triggerControl ? { role: triggerControl.role ?? null, accessibleName: triggerControl.accessibleName ?? null, selector: triggerControl.selector ?? null, tagName: triggerControl.tagName ?? null } : null,
        expected: "Dialog or overlay opens with visible [role='dialog']/[aria-modal='true']/<dialog[open]>",
        observed: `Overlay failed to open (${openWait.status})`,
        reproduction: [`Navigate to ${route}`, `Activate ${triggerControl?.selector || "dialog trigger"}`],
        criticalRequirement: false,
        recommendedCorrection: "Render an accessible dialog/modal portal when trigger is activated",
      }),
    );
    return { opened: false, focusMovedIntoOverlay: false, dismissedWithEscape: false, issues };
  }

  const activeAfterOpen = openWait.afterSnapshot?.activeElement;
  const openModalSelectors = (openWait.afterSnapshot?.openModals || []).map((m) => m.selector);
  const focusCheck = await pageHandle.evaluate(
    (arg) => {
      const doc = globalThis.document;
      if (!doc) return { inOverlay: true };
      const modal = doc.querySelector("dialog[open], [role='dialog'], [role='alertdialog'], [aria-modal='true']");
      if (!modal) return { inOverlay: false };
      return { inOverlay: modal.contains(doc.activeElement) };
    },
    { op: "checkOverlayFocus", modalSelectors: openModalSelectors, activeAfterOpen },
  );

  const focusMovedIntoOverlay = Boolean(focusCheck?.inOverlay);
  if (!focusMovedIntoOverlay) {
    issues.push(
      createVerificationIssue({
        id: `overlay-focus-${String(triggerControl?.selector || "modal").replace(/[^a-zA-Z0-9_-]/g, "-")}`.slice(0, 64),
        ruleId: "OVERLAY_FOCUS_NOT_MOVED",
        category: "accessibility",
        severity: "MAJOR",
        status: "CONFIRMED",
        route,
        viewport: options.viewport ?? null,
        target: triggerControl ? { role: triggerControl.role ?? null, accessibleName: triggerControl.accessibleName ?? null, selector: triggerControl.selector ?? null, tagName: triggerControl.tagName ?? null } : null,
        expected: "Focus moves inside the opened dialog/overlay",
        observed: `Active focus remained outside overlay (${activeAfterOpen?.selector || "unknown"})`,
        reproduction: [`Navigate to ${route}`, `Open overlay via ${triggerControl?.selector || "trigger"}`],
        criticalRequirement: false,
        recommendedCorrection: "Move focus to the dialog container or first interactive element on open",
      }),
    );
  }

  let dismissedWithEscape = false;
  if (typeof pageHandle.pressKey === "function") {
    await pageHandle.pressKey("Escape");
    const closeWait = await waitForExpectedState(pageHandle, { modalOpen: false }, {
      settleTimeoutMs: options.settleTimeoutMs,
      pollIntervalMs: options.pollIntervalMs,
      beforeSnapshot: openWait.afterSnapshot,
    });
    dismissedWithEscape = closeWait.passed;
    if (!dismissedWithEscape) {
      issues.push(
        createVerificationIssue({
          id: `overlay-escape-${String(triggerControl?.selector || "modal").replace(/[^a-zA-Z0-9_-]/g, "-")}`.slice(0, 64),
          ruleId: "OVERLAY_ESCAPE_DISMISS_FAILED",
          category: "functional",
          severity: "MAJOR",
          status: "CONFIRMED",
          route,
          viewport: options.viewport ?? null,
          target: triggerControl ? { role: triggerControl.role ?? null, accessibleName: triggerControl.accessibleName ?? null, selector: triggerControl.selector ?? null, tagName: triggerControl.tagName ?? null } : null,
          expected: "Pressing Escape closes the active overlay/dialog",
          observed: `Overlay remained open after Escape (${closeWait.status})`,
          reproduction: [`Navigate to ${route}`, `Open overlay`, "Press Escape"],
          criticalRequirement: false,
          recommendedCorrection: "Bind keydown Escape listener to dismiss open dialogs and restore trigger focus",
        }),
      );
    }
  }

  return { opened: true, focusMovedIntoOverlay, dismissedWithEscape, issues };
}

/**
 * Browser-context discovery of safe non-destructive forms for validation/recovery checks.
 * @param {Record<string, any>} _arg
 */
function browserInspectForms(_arg) {
  const doc = globalThis.document;
  if (!doc) return [];
  const forms = [];
  for (const form of Array.from(doc.querySelectorAll("form"))) {
    const submitBtn = form.querySelector("button[type='submit'], button:not([type]), input[type='submit']");
    const requiredInputs = Array.from(form.querySelectorAll("input[required], select[required], textarea[required], [aria-required='true']"))
      .map((el) => ({
        selector: el.id ? `#${el.id}` : el.name ? `[name="${el.name}"]` : el.tagName.toLowerCase(),
        tagName: el.tagName.toLowerCase(),
        type: (el.getAttribute("type") || "text").toLowerCase(),
        name: el.getAttribute("name") || null,
        accessibleName: el.getAttribute("aria-label") || el.getAttribute("placeholder") || el.getAttribute("name") || null,
      }));
    forms.push({
      selector: form.id ? `#${form.id}` : `form:nth-of-type(${forms.length + 1})`,
      submitSelector: submitBtn ? (submitBtn.id ? `#${submitBtn.id}` : "button[type='submit']") : null,
      submitText: submitBtn ? (submitBtn.textContent || submitBtn.value || "").trim() : "",
      requiredInputs,
    });
  }
  return forms;
}

/**
 * Verify form validation on invalid/empty input and recovery using safe synthetic test data.
 * Never submits destructive or payment forms.
 *
 * @param {Record<string, any>} pageHandle
 * @param {Record<string, any>} formDescriptor
 * @param {{ route?: string, viewport?: Record<string, any> | null, settleTimeoutMs?: number, pollIntervalMs?: number }} [options]
 */
export async function verifyFormValidationAndRecovery(pageHandle, formDescriptor, options = {}) {
  const route = options.route || "/";
  const issues = [];
  if (!formDescriptor || !formDescriptor.submitSelector || !Array.isArray(formDescriptor.requiredInputs) || formDescriptor.requiredInputs.length === 0) {
    return { tested: false, validationShown: false, recovered: false, issues };
  }

  // Safety gate: never submit destructive/payment forms
  const submitElig = classifyControlEligibility({
    tagName: "button",
    role: "button",
    accessibleName: formDescriptor.submitText || "",
    text: formDescriptor.submitText || "",
    visible: true,
  });
  if (!submitElig.eligible) {
    return { tested: false, skippedReason: submitElig.classification, validationShown: false, recovered: false, issues };
  }

  // Clear only inputs that are already non-empty (e.g. from prior safe-control probing)
  if (typeof pageHandle.fillSelector === "function" && typeof pageHandle.evaluate === "function") {
    let populatedSelectors = [];
    try {
      populatedSelectors =
        (await pageHandle.evaluate(
          (sels) =>
            (Array.isArray(sels) ? sels : []).filter((sel) => {
              const el = globalThis.document?.querySelector?.(sel);
              return Boolean(el && typeof el.value === "string" && el.value.length > 0);
            }),
          formDescriptor.requiredInputs.map((i) => i.selector).filter(Boolean),
        )) || [];
    } catch {
      populatedSelectors = [];
    }
    for (const sel of Array.isArray(populatedSelectors) ? populatedSelectors : []) {
      await pageHandle.fillSelector(sel, "");
    }
  }

  // 1. Trigger submit with empty/invalid state to verify validation feedback
  await pageHandle.clickSelector(formDescriptor.submitSelector);
  const invalidWait = await waitForExpectedState(
    pageHandle,
    { validationMessage: true, selector: formDescriptor.requiredInputs[0].selector },
    { settleTimeoutMs: options.settleTimeoutMs, pollIntervalMs: options.pollIntervalMs },
  );

  const validationShown = invalidWait.passed;
  if (!validationShown) {
    issues.push(
      createVerificationIssue({
        id: `form-validation-${String(formDescriptor.selector || "form").replace(/[^a-zA-Z0-9_-]/g, "-")}`.slice(0, 64),
        ruleId: "FORM_VALIDATION_MISSING",
        category: "functional",
        severity: "MAJOR",
        status: "CONFIRMED",
        route,
        viewport: options.viewport ?? null,
        target: { role: "form", accessibleName: formDescriptor.submitText || null, selector: formDescriptor.selector, tagName: "form" },
        expected: "Submitting incomplete required form displays native or ARIA validation feedback",
        observed: `No validation error state detected (${invalidWait.status})`,
        reproduction: [`Navigate to ${route}`, `Submit ${formDescriptor.selector} with empty required fields`],
        criticalRequirement: false,
        recommendedCorrection: "Surface accessible validation messages (validationMessage / aria-invalid / role='alert') on invalid submit",
      }),
    );
  }

  // 2. Recover by filling safe synthetic test values
  let recovered = false;
  if (typeof pageHandle.fillSelector === "function") {
    for (const input of formDescriptor.requiredInputs) {
      const safeValue =
        input.type === "email"
          ? "alex.tester@example.com"
          : input.type === "number"
            ? "12"
            : input.type === "url"
              ? "https://example.com"
              : input.type === "tel"
                ? "555-0100"
                : "Test Entry";
      await pageHandle.fillSelector(input.selector, safeValue);
    }
    const recoveryWait = await waitForExpectedState(
      pageHandle,
      { validationMessage: false, selector: formDescriptor.requiredInputs[0].selector },
      { settleTimeoutMs: options.settleTimeoutMs, pollIntervalMs: options.pollIntervalMs },
    );
    recovered = recoveryWait.passed;
    if (validationShown && !recovered) {
      issues.push(
        createVerificationIssue({
          id: `form-recovery-${String(formDescriptor.selector || "form").replace(/[^a-zA-Z0-9_-]/g, "-")}`.slice(0, 64),
          ruleId: "FORM_ERROR_RECOVERY_FAILED",
          category: "functional",
          severity: "MAJOR",
          status: "CONFIRMED",
          route,
          viewport: options.viewport ?? null,
          target: { role: "form", accessibleName: formDescriptor.submitText || null, selector: formDescriptor.selector, tagName: "form" },
          expected: "Validation errors clear once valid test data is entered",
          observed: `Validation error persisted after valid input (${recoveryWait.status})`,
          reproduction: [`Navigate to ${route}`, `Trigger validation on ${formDescriptor.selector}`, "Fill valid safe test values"],
          criticalRequirement: false,
          recommendedCorrection: "Clear aria-invalid and error alerts on valid input/change events",
        }),
      );
    }
  }

  return { tested: true, validationShown, recovered, issues };
}

/**
 * Verify keyboard navigation (Tab, Enter/Space, ArrowRight/ArrowDown, Escape) with visible focus checks.
 * @param {Record<string, any>} pageHandle
 * @param {Array<Record<string, any>>} controls
 * @param {{ route?: string, viewport?: Record<string, any> | null, settleTimeoutMs?: number, pollIntervalMs?: number }} [options]
 */
export async function verifyKeyboardNavigation(pageHandle, controls = [], options = {}) {
  const route = options.route || "/";
  const issues = [];
  if (!pageHandle || typeof pageHandle.pressKey !== "function" || typeof pageHandle.evaluate !== "function") {
    return { tabMovesFocus: false, visibleFocusOk: false, arrowChecked: false, issues };
  }

  try {
    await pageHandle.evaluate(() => {
      const a = globalThis.document?.activeElement;
      if (a && a !== globalThis.document?.body && typeof a.blur === "function") {
        a.blur();
      }
    }, { op: "resetFocus" });
  } catch {
    // Ignore focus reset errors on restricted targets
  }

  const beforeSnap = await pageHandle.evaluate(browserCaptureSnapshot, { op: "captureSnapshot" });
  await pageHandle.pressKey("Tab");
  const afterTabSnap = await pageHandle.evaluate(browserCaptureSnapshot, { op: "captureSnapshot" });

  const prevFocus = beforeSnap?.activeElement?.selector || null;
  const nextFocus = afterTabSnap?.activeElement?.selector || null;
  const activeTag = String(afterTabSnap?.activeElement?.tagName || "").toLowerCase();
  const isDocRootFocus = activeTag === "body" || activeTag === "html";
  const tabMovesFocus = Boolean(nextFocus && !isDocRootFocus && (nextFocus !== prevFocus || controls.length <= 1));
  const visibleFocusOk = isDocRootFocus ? true : afterTabSnap?.activeElement?.focusVisible !== false;

  if (controls.length > 0 && afterTabSnap?.activeElement && !isDocRootFocus && afterTabSnap.activeElement.focusVisible === false) {
    issues.push(
      createVerificationIssue({
        id: `keyboard-focus-visible-${Date.now()}`,
        ruleId: "KEYBOARD_FOCUS_NOT_VISIBLE",
        category: "accessibility",
        severity: "MAJOR",
        status: "CONFIRMED",
        route,
        viewport: options.viewport ?? null,
        target: {
          role: afterTabSnap.activeElement.role ?? null,
          accessibleName: null,
          selector: afterTabSnap.activeElement.selector ?? null,
          tagName: afterTabSnap.activeElement.tagName ?? null,
        },
        expected: "Focused interactive control displays a visible focus indicator",
        observed: `Focus moved to ${afterTabSnap.activeElement.selector || "element"} without visible focus ring`,
        reproduction: [`Navigate to ${route}`, "Press Tab"],
        criticalRequirement: false,
        recommendedCorrection: "Restore :focus-visible outline or box-shadow indicator instead of outline: none",
      }),
    );
  }

  // Arrow navigation check on composite tab/radio/menu widgets
  let arrowChecked = false;
  const arrowWidget = controls.find((c) => ["tab", "radio", "menuitem"].includes(String(c.role || "").toLowerCase()));
  if (arrowWidget && arrowWidget.eligibility?.eligible !== false) {
    arrowChecked = true;
    const preArrow = await pageHandle.evaluate(browserCaptureSnapshot, {
      op: "captureSnapshot",
      targetSelector: arrowWidget.selector,
    });
    await pageHandle.pressKey(arrowWidget.role === "menuitem" ? "ArrowDown" : "ArrowRight");
    const postArrow = await pageHandle.evaluate(browserCaptureSnapshot, {
      op: "captureSnapshot",
      targetSelector: arrowWidget.selector,
    });
    const diff = computeStateDiff(preArrow, postArrow);
    const focusChanged = preArrow?.activeElement?.selector !== postArrow?.activeElement?.selector;
    if (!focusChanged && diff.semanticChanges.length === 0) {
      issues.push(
        createVerificationIssue({
          id: `keyboard-arrow-${String(arrowWidget.selector || "widget").replace(/[^a-zA-Z0-9_-]/g, "-")}`.slice(0, 64),
          ruleId: "KEYBOARD_ARROW_NAV_NOOP",
          category: "accessibility",
          severity: "MINOR",
          status: "CONFIRMED",
          route,
          viewport: options.viewport ?? null,
          target: {
            role: arrowWidget.role ?? null,
            accessibleName: arrowWidget.accessibleName ?? null,
            selector: arrowWidget.selector ?? null,
            tagName: arrowWidget.tagName ?? null,
          },
          expected: "ArrowRight/ArrowDown moves focus or selection within composite ARIA widget",
          observed: "Arrow key press produced no focus or selection state change",
          reproduction: [`Navigate to ${route}`, `Focus ${arrowWidget.selector}`, "Press ArrowRight/ArrowDown"],
          criticalRequirement: false,
          recommendedCorrection: "Implement roving tabindex or aria-activedescendant arrow-key navigation",
        }),
      );
    }
  }

  return { tabMovesFocus, visibleFocusOk, arrowChecked, issues };
}

/**
 * Run full Probe v3 verification on a single loaded route.
 *
 * @param {Record<string, any>} pageHandle
 * @param {{
 *   route?: string,
 *   viewport?: { width: number, height: number, deviceScaleFactor?: number } | null,
 *   expectations?: Record<string, Record<string, any>>,
 *   criticalSelectors?: string[],
 *   settleTimeoutMs?: number,
 *   pollIntervalMs?: number,
 *   checkForms?: boolean,
 *   checkKeyboard?: boolean,
 *   checkOverlays?: boolean,
 * }} [options]
 */
export async function runProbeV3(pageHandle, options = {}) {
  const route = options.route || "/";
  const settleTimeoutMs = validateSettleTimeoutMs(options.settleTimeoutMs);
  const { controls, safeControls, skippedControls } = await discoverInteractiveControls(pageHandle, {
    currentRoute: route,
    destructivePatterns: options.destructivePatterns,
  });

  const interactions = [];
  const issues = [];
  const expectations = options.expectations || {};
  const criticalSet = new Set(Array.isArray(options.criticalSelectors) ? options.criticalSelectors : []);
  const startUrl = typeof pageHandle?.url === "function" ? pageHandle.url() : null;

  for (const ctrl of safeControls) {
    const expected = expectations[ctrl.selector] || ctrl.expected || null;
    const isCritical = Boolean(ctrl.criticalRequirement || criticalSet.has(ctrl.selector));
    const outcome = await verifyControlInteraction(pageHandle, ctrl, {
      route,
      viewport: options.viewport ?? null,
      expected,
      settleTimeoutMs,
      pollIntervalMs: options.pollIntervalMs,
      criticalRequirement: isCritical,
    });
    interactions.push({
      selector: ctrl.selector,
      role: ctrl.role,
      accessibleName: ctrl.accessibleName,
      status: outcome.status,
      passed: outcome.passed,
      elapsedMs: outcome.elapsedMs,
      earlyExit: outcome.earlyExit,
    });
    if (outcome.issue) {
      issues.push(outcome.issue);
    }

    const isDialogTrigger =
      ctrl.ariaHaspopup === "dialog" ||
      (outcome.afterSnapshot?.openModals?.length || 0) > (outcome.beforeSnapshot?.openModals?.length || 0);
    if (options.checkOverlays !== false && isDialogTrigger && outcome.passed) {
      const overlayRes = await verifyOverlayDismissal(pageHandle, ctrl, {
        route,
        viewport: options.viewport ?? null,
        settleTimeoutMs,
        pollIntervalMs: options.pollIntervalMs,
      });
      issues.push(...overlayRes.issues);
    }

    if (
      startUrl &&
      startUrl !== "about:blank" &&
      typeof pageHandle?.url === "function" &&
      typeof pageHandle?.navigate === "function"
    ) {
      const nowUrl = pageHandle.url();
      if (nowUrl && nowUrl.split("#")[0] !== startUrl.split("#")[0]) {
        await pageHandle.navigate(startUrl);
      }
    }
  }

  let formResults = [];
  if (options.checkForms !== false && typeof pageHandle.evaluate === "function") {
    const forms = await pageHandle.evaluate(browserInspectForms, { op: "probeFormContext" });
    for (const form of Array.isArray(forms) ? forms : []) {
      const res = await verifyFormValidationAndRecovery(pageHandle, form, {
        route,
        viewport: options.viewport ?? null,
        settleTimeoutMs,
        pollIntervalMs: options.pollIntervalMs,
      });
      formResults.push(res);
      issues.push(...res.issues);
    }
  }

  let keyboardResult = null;
  if (options.checkKeyboard !== false) {
    keyboardResult = await verifyKeyboardNavigation(pageHandle, controls, {
      route,
      viewport: options.viewport ?? null,
      settleTimeoutMs,
      pollIntervalMs: options.pollIntervalMs,
    });
    issues.push(...keyboardResult.issues);
  }

  return {
    route,
    discoveredCount: controls.length,
    probedCount: safeControls.length,
    skippedCount: skippedControls.length,
    skippedControls: skippedControls.map((c) => ({
      selector: c.selector,
      classification: c.eligibility.classification,
      reason: c.eligibility.reason,
    })),
    interactions,
    formResults,
    keyboardResult,
    issues,
  };
}

/**
 * Browser-context link discovery for TC-03 route coverage.
 * @param {{ baseUrl?: string | null }} [arg]
 */
function browserDiscoverLinks(arg = {}) {
  const doc = globalThis.document;
  const win = globalThis.window;
  if (!doc) return [];
  const base = arg?.baseUrl || win?.location?.href || "http://127.0.0.1/";
  const links = [];
  for (const a of Array.from(doc.querySelectorAll("a[href], [data-route]"))) {
    const rawHref = a.getAttribute("href") || a.getAttribute("data-route");
    if (!rawHref) continue;
    links.push({
      href: rawHref,
      text: (a.textContent || "").trim(),
      inNav: Boolean(a.closest?.("nav, header")),
      base,
    });
  }
  return links;
}

/**
 * Normalize a route path or same-origin URL into a canonical pathname+search string.
 * Rejects invalid or cross-origin explicit routes with BAD_ARGS.
 * @param {string} raw
 * @param {string | null} baseUrl
 * @param {{ strict?: boolean }} [opts]
 * @returns {string | null}
 */
function normalizeRoute(raw, baseUrl = null, opts = {}) {
  if (typeof raw !== "string" || raw.trim().length === 0) {
    if (opts.strict) {
      throw badArgs("Route entry must be a non-empty string", { flag: "--routes", received: raw });
    }
    return null;
  }
  const trimmed = raw.trim();
  if (/^(mailto|tel|sms|javascript):/i.test(trimmed) || trimmed.startsWith("#")) {
    if (opts.strict && !trimmed.startsWith("#")) {
      throw badArgs(`Unsupported non-route URI: ${trimmed}`, { flag: "--routes", received: raw });
    }
    return trimmed.startsWith("#/") ? trimmed : null;
  }

  try {
    const fallbackBase = baseUrl || "http://formforge.local";
    const parsed = new URL(trimmed, fallbackBase);
    const baseOrigin = new URL(fallbackBase).origin;
    if (/^https?:\/\//i.test(trimmed) && parsed.origin !== baseOrigin) {
      if (opts.strict) {
        throw badArgs(`Cross-origin route is not allowed: ${trimmed}`, { flag: "--routes", received: raw });
      }
      return null;
    }
    let pathname = parsed.pathname || "/";
    if (pathname.length > 1 && pathname.endsWith("/")) {
      pathname = pathname.slice(0, -1);
    }
    return `${pathname}${parsed.search || ""}`;
  } catch {
    if (opts.strict) {
      throw badArgs(`Invalid route syntax: ${trimmed}`, { flag: "--routes", received: raw });
    }
    return null;
  }
}

/**
 * Infer a template key for duplicate-template detection (TC-03).
 * @param {string} routePath
 * @param {string | null} explicitTemplate
 * @param {Map<string, number>} prefixCounts
 * @returns {string}
 */
function computeTemplateKey(routePath, explicitTemplate, prefixCounts) {
  if (typeof explicitTemplate === "string" && explicitTemplate.trim()) {
    return explicitTemplate.trim();
  }
  const clean = routePath.split("?")[0];
  if (clean === "/") return "/";
  const segments = clean.split("/").filter(Boolean);
  if (segments.length <= 1) return `/${segments[0] || ""}`;

  const mapped = segments.map((seg, idx) => {
    if (idx === 0) return seg;
    if (/^\d+$/.test(seg)) return ":id";
    if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(seg)) return ":uuid";
    if (/^[0-9a-f]{12,}$/i.test(seg)) return ":hash";
    // Collapse multi-sibling dynamic slugs sharing a parent prefix (e.g. /blog/post-1, /blog/post-2)
    const parentPrefix = `/${segments.slice(0, idx).join("/")}`;
    if ((prefixCounts.get(parentPrefix) || 0) >= 2 && idx === segments.length - 1) {
      return ":slug";
    }
    return seg;
  });

  return `/${mapped.join("/")}`;
}

/**
 * TC-03 Priority-Ranked Route Discovery.
 *
 * Priority order:
 * 1. Explicit required journeys (criticalRequirement)
 * 2. Explicit --routes
 * 3. Critical functional routes
 * 4. Entry "/"
 * 5. Transactional flows
 * 6. Template-distinct routes
 * 7. Lower-priority duplicates
 *
 * @param {Record<string, any> | Array<string | Record<string, any>> | null} source
 * @param {{
 *   maxRoutes?: number,
 *   explicitRoutes?: string[],
 *   requiredJourneys?: Array<string | { id?: string, name?: string, route: string, critical?: boolean }>,
 *   discoveredRoutes?: Array<string | Record<string, any>>,
 *   baseUrl?: string | null,
 *   skipTemplateDuplicates?: boolean,
 * }} [options]
 * @returns {Promise<{
 *   maxRoutes: number,
 *   routesDiscovered: string[],
 *   routesToTest: string[],
 *   prioritizedRoutes: Array<Record<string, any>>,
 *   untestedRoutes: Array<{ route: string, reason: "TEMPLATE_DUPLICATE" | "BUDGET_CAP" }>,
 *   untestedCriticalRequirements: string[],
 * }>}
 */
export async function discoverAndPrioritizeRoutes(source = null, options = {}) {
  const maxRoutes = validateMaxRoutes(options.maxRoutes);
  const baseUrl =
    options.baseUrl ??
    (source && typeof source === "object" && !Array.isArray(source) && typeof source.url === "function"
      ? source.url()
      : null);

  const rawEntries = [];

  if (source && typeof source === "object" && !Array.isArray(source) && typeof source.evaluate === "function") {
    const links = await source.evaluate(browserDiscoverLinks, { op: "discoverLinks", baseUrl });
    for (const item of Array.isArray(links) ? links : []) {
      rawEntries.push(item);
    }
  } else if (Array.isArray(source)) {
    rawEntries.push(...source);
  } else if (source && Array.isArray(source.discoveredRoutes)) {
    rawEntries.push(...source.discoveredRoutes);
  }

  if (Array.isArray(options.discoveredRoutes)) {
    rawEntries.push(...options.discoveredRoutes);
  }

  const candidateMap = new Map();

  function upsertCandidate(routeStr, meta = {}) {
    if (!routeStr) return;
    const existing = candidateMap.get(routeStr) || {
      route: routeStr,
      requiredJourneyId: null,
      isRequiredJourney: false,
      isExplicitRoute: false,
      isCriticalFunctional: false,
      isEntry: routeStr === "/" || routeStr === "/index.html",
      isTransactional: false,
      template: null,
      inNav: false,
      order: candidateMap.size,
    };
    if (meta.isRequiredJourney) {
      existing.isRequiredJourney = true;
      existing.requiredJourneyId = meta.requiredJourneyId || existing.requiredJourneyId || routeStr;
    }
    if (meta.isExplicitRoute) existing.isExplicitRoute = true;
    if (meta.isCriticalFunctional) existing.isCriticalFunctional = true;
    if (meta.isTransactional) existing.isTransactional = true;
    if (meta.template && !existing.template) existing.template = meta.template;
    if (meta.inNav) existing.inNav = true;
    candidateMap.set(routeStr, existing);
  }

  // Always seed "/" if no routes or entry present in explicit/discovered
  for (const raw of rawEntries) {
    const routeVal = typeof raw === "string" ? raw : raw?.route ?? raw?.href ?? raw?.path;
    const norm = normalizeRoute(routeVal, baseUrl, { strict: false });
    if (!norm) continue;
    upsertCandidate(norm, {
      isCriticalFunctional: Boolean(typeof raw === "object" && raw?.critical),
      isTransactional: Boolean(typeof raw === "object" && raw?.transactional),
      template: typeof raw === "object" ? raw?.templateKey ?? raw?.template ?? null : null,
      inNav: Boolean(typeof raw === "object" && raw?.inNav),
    });
  }

  if (Array.isArray(options.requiredJourneys)) {
    for (const j of options.requiredJourneys) {
      const routeVal = typeof j === "string" ? j : j?.route;
      const norm = normalizeRoute(routeVal, baseUrl, { strict: true });
      const id = typeof j === "object" && j?.id ? j.id : norm;
      const critical = typeof j === "object" ? j.critical !== false : true;
      upsertCandidate(norm, {
        isRequiredJourney: critical,
        requiredJourneyId: id,
        isCriticalFunctional: critical,
      });
    }
  }

  if (Array.isArray(options.explicitRoutes)) {
    for (const r of options.explicitRoutes) {
      const norm = normalizeRoute(r, baseUrl, { strict: true });
      upsertCandidate(norm, { isExplicitRoute: true });
    }
  }

  if (candidateMap.size === 0) {
    upsertCandidate("/", { isEntry: true });
  }

  // Count shared parent prefixes for automatic dynamic slug detection
  const prefixCounts = new Map();
  for (const routeStr of candidateMap.keys()) {
    const segs = routeStr.split("?")[0].split("/").filter(Boolean);
    if (segs.length >= 2) {
      const parentPrefix = `/${segs.slice(0, segs.length - 1).join("/")}`;
      prefixCounts.set(parentPrefix, (prefixCounts.get(parentPrefix) || 0) + 1);
    }
  }

  // Compute semantic classification & templateKey per candidate
  const enriched = [];
  for (const item of candidateMap.values()) {
    const clean = item.route.split("?")[0].toLowerCase();
    const segs = clean.split("/").filter(Boolean);
    const firstSeg = segs[0] || "";
    const isCritical = item.isCriticalFunctional || segs.some((s) => CRITICAL_ROUTE_KEYWORDS.has(s));
    const isTransactional = item.isTransactional || segs.some((s) => TRANSACTIONAL_ROUTE_KEYWORDS.has(s));
    const templateKey = computeTemplateKey(item.route, item.template, prefixCounts);

    // Priority tier:
    // 1: explicit required journeys
    // 2: explicit --routes
    // 3: critical functional routes
    // 4: entry "/"
    // 5: transactional flows
    // 6: template-distinct routes (assigned below)
    // 7: lower-priority duplicates (assigned below)
    let basePriority = 6;
    if (item.isRequiredJourney) basePriority = 1;
    else if (item.isExplicitRoute) basePriority = 2;
    else if (isCritical) basePriority = 3;
    else if (item.isEntry) basePriority = 4;
    else if (isTransactional) basePriority = 5;

    enriched.push({
      ...item,
      firstSeg,
      isCriticalFunctional: isCritical,
      isTransactional,
      templateKey,
      basePriority,
    });
  }

  // Sort deterministically by basePriority, nav prominence, segment depth, and discovery order
  enriched.sort((a, b) => {
    if (a.basePriority !== b.basePriority) return a.basePriority - b.basePriority;
    if (a.inNav !== b.inNav) return a.inNav ? -1 : 1;
    const depthA = a.route.split("/").filter(Boolean).length;
    const depthB = b.route.split("/").filter(Boolean).length;
    if (depthA !== depthB) return depthA - depthB;
    return a.order - b.order;
  });

  // Assign tier 6 (first distinct template) vs tier 7 (duplicate template)
  const seenTemplates = new Set();
  for (const item of enriched) {
    const alreadySeen = seenTemplates.has(item.templateKey);
    item.isTemplateDuplicate = alreadySeen && item.basePriority >= 6;
    item.priorityRank = alreadySeen && item.basePriority >= 6 ? 7 : item.basePriority;
    seenTemplates.add(item.templateKey);
  }

  enriched.sort((a, b) => {
    if (a.priorityRank !== b.priorityRank) return a.priorityRank - b.priorityRank;
    return a.order - b.order;
  });

  const selected = [];
  const selectedTemplates = new Set();
  const untestedRoutes = [];
  const untestedCriticalRequirements = [];

  for (const item of enriched) {
    const skipDuplicateNow = options.skipTemplateDuplicates === true && item.isTemplateDuplicate;
    if (!skipDuplicateNow && selected.length < maxRoutes) {
      selected.push(item);
      selectedTemplates.add(item.templateKey);
    } else {
      const reason = selectedTemplates.has(item.templateKey)
        ? SKIP_ROUTE_REASONS.TEMPLATE_DUPLICATE
        : SKIP_ROUTE_REASONS.BUDGET_CAP;
      untestedRoutes.push({ route: item.route, reason });
      if (item.isRequiredJourney && item.requiredJourneyId) {
        untestedCriticalRequirements.push(item.requiredJourneyId);
      }
    }
  }

  return {
    maxRoutes,
    routesDiscovered: enriched.map((e) => e.route),
    routesToTest: selected.map((s) => s.route),
    prioritizedRoutes: selected.map((s) => ({
      route: s.route,
      priorityRank: s.priorityRank,
      templateKey: s.templateKey,
      criticalRequirement: s.isRequiredJourney,
    })),
    untestedRoutes,
    untestedCriticalRequirements,
  };
}

/**
 * Return baseline or full-matrix responsive viewport definitions from quality-gates.json.
 * @param {{ fullMatrix?: boolean, viewports?: Array<{ width: number, height: number, label?: string }> }} [options]
 * @returns {Array<{ width: number, height: number, label: string }>}
 */
export function getResponsiveViewports(options = {}) {
  if (Array.isArray(options.viewports) && options.viewports.length > 0) {
    return options.viewports.map((v) => ({
      width: v.width,
      height: v.height,
      label: v.label || `viewport-${v.width}`,
    }));
  }
  const policy = loadVerifyPolicy();
  const list = options.fullMatrix ? policy?.viewports?.fullMatrix : policy?.viewports?.baseline;
  if (Array.isArray(list) && list.length > 0) {
    return list.map((v) => ({ ...v }));
  }
  return options.fullMatrix
    ? [
        { width: 320, height: 568, label: "mobile-320" },
        { width: 360, height: 800, label: "mobile-360" },
        { width: 390, height: 844, label: "mobile-390" },
        { width: 768, height: 1024, label: "tablet-768" },
        { width: 1024, height: 768, label: "laptop-1024" },
        { width: 1440, height: 900, label: "desktop-1440" },
        { width: 1920, height: 1080, label: "wide-1920" },
      ]
    : [
        { width: 320, height: 568, label: "mobile-320" },
        { width: 390, height: 844, label: "mobile-390" },
        { width: 768, height: 1024, label: "tablet-768" },
        { width: 1440, height: 900, label: "desktop-1440" },
      ];
}

/**
 * Browser-context responsive inspection script:
 * - Root horizontal overflow & offending elements (excluding legitimate internally scrollable containers)
 * - Clipping (scrollWidth > clientWidth with overflow: hidden|clip)
 * - Overlapping interactive targets
 * - Fixed-header obstruction & document.elementFromPoint center-point hit-test occlusion
 *
 * @param {{ tolerance?: number }} [arg]
 */
function browserInspectResponsive(arg = {}) {
  const doc = globalThis.document;
  const win = globalThis.window;
  if (!doc || !win) return null;

  const tolerance = typeof arg?.tolerance === "number" ? arg.tolerance : 1;
  const rootEl = doc.documentElement;
  const innerWidth = win.innerWidth || rootEl.clientWidth;
  const innerHeight = win.innerHeight || rootEl.clientHeight;
  const rootScrollWidth = rootEl.scrollWidth || innerWidth;

  function buildSel(el) {
    if (!el) return null;
    if (el.id) return `#${el.id}`;
    const testId = el.getAttribute?.("data-testid");
    if (testId) return `[data-testid="${testId}"]`;
    return el.tagName ? el.tagName.toLowerCase() : null;
  }

  function isVisible(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.hasAttribute("hidden") || el.getAttribute("aria-hidden") === "true") return false;
    const st = win.getComputedStyle(el);
    if (st.display === "none" || st.visibility === "hidden" || parseFloat(st.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }

  function hasScrollableAncestorWithinViewport(el) {
    let cur = el.parentElement;
    while (cur && cur !== doc.body && cur !== rootEl) {
      const st = win.getComputedStyle(cur);
      if (st.overflowX === "auto" || st.overflowX === "scroll") {
        const cr = cur.getBoundingClientRect();
        if (cr.right <= innerWidth + tolerance && cr.left >= -tolerance) {
          return true;
        }
      }
      cur = cur.parentElement;
    }
    return false;
  }

  const overflowingElements = [];
  const clippedElements = [];
  const fixedHeaders = [];

  for (const el of Array.from(doc.querySelectorAll("body *"))) {
    if (!isVisible(el)) continue;
    const st = win.getComputedStyle(el);
    const rect = el.getBoundingClientRect();

    // Fixed/sticky header bars at top of viewport
    if ((st.position === "fixed" || st.position === "sticky") && rect.top <= 4 && rect.height >= 16 && rect.height <= innerHeight * 0.5 && rect.width >= innerWidth * 0.5) {
      fixedHeaders.push({
        selector: buildSel(el),
        left: rect.left,
        top: rect.top,
        right: rect.right,
        bottom: rect.bottom,
      });
    }

    // Overflowing outside viewport (excluding children of legitimate scroll containers)
    if ((rect.right > innerWidth + tolerance || rect.left < -tolerance) && !hasScrollableAncestorWithinViewport(el)) {
      overflowingElements.push({
        selector: buildSel(el),
        left: Math.round(rect.left),
        right: Math.round(rect.right),
        overflowPx: Math.round(Math.max(rect.right - innerWidth, -rect.left, 0)),
      });
    }

    // Clipping detection (overflow: hidden/clip with scrollWidth > clientWidth)
    const isSelfScrollable = st.overflowX === "auto" || st.overflowX === "scroll";
    const isEllipsis = st.textOverflow === "ellipsis" && st.whiteSpace === "nowrap";
    const isSrOnly = el.clientWidth <= 2 && el.clientHeight <= 2;
    if (!isSelfScrollable && !isEllipsis && !isSrOnly && el.getAttribute("data-allow-clip") !== "true") {
      if ((st.overflowX === "hidden" || st.overflowX === "clip") && el.clientWidth > 0 && el.scrollWidth > el.clientWidth + tolerance) {
        clippedElements.push({
          selector: buildSel(el),
          axis: "x",
          scrollWidth: el.scrollWidth,
          clientWidth: el.clientWidth,
        });
      }
    }
  }

  // Interactive elements for overlap + fixed-header obstruction + hit-test occlusion
  const interactiveNodes = Array.from(
    doc.querySelectorAll("button, a[href], input:not([type='hidden']), select, textarea, summary, [role='button'], [role='tab'], [role='menuitem'], [role='switch'], [role='checkbox'], [role='radio'], [role='combobox']"),
  )
    .filter(isVisible)
    .slice(0, 150);

  const overlappingPairs = [];
  const fixedHeaderObstructions = [];
  const occludedTargets = [];

  const rects = interactiveNodes.map((el) => ({ el, sel: buildSel(el), rect: el.getBoundingClientRect() }));

  for (let i = 0; i < rects.length; i += 1) {
    const a = rects[i];
    for (let j = i + 1; j < rects.length; j += 1) {
      const b = rects[j];
      if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
      const interW = Math.min(a.rect.right, b.rect.right) - Math.max(a.rect.left, b.rect.left);
      const interH = Math.min(a.rect.bottom, b.rect.bottom) - Math.max(a.rect.top, b.rect.top);
      if (interW > 2 && interH > 2) {
        overlappingPairs.push({ a: a.sel, b: b.sel, overlapPx: Math.round(interW * interH) });
      }
    }

    const cx = a.rect.left + a.rect.width / 2;
    const cy = a.rect.top + a.rect.height / 2;
    if (cx >= 0 && cx <= innerWidth && cy >= 0 && cy <= innerHeight && typeof doc.elementFromPoint === "function") {
      const hit = doc.elementFromPoint(cx, cy);
      if (hit && hit !== a.el && !a.el.contains(hit) && !hit.contains(a.el)) {
        const hitInFixedHeader = fixedHeaders.some(
          (h) => cx >= h.left && cx <= h.right && cy >= h.top && cy <= h.bottom,
        );
        if (hitInFixedHeader) {
          fixedHeaderObstructions.push({ selector: a.sel, occludedBy: buildSel(hit) });
        } else {
          occludedTargets.push({ selector: a.sel, occludedBy: buildSel(hit) });
        }
      }
    }
  }

  return {
    innerWidth,
    innerHeight,
    rootScrollWidth,
    horizontalOverflowPx: Math.max(0, rootScrollWidth - innerWidth),
    overflowingElements,
    clippedElements,
    overlappingPairs,
    fixedHeaderObstructions,
    occludedTargets,
  };
}

/**
 * Analyze a measured responsive viewport snapshot and emit canonical issues.
 * @param {Record<string, any>} snapshot
 * @param {{ route?: string, viewport: { width: number, height: number, deviceScaleFactor?: number }, tolerance?: number, evidence?: string[] }} context
 * @returns {{ passed: boolean, horizontalOverflowPx: number, issues: Array<Record<string, any>> }}
 */
export function analyzeResponsiveSnapshot(snapshot, context) {
  const route = context?.route || "/";
  const vp = context?.viewport || { width: snapshot?.innerWidth || 390, height: snapshot?.innerHeight || 844, deviceScaleFactor: 1 };
  const tolerance = typeof context?.tolerance === "number" ? context.tolerance : 1;
  const evidence = Array.isArray(context?.evidence) ? context.evidence : [];
  const issues = [];

  if (!snapshot) {
    return { passed: false, horizontalOverflowPx: 0, issues };
  }

  // Exclude internally scrollable containers if a mock snapshot included raw containers
  const rawOverflowing = Array.isArray(snapshot.overflowingElements) ? snapshot.overflowingElements : [];
  const offendingOverflow = rawOverflowing.filter((item) => !item?.withinScrollContainer && !item?.isScrollContainer);
  const rawOverflowPx = Math.max(0, (snapshot.rootScrollWidth ?? snapshot.innerWidth) - (snapshot.innerWidth ?? vp.width));
  const horizontalOverflowPx =
    offendingOverflow.length === 0 && snapshot.onlyInternalScrollContainers ? 0 : rawOverflowPx;

  if (horizontalOverflowPx > tolerance || offendingOverflow.length > 0) {
    issues.push(
      createVerificationIssue({
        id: `resp-overflow-${vp.width}`,
        ruleId: "RESPONSIVE_HORIZONTAL_OVERFLOW",
        category: "responsive",
        severity: vp.width <= 390 ? "CRITICAL" : "MAJOR",
        status: "CONFIRMED",
        route,
        viewport: vp,
        target: offendingOverflow[0]?.selector
          ? { role: null, accessibleName: null, selector: offendingOverflow[0].selector, tagName: null }
          : null,
        expected: `Zero horizontal overflow (scrollWidth <= ${vp.width}px) at ${vp.width}x${vp.height}`,
        observed: `Horizontal overflow of ${horizontalOverflowPx}px detected (${offendingOverflow.length} offending element(s))`,
        reproduction: [`Navigate to ${route}`, `Resize viewport to ${vp.width}x${vp.height}`],
        evidence,
        criticalRequirement: vp.width === 320,
        recommendedCorrection: "Use min-width: 0 on grid/flex children or wrap wide tables/code in overflow-x: auto containers",
      }),
    );
  }

  for (const clip of Array.isArray(snapshot.clippedElements) ? snapshot.clippedElements : []) {
    issues.push(
      createVerificationIssue({
        id: `resp-clip-${vp.width}-${String(clip.selector || "el").replace(/[^a-zA-Z0-9_-]/g, "-")}`.slice(0, 64),
        ruleId: "RESPONSIVE_CONTENT_CLIPPING",
        category: "responsive",
        severity: "MAJOR",
        status: "CONFIRMED",
        route,
        viewport: vp,
        target: { role: null, accessibleName: null, selector: clip.selector ?? null, tagName: null },
        expected: "Visible text and controls fit without overflow: hidden clipping",
        observed: `Element ${clip.selector || "unknown"} clipped (scrollWidth ${clip.scrollWidth} > clientWidth ${clip.clientWidth})`,
        reproduction: [`Navigate to ${route}`, `Resize viewport to ${vp.width}x${vp.height}`],
        evidence,
        criticalRequirement: false,
        recommendedCorrection: "Allow wrapping or responsive sizing instead of clipping content with overflow: hidden",
      }),
    );
  }

  for (const overlap of Array.isArray(snapshot.overlappingPairs) ? snapshot.overlappingPairs : []) {
    issues.push(
      createVerificationIssue({
        id: `resp-overlap-${vp.width}-${String(overlap.a || "a").replace(/[^a-zA-Z0-9_-]/g, "-")}`.slice(0, 64),
        ruleId: "RESPONSIVE_INTERACTIVE_OVERLAP",
        category: "responsive",
        severity: "MAJOR",
        status: "CONFIRMED",
        route,
        viewport: vp,
        target: { role: null, accessibleName: null, selector: overlap.a ?? null, tagName: null },
        expected: "Interactive targets do not overlap geometrically",
        observed: `Interactive targets ${overlap.a} and ${overlap.b} overlap (${overlap.overlapPx}px^2)`,
        reproduction: [`Navigate to ${route}`, `Resize viewport to ${vp.width}x${vp.height}`],
        evidence,
        criticalRequirement: false,
        recommendedCorrection: "Adjust flex/grid gap or responsive layout stacking so targets do not collide",
      }),
    );
  }

  for (const obs of Array.isArray(snapshot.fixedHeaderObstructions) ? snapshot.fixedHeaderObstructions : []) {
    issues.push(
      createVerificationIssue({
        id: `resp-header-${vp.width}-${String(obs.selector || "t").replace(/[^a-zA-Z0-9_-]/g, "-")}`.slice(0, 64),
        ruleId: "RESPONSIVE_FIXED_HEADER_OBSTRUCTION",
        category: "responsive",
        severity: "MAJOR",
        status: "CONFIRMED",
        route,
        viewport: vp,
        target: { role: null, accessibleName: null, selector: obs.selector ?? null, tagName: null },
        expected: "Interactive controls are not obscured by fixed/sticky headers",
        observed: `Fixed header (${obs.occludedBy || "header"}) obstructs ${obs.selector}`,
        reproduction: [`Navigate to ${route}`, `Resize viewport to ${vp.width}x${vp.height}`],
        evidence,
        criticalRequirement: false,
        recommendedCorrection: "Add top padding/scroll-margin-top or reduce fixed header height",
      }),
    );
  }

  for (const occ of Array.isArray(snapshot.occludedTargets) ? snapshot.occludedTargets : []) {
    issues.push(
      createVerificationIssue({
        id: `resp-occluded-${vp.width}-${String(occ.selector || "t").replace(/[^a-zA-Z0-9_-]/g, "-")}`.slice(0, 64),
        ruleId: "RESPONSIVE_TARGET_OCCLUDED",
        category: "responsive",
        severity: "MAJOR",
        status: "CONFIRMED",
        route,
        viewport: vp,
        target: { role: null, accessibleName: null, selector: occ.selector ?? null, tagName: null },
        expected: "Control center point passes document.elementFromPoint hit test",
        observed: `Center of ${occ.selector} is occluded by ${occ.occludedBy || "another element"}`,
        reproduction: [`Navigate to ${route}`, `Resize viewport to ${vp.width}x${vp.height}`],
        evidence,
        criticalRequirement: false,
        recommendedCorrection: "Fix z-index stacking or pointer-events/positioning of overlapping layer",
      }),
    );
  }

  return {
    passed: issues.length === 0,
    horizontalOverflowPx,
    issues,
  };
}

/**
 * Inspect responsive layout across baseline [320,390,768,1440] or fullMatrix [320,360,390,768,1024,1440,1920].
 * Captures PNG screenshots into `<project>/.formforge/evidence/screenshots/` when captureScreenshots=true and projectDir is set.
 *
 * @param {Record<string, any>} pageHandle
 * @param {{
 *   route?: string,
 *   fullMatrix?: boolean,
 *   viewports?: Array<{ width: number, height: number, label?: string }>,
 *   tolerance?: number,
 *   captureScreenshots?: boolean,
 *   fullPageScreenshots?: boolean,
 *   projectDir?: string | null,
 * }} [options]
 */
export async function inspectResponsiveMatrix(pageHandle, options = {}) {
  if (!pageHandle || typeof pageHandle.setViewport !== "function" || typeof pageHandle.evaluate !== "function") {
    throw badArgs("inspectResponsiveMatrix requires a valid pageHandle with setViewport() and evaluate()");
  }

  const route = options.route || "/";
  const viewports = getResponsiveViewports({ fullMatrix: Boolean(options.fullMatrix), viewports: options.viewports });
  const tolerance = typeof options.tolerance === "number" ? options.tolerance : 1;

  let screenshotsDir = null;
  if (options.captureScreenshots && options.projectDir) {
    const runtimePaths = getRuntimePaths(options.projectDir);
    screenshotsDir = path.join(runtimePaths.evidence, "screenshots");
    ensureDir(screenshotsDir, { projectDir: options.projectDir });
  }

  const results = [];
  const screenshots = [];
  const allIssues = [];

  for (const vp of viewports) {
    await pageHandle.setViewport({ width: vp.width, height: vp.height, deviceScaleFactor: 1 });

    const vpEvidence = [];
    if (screenshotsDir && typeof pageHandle.captureScreenshot === "function") {
      const filename = `${routeSlug(route)}-${vp.width}x${vp.height}.png`;
      const absShotPath = path.join(screenshotsDir, filename);
      await pageHandle.captureScreenshot(absShotPath, { fullPage: Boolean(options.fullPageScreenshots) });
      const relPointer = `.formforge/evidence/screenshots/${filename}`;
      screenshots.push({ width: vp.width, height: vp.height, label: vp.label, path: absShotPath, pointer: relPointer });
      vpEvidence.push(relPointer);
    }

    const raw = await pageHandle.evaluate(browserInspectResponsive, {
      op: "inspectResponsive",
      viewport: vp,
      tolerance,
    });

    const analyzed = analyzeResponsiveSnapshot(raw, {
      route,
      viewport: { width: vp.width, height: vp.height, deviceScaleFactor: 1 },
      tolerance,
      evidence: vpEvidence,
    });

    results.push({
      width: vp.width,
      height: vp.height,
      label: vp.label,
      passed: analyzed.passed,
      horizontalOverflowPx: analyzed.horizontalOverflowPx,
      issueCount: analyzed.issues.length,
    });
    allIssues.push(...analyzed.issues);
  }

  return {
    route,
    fullMatrix: Boolean(options.fullMatrix),
    viewportsTested: results.map((r) => r.width),
    results,
    screenshots,
    issues: allIssues,
    ok: allIssues.length === 0,
  };
}
