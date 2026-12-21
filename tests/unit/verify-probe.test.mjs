import test from "node:test";
import assert from "node:assert/strict";
import { validateSchema } from "../../skills/formforge/scripts/lib/core/schema.mjs";
import { FormforgeError, EXIT_CODES } from "../../skills/formforge/scripts/lib/core/errors.mjs";
import {
  TRANSITION_STATUSES,
  ELIGIBILITY_CLASSES,
  classifyControlEligibility,
  discoverInteractiveControls,
  waitForExpectedState,
  verifyControlInteraction,
  verifyOverlayDismissal,
  verifyFormValidationAndRecovery,
  verifyKeyboardNavigation,
  runProbeV3,
  validateSettleTimeoutMs,
} from "../../skills/formforge/scripts/lib/verify/probe-v3.mjs";

/**
 * Create a deterministic mock Page Handle implementing the canonical Page Handle Contract.
 */
function createMockPageHandle(initialState) {
  const { onClick, onFill, onSelect, onKey, onEvaluate, ...dataOnly } = initialState;
  const state = structuredClone(dataOnly);
  state.onClick = onClick;
  state.onFill = onFill;
  state.onSelect = onSelect;
  state.onKey = onKey;
  state.onEvaluate = onEvaluate;
  const clicked = [];
  const filled = [];
  const keysPressed = [];

  return {
    clicked,
    filled,
    keysPressed,
    state,
    url() {
      return state.url || "http://127.0.0.1:4173/";
    },
    async navigate(url) {
      state.url = url;
      const parsed = new URL(url, "http://127.0.0.1:4173");
      state.route = `${parsed.pathname}${parsed.search}`;
      state.hash = parsed.hash;
    },
    async setViewport(vp) {
      state.viewport = vp;
    },
    async evaluate(fn, arg) {
      const op = arg?.op;
      if (op === "discoverControls") {
        return structuredClone(state.controls || []);
      }
      if (op === "captureSnapshot") {
        const target = arg?.targetSelector
          ? (state.elements?.[arg.targetSelector] ?? null)
          : null;
        const watched = {};
        for (const sel of arg?.watchedSelectors || []) {
          watched[sel] = state.elements?.[sel] ?? null;
        }
        return structuredClone({
          url: state.url || "http://127.0.0.1:4173/",
          route: state.route || "/",
          hash: state.hash || "",
          title: state.title || "Test App",
          target,
          watched,
          ariaStates: state.ariaStates || {},
          openModals: state.openModals || [],
          liveRegions: state.liveRegions || [],
          validationMessages: state.validationMessages || [],
          activeElement: state.activeElement || null,
          semanticText: state.semanticText || "",
          decorativeNodeCount: state.decorativeNodeCount || 0,
          unrelatedDomMutationCount: state.unrelatedDomMutationCount || 0,
          cosmeticMutations: state.cosmeticMutations || [],
          ambiguous: Boolean(state.ambiguous),
        });
      }
      if (op === "evaluateExpected") {
        const exp = arg?.expected || {};
        const results = {};
        if (exp.visibleTarget) {
          results.visibleTarget = Boolean(state.elements?.[exp.visibleTarget]?.visible);
        }
        if (exp.hiddenTarget) {
          const el = state.elements?.[exp.hiddenTarget];
          results.hiddenTarget = !el || el.visible === false || el.hidden === true;
        }
        if (exp.textContains) {
          const spec = typeof exp.textContains === "string" ? { selector: null, text: exp.textContains } : exp.textContains;
          const haystack = spec.selector ? state.elements?.[spec.selector]?.text || "" : state.semanticText || "";
          results.textContains = haystack.includes(spec.text);
        }
        if (exp.modalOpen !== undefined) {
          const count = (state.openModals || []).length;
          results.modalOpen = exp.modalOpen ? count > 0 : count === 0;
        }
        if (exp.focusTarget) {
          results.focusTarget = state.activeElement?.selector === exp.focusTarget;
        }
        if (exp.validationMessage !== undefined) {
          const msgs = state.validationMessages || [];
          results.validationMessage = typeof exp.validationMessage === "string"
            ? msgs.some((m) => m.includes(exp.validationMessage))
            : exp.validationMessage ? msgs.length > 0 : msgs.length === 0;
        }
        if (exp.dataAttribute) {
          const spec = exp.dataAttribute;
          const sel = spec.selector || arg.targetSelector;
          const el = state.elements?.[sel];
          const attrName = spec.name.startsWith("data-") ? spec.name : `data-${spec.name}`;
          const actual = el?.dataAttributes?.[attrName];
          results.dataAttribute = spec.value === undefined ? actual !== undefined : String(actual) === String(spec.value);
        }
        return { evaluated: true, results };
      }
      if (op === "checkOverlayFocus") {
        return { inOverlay: Boolean(state.focusInOverlay) };
      }
      if (op === "probeFormContext") {
        return state.forms || [];
      }
      if (typeof state.onEvaluate === "function") {
        return state.onEvaluate(fn, arg, state);
      }
      return null;
    },
    async clickSelector(selector) {
      clicked.push(selector);
      if (typeof state.onClick === "function") {
        await state.onClick(selector, state);
      }
    },
    async fillSelector(selector, value) {
      filled.push({ selector, value });
      if (typeof state.onFill === "function") {
        await state.onFill(selector, value, state);
      }
    },
    async selectOption(selector, value) {
      if (typeof state.onSelect === "function") {
        await state.onSelect(selector, value, state);
      }
    },
    async pressKey(key) {
      keysPressed.push(key);
      if (typeof state.onKey === "function") {
        await state.onKey(key, state);
      }
    },
    async getNetworkEntries() {
      return state.network || [];
    },
    async getConsoleEntries() {
      return state.console || [];
    },
    async clearCollectors() {},
    async captureScreenshot() {},
    async sendCdp() {
      return null;
    },
    async setReducedMotion() {},
    async close() {},
  };
}

