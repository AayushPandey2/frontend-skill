/**
 * Real-browser functional, route, responsive, accessibility, performance,
 * brief-adherence, and multimodal visual-packet evaluators for Formforge v6.0.0-beta.1.
 *
 * Reuses Formforge v6 canonical verification primitives — ZERO duplicate browser frameworks:
 * - lib/verify/backend.mjs (createBrowserBackend)
 * - lib/verify/probe-v3.mjs (runProbeV3, inspectResponsiveMatrix)
 * - lib/verify/a11y.mjs (runA11yVerification)
 * - lib/verify/perf.mjs (collectPerformanceMetrics)
 * - lib/verify/contact-sheet.mjs (generateContactSheet)
 */
import fs from "node:fs";
import path from "node:path";
import { hashBufferSha256, writeAtomic, writeJsonAtomic } from "../../skills/formforge/scripts/lib/core/io.mjs";
import { safeSlug } from "../../skills/formforge/scripts/lib/core/paths.mjs";
import { createBrowserBackend } from "../../skills/formforge/scripts/lib/verify/backend.mjs";
import { inspectResponsiveMatrix, runProbeV3 } from "../../skills/formforge/scripts/lib/verify/probe-v3.mjs";
import { runA11yVerification } from "../../skills/formforge/scripts/lib/verify/a11y.mjs";
import { collectPerformanceMetrics } from "../../skills/formforge/scripts/lib/verify/perf.mjs";
import { generateContactSheet } from "../../skills/formforge/scripts/lib/verify/contact-sheet.mjs";
import { startBenchmarkServer, collectEnvironmentMetadata } from "./isolation.mjs";

export const EVALUATOR_VERSION = "1.2.0";

/**
 * Poll a state-transition predicate until truthy or timeout (zero arbitrary fixed sleep).
 */
async function waitForCondition(page, predicateFn, arg, { timeoutMs = 2500, pollMs = 30 } = {}) {
  const deadline = Date.now() + timeoutMs;
  let lastResult = null;
  while (Date.now() < deadline) {
    lastResult = await page.evaluate(predicateFn, arg);
    if (lastResult && lastResult.ok) return { timedOut: false, result: lastResult };
    await new Promise((r) => setTimeout(r, pollMs));
  }
  return { timedOut: true, result: lastResult };
}

/**
 * Execute one task-specific functional interaction using real DOM events and
 * state-transition-aware waiters. Distinguishes timeouts from assertion failures.
 */
