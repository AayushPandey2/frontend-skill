import { describe, it } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";

import { createBrowserBackend } from "../../skills/formforge/scripts/lib/verify/backend.mjs";
import {
  verifyControlInteraction,
  verifyFormValidationAndRecovery,
  TRANSITION_STATUSES,
} from "../../skills/formforge/scripts/lib/verify/probe-v3.mjs";

function startServer(html) {
  const server = http.createServer((req, res) => {
    const pathname = new URL(req.url, "http://127.0.0.1").pathname;
    if (pathname === "/nav-target") {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      res.end("<!doctype html><html><body><main><h1>Navigated Target</h1></main></body></html>");
      return;
    }
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    res.end(html);
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

const ARCHETYPE_FIXTURE_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Eleven Control Archetype Benchmark</title>
  <style>
    body { font-family: sans-serif; margin: 24px; color: #111827; background: #ffffff; }
    .row { display: flex; flex-wrap: wrap; gap: 16px; margin-bottom: 16px; align-items: center; }
    .cosmetic-pulse { outline: 2px solid #2563eb; background: #dbeafe; }
    [hidden] { display: none !important; }
    [role="dialog"], [role="menu"] { border: 1px solid #374151; padding: 12px; background: #f9fafb; }
  </style>
</head>
<body>
  <main>
    <h1>Frontier III Eleven Control Archetypes (Working + Broken)</h1>

    <!-- 1. Navigation -->
    <div class="row">
      <a id="nav-good" href="/nav-target">Working Nav Link</a>
      <a id="nav-bad" href="#noop" onclick="event.preventDefault(); this.classList.add('cosmetic-pulse')">Broken Nav Link</a>
    </div>

    <!-- 2. Button (status live output vs cosmetic class-only pulse) -->
    <div class="row">
      <button id="btn-good" type="button">Working Action</button>
      <span id="btn-good-out" role="status"></span>
      <button id="btn-bad" type="button">Cosmetic No-Op Button</button>
    </div>

    <!-- 3. Checkbox -->
    <div class="row">
      <label><input id="chk-good" type="checkbox" /> Working Checkbox</label>
      <label><input id="chk-bad" type="checkbox" /> Broken Checkbox</label>
    </div>

    <!-- 4. Radio Group -->
    <div class="row" role="radiogroup" aria-label="Plan">
      <label><input id="rad-a" type="radio" name="plan-good" value="a" checked /> Good A</label>
      <label><input id="rad-good" type="radio" name="plan-good" value="b" /> Good B</label>
      <label><input id="rad-bad-a" type="radio" name="plan-bad" value="a" checked /> Bad A</label>
      <label><input id="rad-bad" type="radio" name="plan-bad" value="b" /> Bad B</label>
    </div>

    <!-- 5. Switch -->
    <div class="row">
      <button id="sw-good" type="button" role="switch" aria-checked="false">Working Switch</button>
      <button id="sw-bad" type="button" role="switch" aria-checked="false">Broken Switch</button>
    </div>

    <!-- 6. Select -->
    <div class="row">
      <select id="sel-good" aria-label="Working Select">
        <option value="one">One</option>
        <option value="two">Two</option>
      </select>
      <select id="sel-bad" aria-label="Broken Select" data-lock="true">
        <option value="one">One</option>
        <option value="two">Two</option>
      </select>
    </div>

    <!-- 7. Tabs -->
    <div class="row">
      <div role="tablist">
        <button id="tab-good-1" type="button" role="tab" aria-selected="true" aria-controls="panel-good-1">Good Tab 1</button>
        <button id="tab-good" type="button" role="tab" aria-selected="false" aria-controls="panel-good-2">Good Tab 2</button>
        <button id="tab-bad-1" type="button" role="tab" aria-selected="true" aria-controls="panel-bad-1">Bad Tab 1</button>
        <button id="tab-bad" type="button" role="tab" aria-selected="false" aria-controls="panel-bad-2">Bad Tab 2</button>
      </div>
      <div id="panel-good-1" role="tabpanel">Good Panel 1</div>
      <div id="panel-good-2" role="tabpanel" hidden>Good Panel 2 Content</div>
      <div id="panel-bad-1" role="tabpanel">Bad Panel 1</div>
      <div id="panel-bad-2" role="tabpanel" hidden>Bad Panel 2 Content</div>
    </div>

    <!-- 8. Disclosure -->
    <div class="row">
      <button id="disc-good" type="button" aria-expanded="false" aria-controls="disc-good-body">Working Disclosure</button>
      <div id="disc-good-body" hidden>Expanded details</div>
      <button id="disc-bad" type="button" aria-expanded="false" aria-controls="disc-bad-body">Broken Disclosure</button>
      <div id="disc-bad-body" hidden>Never opens</div>
    </div>

    <!-- 9. Menu -->
    <div class="row">
      <button id="menu-good" type="button" aria-haspopup="menu" aria-expanded="false" aria-controls="menu-good-list">Working Menu</button>
      <div id="menu-good-list" role="menu" hidden><button type="button" role="menuitem">Duplicate</button></div>
      <button id="menu-bad" type="button" aria-haspopup="menu" aria-expanded="false" aria-controls="menu-bad-list">Broken Menu</button>
      <div id="menu-bad-list" role="menu" hidden><button type="button" role="menuitem">Unused</button></div>
    </div>

    <!-- 10. Dialog -->
    <div class="row">
      <button id="dlg-good" type="button" aria-haspopup="dialog" aria-controls="dlg-good-panel">Working Dialog</button>
      <div id="dlg-good-panel" role="dialog" aria-modal="true" hidden>
        <h2>Dialog Title</h2>
        <button id="dlg-good-close" type="button">Close</button>
      </div>
      <button id="dlg-bad" type="button" aria-haspopup="dialog" aria-controls="dlg-bad-panel">Broken Dialog</button>
      <div id="dlg-bad-panel" role="dialog" aria-modal="true" hidden>
        <h2>Broken Dialog</h2>
      </div>
    </div>

    <!-- 11. Forms (Working + Broken) -->
    <form id="form-good" novalidate>
      <label for="fg-email">Work Email</label>
      <input id="fg-email" name="email" type="email" required />
      <button id="fg-submit" type="submit">Save Good Form</button>
      <div id="fg-msg" role="status"></div>
    </form>

    <form id="form-bad" novalidate>
      <label for="fb-email">Broken Email</label>
      <input id="fb-email" name="email" type="text" aria-required="true" />
      <button id="fb-submit" type="submit">Save Broken Form</button>
    </form>
  </main>

  <script>
    document.getElementById("btn-good").addEventListener("click", () => {
      document.getElementById("btn-good-out").textContent = "Saved!";
    });
    document.getElementById("btn-bad").addEventListener("click", (e) => {
      e.currentTarget.classList.add("cosmetic-pulse");
      e.currentTarget.dataset.clicked = "1";
    });
    document.getElementById("chk-bad").addEventListener("click", (e) => {
      e.preventDefault();
      e.currentTarget.classList.add("cosmetic-pulse");
    });
    document.getElementById("rad-bad").addEventListener("click", (e) => {
      e.preventDefault();
    });
    document.getElementById("sw-good").addEventListener("click", (e) => {
      const next = e.currentTarget.getAttribute("aria-checked") !== "true";
      e.currentTarget.setAttribute("aria-checked", String(next));
    });
    document.getElementById("sw-bad").addEventListener("click", (e) => {
      e.currentTarget.classList.add("cosmetic-pulse");
    });
    document.getElementById("sel-bad").addEventListener("change", (e) => {
      e.currentTarget.value = "one";
    });
    document.getElementById("tab-good").addEventListener("click", () => {
      document.getElementById("tab-good-1").setAttribute("aria-selected", "false");
      document.getElementById("tab-good").setAttribute("aria-selected", "true");
      document.getElementById("panel-good-1").hidden = true;
      document.getElementById("panel-good-2").hidden = false;
    });
    document.getElementById("tab-bad").addEventListener("click", (e) => {
      e.currentTarget.classList.add("cosmetic-pulse");
    });
    document.getElementById("disc-good").addEventListener("click", (e) => {
      const btn = e.currentTarget;
      const body = document.getElementById("disc-good-body");
      const exp = btn.getAttribute("aria-expanded") === "true";
      btn.setAttribute("aria-expanded", String(!exp));
      body.hidden = exp;
    });
    document.getElementById("disc-bad").addEventListener("click", (e) => {
      e.currentTarget.classList.add("cosmetic-pulse");
    });
    document.getElementById("menu-good").addEventListener("click", (e) => {
      const btn = e.currentTarget;
      const list = document.getElementById("menu-good-list");
      const exp = btn.getAttribute("aria-expanded") === "true";
      btn.setAttribute("aria-expanded", String(!exp));
      list.hidden = exp;
    });
    document.getElementById("menu-bad").addEventListener("click", (e) => {
      e.currentTarget.classList.add("cosmetic-pulse");
    });
    document.getElementById("dlg-good").addEventListener("click", () => {
      const dlg = document.getElementById("dlg-good-panel");
      dlg.hidden = false;
      document.getElementById("dlg-good-close").focus();
    });
    document.getElementById("dlg-good-close").addEventListener("click", () => {
      document.getElementById("dlg-good-panel").hidden = true;
    });
    document.getElementById("dlg-bad").addEventListener("click", (e) => {
      e.currentTarget.classList.add("cosmetic-pulse");
    });
    document.getElementById("form-good").addEventListener("submit", (e) => {
      e.preventDefault();
      const input = document.getElementById("fg-email");
      const msg = document.getElementById("fg-msg");
      if (!input.value || !input.checkValidity()) {
        input.setAttribute("aria-invalid", "true");
        msg.textContent = "Please enter a valid work email.";
      } else {
        input.setAttribute("aria-invalid", "false");
        msg.textContent = "Work email saved.";
      }
    });
    document.getElementById("fg-email").addEventListener("input", () => {
      const input = document.getElementById("fg-email");
      if (input.checkValidity()) {
        input.setAttribute("aria-invalid", "false");
      }
    });
    document.getElementById("form-bad").addEventListener("submit", (e) => {
      e.preventDefault();
      document.getElementById("fb-submit").classList.add("cosmetic-pulse");
    });
  </script>
</body>
</html>`;

describe("Live Chromium 11-control-archetype benchmark (alpha.5)", () => {
  it("detects broken/cosmetic-no-op controls and verifies working controls with high Precision/Recall/F1", async (t) => {
    const { server, baseUrl } = await startServer(ARCHETYPE_FIXTURE_HTML);
    const backend = await createBrowserBackend({ url: baseUrl });
    t.after(async () => {
      await backend.close();
      await new Promise((res) => server.close(res));
    });

    const cases = [
      { archetype: "navigation", selector: "#nav-good", tagName: "a", expected: { route: "/nav-target" }, groundTruthWorking: true },
      { archetype: "navigation", selector: "#nav-bad", tagName: "a", expected: { route: "/nav-target" }, groundTruthWorking: false },
      { archetype: "button", selector: "#btn-good", tagName: "button", expected: { textContains: { selector: "#btn-good-out", value: "Saved!" } }, groundTruthWorking: true },
      { archetype: "button", selector: "#btn-bad", tagName: "button", expected: { textContains: { selector: "#btn-good-out", value: "Never" } }, groundTruthWorking: false },
      { archetype: "checkbox", selector: "#chk-good", tagName: "input", type: "checkbox", expected: null, groundTruthWorking: true },
      { archetype: "checkbox", selector: "#chk-bad", tagName: "input", type: "checkbox", expected: null, groundTruthWorking: false },
      { archetype: "radio", selector: "#rad-good", tagName: "input", type: "radio", expected: null, groundTruthWorking: true },
      { archetype: "radio", selector: "#rad-bad", tagName: "input", type: "radio", expected: null, groundTruthWorking: false },
      { archetype: "switch", selector: "#sw-good", tagName: "button", role: "switch", expected: { ariaChecked: "true" }, groundTruthWorking: true },
      { archetype: "switch", selector: "#sw-bad", tagName: "button", role: "switch", expected: { ariaChecked: "true" }, groundTruthWorking: false },
      { archetype: "select", selector: "#sel-good", tagName: "select", selectValue: "two", expected: null, groundTruthWorking: true },
      { archetype: "select", selector: "#sel-bad", tagName: "select", selectValue: "two", expected: null, groundTruthWorking: false },
      { archetype: "tabs", selector: "#tab-good", tagName: "button", role: "tab", expected: { ariaSelected: "true", visibleTarget: "#panel-good-2" }, groundTruthWorking: true },
      { archetype: "tabs", selector: "#tab-bad", tagName: "button", role: "tab", expected: { ariaSelected: "true", visibleTarget: "#panel-bad-2" }, groundTruthWorking: false },
      { archetype: "disclosure", selector: "#disc-good", tagName: "button", expected: { ariaExpanded: "true", visibleTarget: "#disc-good-body" }, groundTruthWorking: true },
      { archetype: "disclosure", selector: "#disc-bad", tagName: "button", expected: { ariaExpanded: "true", visibleTarget: "#disc-bad-body" }, groundTruthWorking: false },
      { archetype: "menu", selector: "#menu-good", tagName: "button", expected: { ariaExpanded: "true", visibleTarget: "#menu-good-list" }, groundTruthWorking: true },
      { archetype: "menu", selector: "#menu-bad", tagName: "button", expected: { ariaExpanded: "true", visibleTarget: "#menu-bad-list" }, groundTruthWorking: false },
      { archetype: "dialog", selector: "#dlg-good", tagName: "button", ariaHaspopup: "dialog", expected: { modalOpen: true, visibleTarget: "#dlg-good-panel" }, groundTruthWorking: true },
      { archetype: "dialog", selector: "#dlg-bad", tagName: "button", ariaHaspopup: "dialog", expected: { modalOpen: true, visibleTarget: "#dlg-bad-panel" }, groundTruthWorking: false },
    ];

    const page = await backend.openPage();
    t.after(async () => page.close());

    const results = [];
    for (const c of cases) {
      await page.navigate(baseUrl);
      const outcome = await verifyControlInteraction(
        page,
        {
          selector: c.selector,
          tagName: c.tagName,
          type: c.type || null,
          role: c.role || null,
          ariaHaspopup: c.ariaHaspopup || null,
        },
        {
          route: "/",
          expected: c.expected,
          settleTimeoutMs: 500,
          pollIntervalMs: 25,
          selectValue: c.selectValue,
        },
      );
      const detectedBroken = !outcome.passed;
      const actualBroken = !c.groundTruthWorking;
      results.push({
        archetype: c.archetype,
        selector: c.selector,
        groundTruthWorking: c.groundTruthWorking,
        status: outcome.status,
        passed: outcome.passed,
        tp: actualBroken && detectedBroken ? 1 : 0,
        fp: !actualBroken && detectedBroken ? 1 : 0,
        tn: !actualBroken && !detectedBroken ? 1 : 0,
        fn: actualBroken && !detectedBroken ? 1 : 0,
      });
    }

    // Archetype 11: Working form vs Broken form
    await page.navigate(baseUrl);
    const formGood = await verifyFormValidationAndRecovery(
      page,
      { selector: "#form-good", requiredInputs: [{ selector: "#fg-email", type: "email" }], submitSelector: "#fg-submit", submitText: "Save Good Form" },
      { route: "/", settleTimeoutMs: 500, pollIntervalMs: 25 },
    );
    const formGoodOk = formGood.tested && formGood.validationShown && formGood.recovered && formGood.issues.length === 0;

    const formBad = await verifyFormValidationAndRecovery(
      page,
      { selector: "#form-bad", requiredInputs: [{ selector: "#fb-email", type: "text" }], submitSelector: "#fb-submit", submitText: "Save Broken Form" },
      { route: "/", settleTimeoutMs: 500, pollIntervalMs: 25 },
    );
    const formBadOk = formBad.tested && formBad.validationShown && formBad.recovered && formBad.issues.length === 0;

    results.push({
      archetype: "form",
      selector: "#form-good",
      groundTruthWorking: true,
      status: formGoodOk ? TRANSITION_STATUSES.VERIFIED_TRANSITION : TRANSITION_STATUSES.NO_EXPECTED_TRANSITION,
      passed: formGoodOk,
      tp: 0,
      fp: formGoodOk ? 0 : 1,
      tn: formGoodOk ? 1 : 0,
      fn: 0,
    });
    results.push({
      archetype: "form",
      selector: "#form-bad",
      groundTruthWorking: false,
      status: formBadOk ? TRANSITION_STATUSES.VERIFIED_TRANSITION : TRANSITION_STATUSES.NO_EXPECTED_TRANSITION,
      passed: formBadOk,
      tp: !formBadOk ? 1 : 0,
      fp: 0,
      tn: 0,
      fn: formBadOk ? 1 : 0,
    });

    const tp = results.reduce((s, r) => s + r.tp, 0);
    const fp = results.reduce((s, r) => s + r.fp, 0);
    const tn = results.reduce((s, r) => s + r.tn, 0);
    const fn = results.reduce((s, r) => s + r.fn, 0);
    const precision = tp + fp > 0 ? tp / (tp + fp) : 1;
    const recall = tp + fn > 0 ? tp / (tp + fn) : 1;
    const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;

    console.log("ARCHETYPES_METRICS", JSON.stringify({ total: results.length, tp, fp, tn, fn, precision, recall, f1 }));
    assert.equal(results.length, 22);
    assert.ok(precision >= 0.9, `Expected precision >= 0.9, got ${precision}`);
    assert.ok(recall >= 0.9, `Expected recall >= 0.9, got ${recall}`);
    assert.ok(f1 >= 0.9, `Expected F1 >= 0.9, got ${f1}`);
  });
});