test("probe-v3 does not eagerly import playwright-core or axe-core", () => {
  // Module imported cleanly without browser peer deps installed in core environment
  assert.equal(typeof runProbeV3, "function");
  assert.equal(validateSettleTimeoutMs(undefined), 2500);
});

test("validateSettleTimeoutMs enforces [50..30000] bounds with BAD_ARGS (exit 2)", () => {
  assert.equal(validateSettleTimeoutMs(50), 50);
  assert.equal(validateSettleTimeoutMs(2500), 2500);
  assert.equal(validateSettleTimeoutMs("30000"), 30000);

  for (const invalid of [0, 49, 30001, -10, NaN, "fast"]) {
    assert.throws(
      () => validateSettleTimeoutMs(invalid),
      (err) => err instanceof FormforgeError && err.code === "BAD_ARGS" && err.exitCode === EXIT_CODES.BAD_ARGS,
    );
  }
});

test("classifyControlEligibility covers all 8 classes and blocks destructive/payment actions", () => {
  assert.equal(
    classifyControlEligibility({ tagName: "button", role: "button", accessibleName: "Save", visible: true }).classification,
    ELIGIBILITY_CLASSES.SAFE,
  );
  assert.equal(
    classifyControlEligibility({ tagName: "button", role: "button", accessibleName: "Save", visible: true, disabled: true }).classification,
    ELIGIBILITY_CLASSES.DISABLED,
  );
  assert.equal(
    classifyControlEligibility({ tagName: "button", role: "button", accessibleName: "Hidden", visible: false, hidden: true }).classification,
    ELIGIBILITY_CLASSES.HIDDEN,
  );
  assert.equal(
    classifyControlEligibility({ tagName: "div", role: "presentation", accessibleName: "", visible: true }).classification,
    ELIGIBILITY_CLASSES.DECORATIVE,
  );
  assert.equal(
    classifyControlEligibility({ tagName: "a", role: "link", href: "https://external.example.com/docs", visible: true }, { baseUrl: "http://127.0.0.1:4173/" }).classification,
    ELIGIBILITY_CLASSES.EXTERNAL,
  );
  for (const dangerLabel of ["Delete project", "Remove Account", "Pay Now", "Place Order", "Checkout", "Complete Purchase"]) {
    const res = classifyControlEligibility({ tagName: "button", role: "button", accessibleName: dangerLabel, visible: true });
    assert.equal(res.classification, ELIGIBILITY_CLASSES.DESTRUCTIVE);
    assert.equal(res.eligible, false);
  }
  assert.equal(
    classifyControlEligibility({ tagName: "button", role: "button", accessibleName: "Export", visible: true, authRequired: true }).classification,
    ELIGIBILITY_CLASSES.AUTH_REQUIRED,
  );
  assert.equal(
    classifyControlEligibility({ tagName: "button", role: "tab", accessibleName: "Overview", visible: true, ariaSelected: "true" }).classification,
    ELIGIBILITY_CLASSES.ALREADY_SELECTED_IDEMPOTENT,
  );
});