async function runTaskInteraction(page, interaction, { timeoutMs = 2500 } = {}) {
  const started = Date.now();
  try {
    const exists = await page.evaluate((sel) => Boolean(document.querySelector(sel)), interaction.selector);
    if (!exists) {
      return {
        id: interaction.id,
        route: interaction.route,
        kind: interaction.kind,
        selector: interaction.selector,
        critical: Boolean(interaction.critical),
        status: "FAILED",
        failureType: "ELEMENT_NOT_FOUND",
        message: `Selector "${interaction.selector}" not found on route "${interaction.route}".`,
        durationMs: Date.now() - started,
      };
    }

    const beforeSnapshot = await page.evaluate((sel) => {
      const el = document.querySelector(sel);
      return {
        bodyTextLen: document.body.innerText.length,
        bodyHtml: document.body.innerHTML,
        attrState: el
          ? {
              ariaPressed: el.getAttribute("aria-pressed"),
              ariaExpanded: el.getAttribute("aria-expanded"),
              ariaSelected: el.getAttribute("aria-selected"),
            }
          : null,
      };
    }, interaction.selector);

    if (["form", "search", "range"].includes(interaction.kind) && interaction.value !== undefined && interaction.value !== null) {
      await page.evaluate(
        ({ sel, val, kind }) => {
          const el = document.querySelector(sel);
          if (!el) return;
          el.focus();
          el.value = String(val);
          el.dispatchEvent(new Event("input", { bubbles: true }));
          el.dispatchEvent(new Event("change", { bubbles: true }));
          if (kind === "form" && el.form) {
            el.form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
          }
        },
        { sel: interaction.selector, val: interaction.value, kind: interaction.kind },
      );
    } else {
      await page.evaluate((sel) => {
        const el = document.querySelector(sel);
        if (!el) return;
        el.focus();
        el.click();
      }, interaction.selector);
    }

    const waitRes = await waitForCondition(
      page,
      (spec) => {
        const el = document.querySelector(spec.selector);
        if (spec.expectedAttribute && el) {
          const actual = el.getAttribute(spec.expectedAttribute.name);
          if (actual === spec.expectedAttribute.value) return { ok: true, detail: `${spec.expectedAttribute.name}=${actual}` };
          return { ok: false, detail: `Expected ${spec.expectedAttribute.name}=${spec.expectedAttribute.value}, got ${actual}` };
        }
        if (spec.waitSelector) {
          const target = document.querySelector(spec.waitSelector);
          if (!target) return { ok: false, detail: `waitSelector "${spec.waitSelector}" not matched yet` };
          if (spec.expectedText) {
            const text = (target.textContent || "").toLowerCase();
            if (text.includes(spec.expectedText.toLowerCase())) {
              return { ok: true, detail: `Matched expected text "${spec.expectedText}"` };
            }
            return { ok: false, detail: `Waiting for text "${spec.expectedText}" in "${spec.waitSelector}" (got "${text.trim().slice(0, 80)}")` };
          }
          return { ok: true, detail: `waitSelector "${spec.waitSelector}" matched` };
        }
        const afterAttr = el
          ? {
              ariaPressed: el.getAttribute("aria-pressed"),
              ariaExpanded: el.getAttribute("aria-expanded"),
              ariaSelected: el.getAttribute("aria-selected"),
            }
          : null;
        const attrChanged = JSON.stringify(afterAttr) !== JSON.stringify(spec.before.attrState);
        const domChanged = document.body.innerHTML !== spec.before.bodyHtml;
        const routeChanged = location.pathname !== spec.beforeRoute;
        if (attrChanged || domChanged || routeChanged) {
          return { ok: true, detail: routeChanged ? `navigated:${location.pathname}` : attrChanged ? "aria-state-changed" : "dom-mutated" };
        }
        return { ok: false, detail: "No observable DOM, ARIA, or route transition detected" };
      },
      {
        selector: interaction.selector,
        waitSelector: interaction.waitSelector || null,
        expectedText: interaction.expectedText || null,
        expectedAttribute: interaction.expectedAttribute || null,
        before: beforeSnapshot,
        beforeRoute: interaction.route,
      },
      { timeoutMs },
    );

    if (waitRes.timedOut) {
      return {
        id: interaction.id,
        route: interaction.route,
        kind: interaction.kind,
        selector: interaction.selector,
        critical: Boolean(interaction.critical),
        status: "FAILED",
        failureType: "TIMEOUT",
        message: waitRes.result?.detail || `Timed out after ${timeoutMs}ms waiting for outcome.`,
        durationMs: Date.now() - started,
      };
    }

    return {
      id: interaction.id,
      route: interaction.route,
      kind: interaction.kind,
      selector: interaction.selector,
      critical: Boolean(interaction.critical),
      status: "PASSED",
      failureType: null,
      message: waitRes.result?.detail || "Outcome verified.",
      durationMs: Date.now() - started,
    };
  } catch (err) {
    return {
      id: interaction.id,
      route: interaction.route,
      kind: interaction.kind,
      selector: interaction.selector,
      critical: Boolean(interaction.critical),
      status: "FAILED",
      failureType: "EXECUTION_ERROR",
      message: err instanceof Error ? err.message : String(err),
      durationMs: Date.now() - started,
    };
  }
}