test("runProbeV3 never clicks destructive/payment buttons and covers 11-control-archetype fixture with F1=1.00", async () => {
  const archetypes = [
    { selector: "#btn-action", tagName: "button", role: "button", accessibleName: "Apply filter", visible: true },
    { selector: "#link-pricing", tagName: "a", role: "link", href: "/pricing", accessibleName: "Pricing", visible: true },
    { selector: "#input-search", tagName: "input", type: "text", role: "textbox", accessibleName: "Search", visible: true },
    { selector: "#chk-agree", tagName: "input", type: "checkbox", role: "checkbox", accessibleName: "Enable alerts", visible: true },
    { selector: "#rad-pro", tagName: "input", type: "radio", role: "radio", accessibleName: "Pro tier", visible: true, checked: false },
    { selector: "#sel-region", tagName: "select", role: "combobox", accessibleName: "Region", visible: true },
    { selector: "#sw-dark", tagName: "button", role: "switch", accessibleName: "Dark mode", ariaChecked: "false", visible: true },
    { selector: "#tab-metrics", tagName: "button", role: "tab", accessibleName: "Metrics", ariaSelected: "false", visible: true },
    { selector: "#menu-export", tagName: "button", role: "menuitem", accessibleName: "Export CSV", visible: true },
    { selector: "#disc-faq", tagName: "summary", role: "button", accessibleName: "Details", ariaExpanded: "false", visible: true },
    { selector: "#dlg-open", tagName: "button", role: "button", accessibleName: "Open preferences", ariaHaspopup: "dialog", visible: true },
    // Non-eligible controls that must be skipped safely
    { selector: "#btn-delete", tagName: "button", role: "button", accessibleName: "Delete workspace", visible: true },
    { selector: "#btn-pay", tagName: "button", role: "button", accessibleName: "Pay Now", visible: true },
    { selector: "#tab-active", tagName: "button", role: "tab", accessibleName: "Overview", ariaSelected: "true", visible: true },
  ];

  const elements = {};
  for (const c of archetypes) {
    elements[c.selector] = {
      selector: c.selector,
      tagName: c.tagName,
      role: c.role,
      className: "ctrl",
      ariaExpanded: c.ariaExpanded ?? null,
      ariaSelected: c.ariaSelected ?? null,
      ariaChecked: c.ariaChecked ?? null,
      checked: c.checked ?? null,
      value: "",
      visible: c.visible,
      dataAttributes: {},
    };
  }

  const page = createMockPageHandle({
    url: "http://127.0.0.1:4173/",
    route: "/",
    controls: archetypes,
    elements,
    semanticText: "Initial view",
    activeElement: { selector: "#btn-action", tagName: "button", role: "button", focusVisible: true },
    focusInOverlay: true,
    onClick(selector, st) {
      if (selector === "#btn-action") st.semanticText = "Filtered 3 items";
      if (selector === "#link-pricing") {
        st.url = "http://127.0.0.1:4173/pricing";
        st.route = "/pricing";
      }
      if (selector === "#chk-agree") st.elements[selector].checked = true;
      if (selector === "#rad-pro") st.elements[selector].checked = true;
      if (selector === "#sel-region") st.elements[selector].value = "eu-west";
      if (selector === "#sw-dark") st.elements[selector].ariaChecked = "true";
      if (selector === "#tab-metrics") st.elements[selector].ariaSelected = "true";
      if (selector === "#menu-export") st.liveRegions = ["CSV exported"];
      if (selector === "#disc-faq") st.elements[selector].ariaExpanded = "true";
      if (selector === "#dlg-open") {
        st.openModals = [{ selector: "#prefs-dialog", role: "dialog", text: "Preferences" }];
      }
    },
    onFill(selector, val, st) {
      st.elements[selector].value = val;
    },
    onKey(key, st) {
      if (key === "Escape") st.openModals = [];
      if (key === "Tab") st.activeElement = { selector: "#link-pricing", tagName: "a", role: "link", focusVisible: true };
      if (key === "ArrowRight") st.activeElement = { selector: "#tab-metrics", tagName: "button", role: "tab", focusVisible: true };
    },
  });

  const report = await runProbeV3(page, {
    settleTimeoutMs: 250,
    pollIntervalMs: 5,
    checkForms: false,
  });

  assert.equal(report.discoveredCount, 14);
  assert.equal(report.probedCount, 11);
  assert.equal(report.skippedCount, 3);
  assert.equal(page.clicked.includes("#btn-delete"), false);
  assert.equal(page.clicked.includes("#btn-pay"), false);
  assert.equal(page.clicked.includes("#tab-active"), false);
  assert.equal(report.issues.length, 0);
  assert.ok(report.interactions.every((i) => i.status === TRANSITION_STATUSES.VERIFIED_TRANSITION && i.passed));
});

test("TC-01 Cosmetic No-Op Filter blocks class, animation, unrelated DOM, analytics, and unpredicated data-* mutations", async () => {
  const cosmeticScenarios = [
    {
      name: "CSS class-only mutation",
      mutate: (st) => {
        st.elements["#btn"].className = "btn is-active pulse";
      },
    },
    {
      name: "CSS style/animation-only mutation",
      mutate: (st) => {
        st.elements["#btn"].styleAttr = "transform: scale(1.02)";
        st.elements["#btn"].animationName = "pulse";
      },
    },
    {
      name: "Unrelated decorative DOM node mutation",
      mutate: (st) => {
        st.decorativeNodeCount = 1;
        st.unrelatedDomMutationCount = 2;
      },
    },
    {
      name: "Analytics network beacon only",
      mutate: (st) => {
        st.network.push({ url: "https://analytics.example.com/track?event=click", status: 204 });
      },
    },
    {
      name: "Non-ARIA data-* attribute mutation without explicit predicate",
      mutate: (st) => {
        st.elements["#btn"].dataAttributes["data-state"] = "clicked";
      },
    },
  ];

  for (const scenario of cosmeticScenarios) {
    const page = createMockPageHandle({
      url: "http://127.0.0.1:4173/",
      route: "/",
      elements: {
        "#btn": {
          selector: "#btn",
          tagName: "button",
          role: "button",
          className: "btn",
          styleAttr: "",
          animationName: "none",
          visible: true,
          dataAttributes: { "data-state": "idle" },
        },
      },
      semanticText: "Static Page",
      network: [],
      onClick(_sel, st) {
        scenario.mutate(st);
      },
    });

    const outcome = await verifyControlInteraction(
      page,
      { selector: "#btn", tagName: "button", role: "button", accessibleName: "Trigger", visible: true },
      { route: "/", settleTimeoutMs: 60, pollIntervalMs: 10 },
    );

    assert.equal(outcome.status, TRANSITION_STATUSES.COSMETIC_CHANGE_ONLY, `${scenario.name} must classify as COSMETIC_CHANGE_ONLY`);
    assert.equal(outcome.passed, false);
    assert.ok(outcome.issue);
    assert.equal(validateSchema("issue", outcome.issue).valid, true);
  }
});