/**
 * Evaluate brief adherence deterministically from rendered text/DOM and required routes.
 */
export function evaluateBriefAdherence({ task, routeTexts = {}, testedRoutes = [], functionalChecks = [] }) {
  const missingRequirements = [];
  const incorrectRequirements = [];
  const acceptableCreativeInterpretations = [];
  const unnecessaryComplexity = [];
  const creativeEnhancements = [];

  const requiredRoutes = task.requiredRoutes || ["/"];
  let checked = 0;
  let satisfied = 0;

  for (const r of requiredRoutes) {
    checked += 1;
    if (testedRoutes.includes(r)) {
      satisfied += 1;
    } else {
      missingRequirements.push(`Missing required route: ${r}`);
    }
  }

  const combinedText = Object.values(routeTexts).join(" ").toLowerCase();
  const keywords = Array.isArray(task.briefKeywords) && task.briefKeywords.length > 0
    ? task.briefKeywords
    : task.contentRequirements || [];

  for (const kw of keywords) {
    checked += 1;
    if (combinedText.includes(String(kw).toLowerCase())) {
      satisfied += 1;
    } else {
      missingRequirements.push(`Expected brief content signal "${kw}" not observed in rendered text.`);
    }
  }

  for (const check of functionalChecks) {
    checked += 1;
    if (check.status === "PASSED") {
      satisfied += 1;
    } else if (check.failureType === "ELEMENT_NOT_FOUND") {
      missingRequirements.push(`Missing required interaction element "${check.selector}" (${check.id}).`);
    } else {
      incorrectRequirements.push(`Interaction "${check.id}" did not produce expected outcome: ${check.message}`);
    }
  }

  const score = checked > 0 ? Math.round((satisfied / checked) * 1000) / 10 : null;
  return {
    status: checked > 0 ? "EVALUATED" : "UNAVAILABLE",
    score,
    checkedRequirements: checked,
    satisfiedRequirements: satisfied,
    missingRequirements,
    incorrectRequirements,
    acceptableCreativeInterpretations,
    unnecessaryComplexity,
    creativeEnhancements,
  };
}

/**
 * Assemble a reproducible visual evaluation packet and optionally aggregate
 * one or more independent multimodal critic reports (measuring inter-run spread).
 */
export function evaluateVisualEvidence({ task, screenshots = [], contactSheetPath = null, outDir, visualEvalReports = [] }) {
  const packetEntries = screenshots.map((s) => {
    const buf = fs.existsSync(s.path) ? fs.readFileSync(s.path) : null;
    return {
      route: s.route,
      viewport: s.viewport,
      path: s.path,
      sha256: buf ? hashBufferSha256(buf) : null,
      bytes: buf ? buf.byteLength : 0,
    };
  });

  const packet = {
    schemaVersion: "1.0.0",
    taskId: task.id,
    title: task.title,
    designBrief: task.designBrief,
    visualEvaluationCriteria: task.visualEvaluationCriteria,
    contactSheetPath,
    screenshots: packetEntries,
    createdAt: new Date().toISOString(),
  };

  let packetPath = null;
  if (outDir) {
    packetPath = path.join(outDir, "visual-eval-packet.json");
    writeJsonAtomic(packetPath, packet);
  }

  const validReports = (Array.isArray(visualEvalReports) ? visualEvalReports : []).filter(
    (r) => r && typeof r === "object" && typeof r.visualQualityScore === "number",
  );

  if (validReports.length === 0) {
    return {
      status: "UNAVAILABLE",
      visualQualityScore: null,
      distinctivenessScore: null,
      confidence: "NONE",
      evidenceCount: packetEntries.length,
      evaluatorCount: 0,
      packetPath,
      reason: "No multimodal visual evaluator report provided; deterministic CSS heuristics are never substituted for visual judgment.",
      preservedReports: [],
    };
  }

  const scores = validReports.map((r) => r.visualQualityScore).sort((a, b) => a - b);
  const avgVisual = scores.reduce((a, b) => a + b, 0) / scores.length;
  const spread = scores.length > 1 ? Math.round((scores[scores.length - 1] - scores[0]) * 10) / 10 : 0;

  const distinctScores = validReports
    .map((r) => r.distinctivenessScore)
    .filter((v) => typeof v === "number");
  const avgDistinct = distinctScores.length > 0
    ? distinctScores.reduce((a, b) => a + b, 0) / distinctScores.length
    : null;

  return {
    status: "EVALUATED",
    visualQualityScore: Math.round(avgVisual * 10) / 10,
    distinctivenessScore: avgDistinct !== null ? Math.round(avgDistinct * 10) / 10 : null,
    confidence: validReports[0].confidence || "MEDIUM",
    evidenceCount: packetEntries.length,
    evaluatorCount: validReports.length,
    scoreSpread: spread,
    unstableScoring: spread > 15,
    packetPath,
    preservedReports: validReports,
    limitations:
      spread > 15
        ? [`High inter-run visual evaluator spread (${spread} points) indicates scoring instability.`]
        : [],
  };
}

/**
 * Run a full real-browser evaluation of `projectDir` against `task` across `viewports`.
 * Reuses Formforge's live CDP/Playwright backend, Probe v3, responsive matrix, a11y, perf,
 * and contact-sheet utilities cleanly.
 */
export async function evaluateProjectInBrowser({
  projectDir,
  task,
  viewports,
  outDir,
  settleTimeoutMs = 2500,
  visualEvalReports = [],
}) {
  fs.mkdirSync(outDir, { recursive: true });
  const screenshotsDir = path.join(outDir, "screenshots");
  fs.mkdirSync(screenshotsDir, { recursive: true });

  const srv = await startBenchmarkServer(projectDir);
  let backend = null;
  let page = null;

  const screenshots = [];
  const routeResults = [];
  const routeTexts = {};
  const functionalChecks = [];
  let totalOverflow = 0;
  let totalClipped = 0;
  let totalResponsiveChecks = 0;
  let primaryRouteFailed = false;
  let historyBackVerified = false;
  let a11yAggregate = {
    status: "EVALUATED",
    wcagContrastFailures: 0,
    blockerCount: 0,
    criticalCount: 0,
    majorCount: 0,
    evaluatedPairs: 0,
    axeExecuted: false,
    apcaAdvisory: null,
    issues: [],
  };
  let perfAggregate = {
    status: "EVALUATED",
    consoleErrorCount: 0,
    networkErrorCount: 0,
    transferBytes: 0,
    domContentLoadedMs: null,
    loadMs: null,
    cls: null,
    resourceCount: 0,
    runtimeCrash: false,
    consoleErrors: [],
    networkErrors: [],
  };

  try {
    backend = await createBrowserBackend({
      url: srv.url,
      dir: projectDir,
      backend: "auto",
      projectDir,
    });

    if (backend.tier === "static-only") {
      const env = collectEnvironmentMetadata({ verificationTier: "static-only" });
      return {
        ok: false,
        verificationTier: "static-only",
        executionMode: "STATIC_ONLY",
        environment: env,
        routeReport: { status: "UNAVAILABLE" },
        functionalReport: { status: "UNAVAILABLE" },
        responsiveReport: { status: "UNAVAILABLE" },
        accessibilityReport: { status: "UNAVAILABLE" },
        performanceReport: { status: "UNAVAILABLE" },
        briefReport: { status: "UNAVAILABLE" },
        visualReport: evaluateVisualEvidence({ task, screenshots: [], outDir, visualEvalReports }),
        screenshots: [],
        contactSheetPath: null,
      };
    }

    page = await backend.openPage();
    const env = collectEnvironmentMetadata({
      browserInfo: {
        name: backend.tier === "live-playwright" ? "chromium-playwright" : "chromium-cdp",
        version: backend.browserVersion || null,
        executablePath: backend.executablePath || null,
        axeAvailable: false,
      },
      verificationTier: backend.tier,
    });

    const requiredRoutes = task.requiredRoutes || ["/"];
    for (let rIdx = 0; rIdx < requiredRoutes.length; rIdx += 1) {
      const route = requiredRoutes[rIdx];
      const targetUrl = new URL(route, srv.url).href;
      try {
        await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
        await page.navigate(targetUrl);
        await waitForCondition(page, () => ({ ok: document.readyState === "complete" }), null, { timeoutMs: settleTimeoutMs });
      } catch (err) {
        routeResults.push({ route, ok: false, error: err instanceof Error ? err.message : String(err) });
        if (rIdx === 0) primaryRouteFailed = true;
        continue;
      }

      const bodyCheck = await page.evaluate(() => ({
        textLen: (document.body?.innerText || "").trim().length,
        textSample: (document.body?.innerText || "").slice(0, 6000),
      }));
      routeTexts[route] = bodyCheck.textSample;
      const routeOk = bodyCheck.textLen > 0;
      routeResults.push({ route, ok: routeOk, textLength: bodyCheck.textLen });
      if (!routeOk && rIdx === 0) primaryRouteFailed = true;

      // Multi-viewport responsive check + PNG screenshot capture at EVERY selected viewport
      const respRes = await inspectResponsiveMatrix(page, {
        route,
        fullMatrix: false,
        viewports,
        captureScreenshots: false,
        projectDir,
      });
      totalResponsiveChecks += viewports.length;
      for (const iss of respRes.issues || []) {
        if (String(iss.ruleId || "").toLowerCase().includes("overflow")) totalOverflow += 1;
        else totalClipped += 1;
      }

      for (const vp of viewports) {
        await page.setViewport({ width: vp.width, height: vp.height, deviceScaleFactor: 1 });
        const shotFile = path.join(
          screenshotsDir,
          `${safeSlug(route === "/" ? "index" : route)}-${vp.label}-${vp.width}x${vp.height}.png`,
        );
        if (typeof page.captureScreenshot === "function") {
          await page.captureScreenshot(shotFile);
          screenshots.push({
            route,
            viewport: vp.label,
            width: vp.width,
            height: vp.height,
            path: shotFile,
          });
        }
      }

      // Reset to desktop for accessibility, performance, and functional tests
      await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });

      const a11yRes = await runA11yVerification(page, {
        projectDir,
        route,
        viewport: { width: 1440, height: 900 },
        includeReducedMotion: false,
      });
      a11yAggregate.wcagContrastFailures += a11yRes.contrast?.wcagNormative?.failedCount || 0;
      a11yAggregate.evaluatedPairs += a11yRes.contrast?.wcagNormative?.evaluatedCount || 0;
      a11yAggregate.axeExecuted = a11yAggregate.axeExecuted || Boolean(a11yRes.axe?.executed);
      if (!a11yAggregate.apcaAdvisory && a11yRes.contrast?.apcaAdvisory) {
        a11yAggregate.apcaAdvisory = a11yRes.contrast.apcaAdvisory;
      }
      for (const iss of a11yRes.issues || []) {
        a11yAggregate.issues.push(iss);
        if (iss.severity === "BLOCKER") a11yAggregate.blockerCount += 1;
        else if (iss.severity === "CRITICAL") a11yAggregate.criticalCount += 1;
        else if (iss.severity === "MAJOR") a11yAggregate.majorCount += 1;
      }

      if (rIdx === 0) {
        const perfRes = await collectPerformanceMetrics(page, { route });
        const nav = perfRes.navigation || {};
        const resObj = perfRes.resources && !Array.isArray(perfRes.resources) ? perfRes.resources : {};
        const clsObs = perfRes.observers?.cls || {};
        const docBytes = typeof nav.documentTransferBytes === "number" ? nav.documentTransferBytes : null;
        const resBytes = typeof resObj.totalTransferBytes === "number" ? resObj.totalTransferBytes : null;
        perfAggregate.transferBytes = docBytes !== null || resBytes !== null ? (docBytes || 0) + (resBytes || 0) : null;
        perfAggregate.domContentLoadedMs = typeof nav.domContentLoadedMs === "number" ? nav.domContentLoadedMs : null;
        perfAggregate.loadMs = typeof nav.loadEventMs === "number" ? nav.loadEventMs : null;
        perfAggregate.cls = typeof clsObs.value === "number" ? clsObs.value : null;
        perfAggregate.resourceCount = typeof resObj.resourceCount === "number" ? resObj.resourceCount : null;
      }

      // Generic Probe v3 discovery snapshot
      const probeRes = await runProbeV3(page, {
        route,
        viewport: { width: 1440, height: 900 },
        settleTimeoutMs,
      });
      if (probeRes.issues) {
        for (const iss of probeRes.issues) {
          if (iss.category === "console") {
            perfAggregate.consoleErrorCount += 1;
            perfAggregate.consoleErrors.push(iss.observed);
          }
        }
      }

      // Task-specific functional interactions on this route
      const routeInteractions = (task.requiredInteractions || []).filter((ix) => ix.route === route);
      for (const ix of routeInteractions) {
        await page.navigate(targetUrl);
        await waitForCondition(page, () => ({ ok: document.readyState === "complete" }), null, { timeoutMs: settleTimeoutMs });
        const outcome = await runTaskInteraction(page, ix, { timeoutMs: settleTimeoutMs });
        functionalChecks.push(outcome);
      }
    }

    // Verify browser history.back() on multi-route tasks
    if (requiredRoutes.length > 1) {
      try {
        await page.navigate(new URL(requiredRoutes[0], srv.url).href);
        await page.navigate(new URL(requiredRoutes[1], srv.url).href);
        await page.evaluate(() => history.back());
        const backWait = await waitForCondition(
          page,
          (expected) => ({
            ok: expected === "/" ? location.pathname === "/" || location.pathname === "/index.html" : location.pathname === expected,
          }),
          requiredRoutes[0],
          { timeoutMs: settleTimeoutMs },
        );
        historyBackVerified = !backWait.timedOut;
      } catch {
        historyBackVerified = false;
      }
    }

    // Collect runtime console/network telemetry from Formforge page handle
    const consoleEntries =
      typeof page.getConsoleEntries === "function"
        ? page.getConsoleEntries() || []
        : typeof page.getConsoleMessages === "function"
          ? page.getConsoleMessages() || []
          : [];
    for (const m of consoleEntries) {
      if (m.tier === "EXPECTED_OR_BENIGN") continue;
      if (
        m.tier === "BLOCKING_ERROR" ||
        m.tier === "FUNCTIONAL_ERROR" ||
        m.source === "exception" ||
        m.level === "error" ||
        m.type === "error" ||
        m.type === "pageerror"
      ) {
        perfAggregate.consoleErrorCount += 1;
        perfAggregate.consoleErrors.push(m.text || m.message || String(m));
        if (m.tier === "BLOCKING_ERROR" || m.source === "exception") {
          perfAggregate.runtimeCrash = true;
        }
      }
    }

    const networkEntries =
      typeof page.getNetworkEntries === "function"
        ? page.getNetworkEntries() || []
        : typeof page.getNetworkEvents === "function"
          ? page.getNetworkEvents() || []
          : [];
    const failedRouteUrls = new Set();
    for (const ev of networkEntries) {
      const urlStr = String(ev.url || "");
      if (ev.tier === "BENIGN_ABORTED" || urlStr.includes("favicon")) continue;
      if (ev.blockingFailure || ev.status >= 400 || ev.failed) {
        perfAggregate.networkErrorCount += 1;
        perfAggregate.networkErrors.push(`${ev.status || "FAIL"} ${urlStr}`);
        if (ev.status >= 400) {
          try {
            failedRouteUrls.add(new URL(urlStr).pathname);
          } catch {
            // ignore non-URL strings
          }
        }
      }
    }
    for (const rRes of routeResults) {
      if (failedRouteUrls.has(rRes.route) && rRes.ok) {
        rRes.ok = false;
        rRes.error = `HTTP >= 400 returned for route ${rRes.route}`;
        if (rRes.route === requiredRoutes[0]) primaryRouteFailed = true;
      }
    }

    // Generate viewport contact sheet via Formforge's existing contact-sheet module
    let contactSheetPath = null;
    const primaryShots = screenshots.filter((s) => s.route === requiredRoutes[0]).slice(0, 6);
    if (primaryShots.length > 0) {
      const csPath = path.join(outDir, "contact-sheet.png");
      try {
        const csRes = await generateContactSheet(
          page,
          {
            mode: "responsive",
            title: `${task.id} — Viewports`,
            rows: [
              {
                id: safeSlug(requiredRoutes[0] === "/" ? "index" : requiredRoutes[0], "route"),
                label: requiredRoutes[0],
                cells: primaryShots.map((s) => ({
                  label: `${s.viewport} (${s.width}x${s.height})`,
                  viewportWidth: s.width,
                  imagePath: s.path,
                  fullResolutionPath: s.path,
                })),
              },
            ],
          },
          { projectDir: outDir, outputPath: csPath },
        );
        contactSheetPath = csRes.contactSheetPath || csRes.outPath || (fs.existsSync(csPath) ? csPath : null);
      } catch {
        contactSheetPath = null;
      }
    }

    const passedRoutes = routeResults.filter((r) => r.ok).map((r) => r.route);
    const failedRoutes = routeResults.filter((r) => !r.ok).map((r) => r.route);
    const passedChecks = functionalChecks.filter((c) => c.status === "PASSED").length;
    const failedChecks = functionalChecks.filter((c) => c.status === "FAILED").length;
    const timedOutChecks = functionalChecks.filter((c) => c.failureType === "TIMEOUT").length;
    const criticalFailures = functionalChecks.filter((c) => c.status === "FAILED" && c.critical).length;

    const briefReport = evaluateBriefAdherence({
      task,
      routeTexts,
      testedRoutes: passedRoutes,
      functionalChecks,
    });
    const visualReport = evaluateVisualEvidence({
      task,
      screenshots,
      contactSheetPath,
      outDir,
      visualEvalReports,
    });

    return {
      ok: !primaryRouteFailed && criticalFailures === 0,
      verificationTier: backend.tier,
      executionMode: "REAL_BROWSER",
      environment: env,
      routeReport: {
        status: "EVALUATED",
        requiredCount: requiredRoutes.length,
        passedCount: passedRoutes.length,
        passedRoutes,
        failedRoutes,
        primaryRouteFailed,
        historyBackVerified,
      },
      functionalReport: {
        status: "EVALUATED",
        totalChecks: functionalChecks.length,
        passedChecks,
        failedChecks,
        timedOutChecks,
        criticalFailures,
        checks: functionalChecks,
      },
      responsiveReport: {
        status: "EVALUATED",
        viewportsTested: viewports.length,
        totalChecks: totalResponsiveChecks,
        overflowCount: totalOverflow,
        clippedCount: totalClipped,
        screenshotsCaptured: screenshots.length,
      },
      accessibilityReport: a11yAggregate,
      performanceReport: perfAggregate,
      briefReport,
      visualReport,
      screenshots,
      contactSheetPath,
    };
  } finally {
    if (page) {
      try { await page.close(); } catch { /* ignore */ }
    }
    if (backend) {
      try { await backend.close(); } catch { /* ignore */ }
    }
    await srv.close();
  }
}