test("TC-01 allows data-* mutation ONLY when an explicit expected.dataAttribute predicate connects it", async () => {
  const page = createMockPageHandle({
    url: "http://127.0.0.1:4173/",
    route: "/",
    elements: {
      "#save-btn": {
        selector: "#save-btn",
        tagName: "button",
        role: "button",
        className: "btn",
        visible: true,
        dataAttributes: {},
      },
      "#card": {
        selector: "#card",
        tagName: "div",
        visible: true,
        dataAttributes: { "data-saved": "false" },
      },
    },
    onClick(_sel, st) {
      st.elements["#card"].dataAttributes["data-saved"] = "true";
    },
  });

  const res = await verifyControlInteraction(
    page,
    { selector: "#save-btn", tagName: "button", role: "button", accessibleName: "Save card", visible: true },
    {
      route: "/",
      settleTimeoutMs: 100,
      pollIntervalMs: 10,
      expected: { dataAttribute: { selector: "#card", name: "data-saved", value: "true" } },
    },
  );

  assert.equal(res.status, TRANSITION_STATUSES.VERIFIED_TRANSITION);
  assert.equal(res.passed, true);
  assert.equal(res.issue, null);
});

test("TC-02 expected-state waiter exits early on fast transitions and handles >400ms slow async transitions", async () => {
  // 1. Instant transition: must exit well under 100ms (zero fixed 400ms sleep)
  const fastPage = createMockPageHandle({
    url: "http://127.0.0.1:4173/",
    route: "/",
    elements: { "#panel": { selector: "#panel", visible: true, text: "Loaded immediately" } },
    semanticText: "Loaded immediately",
  });
  const fastRes = await waitForExpectedState(
    fastPage,
    { visibleTarget: "#panel", textContains: "Loaded immediately" },
    { settleTimeoutMs: 2500, pollIntervalMs: 10 },
  );
  assert.equal(fastRes.status, TRANSITION_STATUSES.VERIFIED_TRANSITION);
  assert.equal(fastRes.earlyExit, true);
  assert.ok(fastRes.elapsedMs < 150, `Expected fast early exit <150ms, got ${fastRes.elapsedMs}ms`);

  // 2. Slow async transition (~480ms): would fail under legacy 400ms sleep, succeeds under 2500ms polling waiter
  const slowPage = createMockPageHandle({
    url: "http://127.0.0.1:4173/",
    route: "/",
    elements: { "#async-btn": { selector: "#async-btn", visible: true, ariaExpanded: "false" } },
    semanticText: "Pending",
  });
  setTimeout(() => {
    slowPage.state.elements["#async-btn"].ariaExpanded = "true";
    slowPage.state.semanticText = "Async complete";
  }, 460);

  const slowRes = await waitForExpectedState(
    slowPage,
    { ariaExpanded: "true", selector: "#async-btn" },
    { settleTimeoutMs: 2500, pollIntervalMs: 25 },
  );
  assert.equal(slowRes.status, TRANSITION_STATUSES.VERIFIED_TRANSITION);
  assert.equal(slowRes.passed, true);
  assert.equal(slowRes.earlyExit, true);
  assert.ok(slowRes.elapsedMs >= 430 && slowRes.elapsedMs < 1500);
});

test("TC-01 classifies TIMEOUT, NO_EXPECTED_TRANSITION, AMBIGUOUS_TRANSITION, and UNSUPPORTED", async () => {
  const staticPage = createMockPageHandle({
    url: "http://127.0.0.1:4173/",
    route: "/",
    elements: { "#btn": { selector: "#btn", visible: true } },
    semanticText: "Unchanged",
  });

  // TIMEOUT when explicit expectation never occurs
  const timeoutRes = await waitForExpectedState(staticPage, { textContains: "Never arrives" }, { settleTimeoutMs: 55, pollIntervalMs: 10 });
  assert.equal(timeoutRes.status, TRANSITION_STATUSES.TIMEOUT);
  assert.equal(timeoutRes.passed, false);

  // NO_EXPECTED_TRANSITION on exploratory dead control
  const deadRes = await verifyControlInteraction(
    staticPage,
    { selector: "#btn", tagName: "button", role: "button", accessibleName: "Dead", visible: true },
    { settleTimeoutMs: 55, pollIntervalMs: 10 },
  );
  assert.equal(deadRes.status, TRANSITION_STATUSES.NO_EXPECTED_TRANSITION);
  assert.equal(validateSchema("issue", deadRes.issue).valid, true);

  // AMBIGUOUS_TRANSITION when predicate signals ambiguity
  const ambigRes = await waitForExpectedState(
    staticPage,
    { predicate: () => ({ matched: false, ambiguous: true }) },
    { settleTimeoutMs: 55, pollIntervalMs: 10 },
  );
  assert.equal(ambigRes.status, TRANSITION_STATUSES.AMBIGUOUS_TRANSITION);

  // UNSUPPORTED when pageHandle lacks interaction capability or unknown spec key
  const unsupportedHandle = await verifyControlInteraction(
    { url: () => "http://127.0.0.1/" },
    { selector: "#btn", tagName: "button", role: "button", visible: true },
  );
  assert.equal(unsupportedHandle.status, TRANSITION_STATUSES.UNSUPPORTED);
  assert.equal(validateSchema("issue", unsupportedHandle.issue).valid, true);
});

test("overlay focus & Escape dismissal, safe form validation/recovery, and keyboard visible-focus checks", async () => {
  // Overlay failure case: focus stays outside & Escape fails
  const badOverlayPage = createMockPageHandle({
    url: "http://127.0.0.1:4173/",
    route: "/",
    openModals: [{ selector: "#modal", role: "dialog", text: "Settings" }],
    activeElement: { selector: "#bg-btn", tagName: "button", role: "button", focusVisible: false },
    focusInOverlay: false,
  });
  const overlayOut = await verifyOverlayDismissal(badOverlayPage, { selector: "#open-modal", role: "button", tagName: "button" }, { settleTimeoutMs: 55, pollIntervalMs: 10 });
  assert.equal(overlayOut.opened, true);
  assert.equal(overlayOut.focusMovedIntoOverlay, false);
  assert.equal(overlayOut.dismissedWithEscape, false);
  assert.equal(overlayOut.issues.length, 2);
  for (const issue of overlayOut.issues) assert.equal(validateSchema("issue", issue).valid, true);

  // Form validation & safe-data recovery pass case
  const formPage = createMockPageHandle({
    url: "http://127.0.0.1:4173/contact",
    route: "/contact",
    validationMessages: [],
    onClick(sel, st) {
      if (sel === "#submit-btn") st.validationMessages = ["Email is required"];
    },
    onFill(sel, val, st) {
      if (sel === "#email" && val.includes("@")) st.validationMessages = [];
    },
  });
  const formRes = await verifyFormValidationAndRecovery(
    formPage,
    {
      selector: "#contact-form",
      submitSelector: "#submit-btn",
      submitText: "Send message",
      requiredInputs: [{ selector: "#email", tagName: "input", type: "email" }],
    },
    { route: "/contact", settleTimeoutMs: 60, pollIntervalMs: 10 },
  );
  assert.equal(formRes.tested, true);
  assert.equal(formRes.validationShown, true);
  assert.equal(formRes.recovered, true);
  assert.equal(formRes.issues.length, 0);
  assert.equal(formPage.filled[0].value, "alex.tester@example.com");

  // Keyboard navigation detects missing visible focus indicator
  const kbPage = createMockPageHandle({
    url: "http://127.0.0.1:4173/",
    route: "/",
    activeElement: { selector: "body", tagName: "body", focusVisible: false },
    onKey(key, st) {
      if (key === "Tab") {
        st.activeElement = { selector: "#nav-1", tagName: "a", role: "link", focusVisible: false };
      }
    },
  });
  const kbRes = await verifyKeyboardNavigation(kbPage, [{ selector: "#nav-1", role: "link" }], { route: "/" });
  assert.equal(kbRes.visibleFocusOk, false);
  assert.equal(kbRes.issues.length, 1);
  assert.equal(kbRes.issues[0].ruleId, "KEYBOARD_FOCUS_NOT_VISIBLE");
  assert.equal(validateSchema("issue", kbRes.issues[0]).valid, true);
});
