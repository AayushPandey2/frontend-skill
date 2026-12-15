import fs from "node:fs";
import path from "node:path";
import { getThresholds, getProfiles, getPolicyBundleDigest } from "../core/config.mjs";
import { EXIT_CODES, badArgs, validationFailure } from "../core/errors.mjs";
import { sha256 } from "../core/hash.mjs";
import { ensureDir, writeJsonAtomic } from "../core/io.mjs";
import { projectWorkspaceDir, runDir } from "../core/paths.mjs";
import { assertSchema } from "../core/schema.mjs";
import { getCatalogItemById } from "../catalog/load.mjs";
import { captureEnvironmentMetadata } from "../browser/fixtures.mjs";
import { measureDomSnapshot, trackBrowserSignalsInit } from "../browser/measure.mjs";
import { captureScreenshot, evidenceScenarioDir } from "../browser/screenshot.mjs";
import { runAxeScan, withBrowserSession } from "../browser/session.mjs";
import { writeFindingsReport } from "./evidence/report.mjs";
import { getInspector, resolveInspectorSelection, STATIC_INSPECTOR_IDS } from "./registry.mjs";

function tryReadJson(filePath) {
  if (!fs.existsSync(filePath)) return null;
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    return null;
  }
}

async function probeDomUsage(page, usageRecords = []) {
  const queries = usageRecords
    .filter((r) => !r.excluded && !(r.behaviorTests || []).includes("computed-background") && r.instanceId !== "doc-body")
    .map((r) => ({
      instanceId: r.instanceId,
      assetId: r.assetId,
      expectedSelector: r.expectedSelector,
    }));

  if (queries.length === 0) return {};

  return page.evaluate((items) => {
    const out = {};
    const isVisible = (el) => {
      if (!el) return false;
      const cs = getComputedStyle(el);
      if (cs.display === "none" || cs.visibility === "hidden" || parseFloat(cs.opacity) === 0) return false;
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    };

    for (const q of items) {
      const candidates = [
        q.expectedSelector ? document.querySelector(q.expectedSelector) : null,
        document.querySelector(`[data-reference="${q.assetId}"]`),
      ].filter(Boolean);

      const matched = candidates.find(isVisible) || null;
      out[q.instanceId] = {
        visible: Boolean(matched),
        observedSelector: matched
          ? (matched.matches(`[data-reference="${q.assetId}"]`) ? `[data-reference="${q.assetId}"]` : q.expectedSelector)
          : null,
      };
    }
    return out;
  }, queries);
}

async function probeMotion(page, rDir, routePath, viewport, brief, screenshots, seenPaths) {
  const trigger = await page.$("[data-ff-motion], [data-ff-trigger], button:not([disabled])");
  const profile = brief?.motionProfile || "product";

  const beforeInfo = await page.evaluate(() => {
    const target = document.querySelector("[data-ff-motion], [data-ff-trigger], button:not([disabled])");
    const fakeEls = [...document.querySelectorAll("[data-ff-fake-motion]")].length;
    if (!target) return { hasTarget: false, fakeEls };
    const cs = getComputedStyle(target);
    return {
      hasTarget: true,
      fakeEls,
      hasDataMotion: target.hasAttribute("data-ff-motion"),
      transitionDuration: cs.transitionDuration,
      animationName: cs.animationName,
      transform: cs.transform,
      opacity: cs.opacity,
    };
  });

  if (!beforeInfo.hasTarget && profile === "quiet") {
    return { applicable: false, duplicateTracePaths: 0 };
  }

  let declaredMotionWithoutDelta = beforeInfo.fakeEls > 0;
  let deltaDetail = beforeInfo.fakeEls > 0 ? "Found [data-ff-fake-motion] element" : "ok";
  let interruptionFailed = false;
  let interruptionDetail = "ok";

  if (trigger && await trigger.isVisible()) {
    try {
      await trigger.hover();
      await page.waitForTimeout(40);
      const hoverInfo = await page.evaluate(() => {
        const target = document.querySelector("[data-ff-motion], [data-ff-trigger], button:not([disabled])");
        if (!target) return null;
        const cs = getComputedStyle(target);
        return {
          transitionDuration: cs.transitionDuration,
          animationName: cs.animationName,
          transform: cs.transform,
          opacity: cs.opacity,
          runningCount: document.getAnimations().length,
        };
      });

      const hasCssTransition = hoverInfo && parseFloat(hoverInfo.transitionDuration) > 0;
      const hasCssAnimation = hoverInfo && hoverInfo.animationName !== "none";
      const changedStyle = hoverInfo && (hoverInfo.transform !== beforeInfo.transform || hoverInfo.opacity !== beforeInfo.opacity);
      if (beforeInfo.hasDataMotion && !hasCssTransition && !hasCssAnimation && !changedStyle && (hoverInfo?.runningCount || 0) === 0) {
        declaredMotionWithoutDelta = true;
        deltaDetail = "Motion target has zero transition/animation duration and zero computed style delta";
      }

      // Rapid interruption stability (3 rapid clicks)
      for (let i = 0; i < 3; i++) {
        await trigger.click();
      }
      await page.waitForTimeout(40);
      const stillVisible = await trigger.isVisible();
      if (!stillVisible) {
        interruptionFailed = true;
        interruptionDetail = "Animated trigger disappeared after rapid interruption";
      }
    } catch (err) {
      interruptionFailed = true;
      interruptionDetail = err.message || String(err);
    }
  }

  // Emulate prefers-reduced-motion: reduce
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.waitForTimeout(30);
  const reducedState = await page.evaluate(() => {
    const running = document.getAnimations().filter((a) => {
      if (a.playState !== "running") return false;
      const dur = a.effect?.getComputedTiming?.().duration;
      return dur === "auto" || dur === Infinity || Number(dur) > 50;
    }).length;
    const unreducedEl = [...document.querySelectorAll("[data-ff-motion], [data-ff-trigger], [data-ff-unreduced]")].find((el) => {
      const cs = getComputedStyle(el);
      const td = parseFloat(cs.transitionDuration) || 0;
      const ad = parseFloat(cs.animationDuration) || 0;
      return td > 0.05 || (cs.animationName !== "none" && ad > 0.05);
    });
    return {
      running,
      unreducedSelector: unreducedEl ? unreducedEl.tagName.toLowerCase() : null,
      unreducedTransition: unreducedEl ? getComputedStyle(unreducedEl).transitionDuration : "0s",
    };
  });

  const rmDir = evidenceScenarioDir(rDir, routePath, viewport, "reduced-motion", "motion");
  const rmShotPath = path.join(rmDir, "page.png");
  let duplicateTracePaths = seenPaths.has(rmShotPath) ? 1 : 0;
  seenPaths.add(rmShotPath);
  const rmShot = await captureScreenshot(page, rmShotPath, false);
  screenshots.push(rmShot);
  await page.emulateMedia({ reducedMotion: "no-preference" });

  return {
    applicable: true,
    declaredMotionWithoutDelta,
    deltaDetail,
    interruptionFailed,
    interruptionDetail,
    reducedMotionViolated: reducedState.running > 0 || Boolean(reducedState.unreducedSelector),
    reducedMotionRunningAnimations: reducedState.running,
    reducedMotionTransitionDuration: reducedState.unreducedTransition,
    duplicateTracePaths,
  };
}

async function probeResilience(page, viewport) {
  // 1. 200% text zoom
  const zoom200Overflow = await page.evaluate(() => {
    const prev = document.documentElement.style.fontSize;
    document.documentElement.style.fontSize = "200%";
    const ov = document.documentElement.scrollWidth - window.innerWidth;
    document.documentElement.style.fontSize = prev;
    return ov;
  });

  // 2. Long compound word injection
  const longWordOverflow = await page.evaluate(() => {
    const target = document.querySelector("h1, p, main") || document.body;
    const prev = target.textContent;
    target.textContent = `${prev} FormforgeSupercalifragilisticArchitectureVerificationToken_9876543210`;
    const ov = document.documentElement.scrollWidth - window.innerWidth;
    target.textContent = prev;
    return ov;
  });

  // 3. RTL check
  const rtlOverflow = await page.evaluate(() => {
    const prev = document.documentElement.getAttribute("dir");
    document.documentElement.setAttribute("dir", "rtl");
    const ov = document.documentElement.scrollWidth - window.innerWidth;
    if (prev === null) document.documentElement.removeAttribute("dir");
    else document.documentElement.setAttribute("dir", prev);
    return ov;
  });

  // 4. Orientation swap
  let orientationOverflow = 0;
  if (viewport < 768) {
    await page.setViewportSize({ width: 844, height: viewport });
    orientationOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    await page.setViewportSize({ width: viewport, height: 900 });
  }

  return { zoom200Overflow, longWordOverflow, rtlOverflow, orientationOverflow };
}

export async function runAudit({
  projectRoot,
  runId,
  all = true,
  inspect = null,
  viewports = null,
  browser = "chromium",
  requiredAssertions = null,
  taskId = null,
  cohortFingerprints = [],
  allowSharedDesignSystem = false,
} = {}) {
  if (!projectRoot) throw badArgs("audit requires --project PATH");
  const absProject = path.resolve(projectRoot);
  const rDir = runDir(absProject, runId);

  const thresholds = getThresholds();
  const profiles = getProfiles();
  const selectedInspectors = resolveInspectorSelection({ all, inspect });

  const runMeta = tryReadJson(path.join(rDir, "run.json"));
  const brief = tryReadJson(path.join(rDir, "plan/brief.json"));
  const brand = tryReadJson(path.join(rDir, "plan/brand.json"));
  const dna = tryReadJson(path.join(rDir, "plan/design-dna.json"));
  const concepts = tryReadJson(path.join(rDir, "plan/concepts.json"));
  const inventory = tryReadJson(path.join(rDir, "plan/inventory.json"));
  const backgroundPlan = tryReadJson(path.join(rDir, "plan/background-plan.json"));
  const tokens = tryReadJson(path.join(rDir, "plan/tokens.json"));
  const ir = tryReadJson(path.join(rDir, "plan/design-ir.json"));
  const selection = tryReadJson(path.join(rDir, "selection/scores.json"));
  const manifest = tryReadJson(path.join(rDir, "build/manifest.json"));
  let usage = tryReadJson(path.join(rDir, "build/usage.json"));
  const routeMap = tryReadJson(path.join(rDir, "build/route-map.json"));
  const review = tryReadJson(path.join(rDir, "reports/review.json"));

  const serveDir = manifest?.serveDir
    ? path.resolve(absProject, manifest.serveDir)
    : path.resolve(absProject, "dist");

  const selectedItems = (selection?.chosenCombination?.items || []).map((entry) => {
    try {
      return getCatalogItemById(entry.id);
    } catch {
      return entry;
    }
  });

  const targetViewports = Array.isArray(viewports) && viewports.length > 0 ? viewports : thresholds.viewports;
  const primaryStaticViewport = targetViewports.includes(1440) ? 1440 : targetViewports[0];
  const routes = routeMap?.routes?.length ? routeMap.routes : (brief?.routes || [{ id: "home", path: "/" }]);
  const domainProfile = profiles.domains?.[brief?.domain] || profiles.domains?.["general-service"] || {};
  const motionProfileSpec = profiles.motionProfiles?.[brief?.motionProfile] || profiles.motionProfiles?.product || {};

  const findings = [];
  const perfRecords = [];
  const seenShotPaths = new Set();
  let envMeta = captureEnvironmentMetadata(browser, "unknown");
  let latestUsageSummary = null;

  await withBrowserSession(serveDir, async ({ browser: bw, baseUrl, browserName, browserVersion }) => {
    envMeta = captureEnvironmentMetadata(browserName, browserVersion);

    for (const routeEntry of routes) {
      const routePath = typeof routeEntry === "string" ? routeEntry : (routeEntry.path || "/");

      for (const vp of targetViewports) {
        const context = await bw.newContext({ viewport: { width: vp, height: 900 } });
        await context.addInitScript(trackBrowserSignalsInit);
        const page = await context.newPage();

        const consoleErrors = [];
        const pageErrors = [];
        const failedRequests = [];
        page.on("console", (msg) => {
          if (msg.type() === "error") consoleErrors.push(msg.text());
        });
        page.on("pageerror", (err) => pageErrors.push(err.message || String(err)));
        page.on("response", (res) => {
          if (res.status() >= 400) failedRequests.push({ url: res.url(), status: res.status() });
        });

        try {
          await page.goto(`${baseUrl}${routePath}`, { waitUntil: "networkidle" });
          const snapshot = await page.evaluate(measureDomSnapshot);
          const axeViolations = await runAxeScan(page);
          const screenshots = [];

          const initDir = evidenceScenarioDir(rDir, routePath, vp, "initial", "audit");
          const initShotPath = path.join(initDir, "page.png");
          seenShotPaths.add(initShotPath);
          screenshots.push(await captureScreenshot(page, initShotPath, true));

          const domUsageProbes = await probeDomUsage(page, usage?.records || []);

          // Keyboard Tab focus probe
          const keyboardProbe = await (async () => {
            await page.evaluate(() => document.body.focus());
            await page.keyboard.press("Tab");
            return page.evaluate(() => {
              const el = document.activeElement;
              return {
                activeTag: el ? el.localName : "none",
                reachedInteractive: Boolean(el && el !== document.body && el !== document.documentElement),
              };
            });
          })();

          // Primary click interaction & post-interaction overflow
          const interactionResults = { tested: 0, passed: false, detail: "No primary trigger found" };
          let postInteractionOverflow = snapshot.overflow;
          const trigger = await page.$("[data-ff-trigger]") || await page.$("button:not([disabled])");
          if (trigger && !(await trigger.isVisible())) {
            interactionResults.tested = 1;
            interactionResults.passed = false;
            interactionResults.detail = "Primary interactive trigger is hidden (not clickable)";
          } else if (trigger) {
            const beforeState = await page.evaluate(() => {
              const t = document.querySelector("[data-ff-trigger]") || document.querySelector("button:not([disabled])");
              const res = document.querySelector("#ff-result");
              return {
                expanded: t?.getAttribute("aria-expanded"),
                resultHidden: res ? res.hidden : null,
                bodyLen: document.body.innerText.length,
              };
            });
            await trigger.click();
            await page.waitForTimeout(80);
            // Allow transient async loading transitions (e.g. 160ms button settle) to finish before checking stuck states
            await page.waitForFunction(
              () => document.querySelectorAll('[aria-busy="true"]').length === 0,
              null,
              { timeout: 300 },
            ).catch(() => {});
            const afterState = await page.evaluate(() => {
              const t = document.querySelector("[data-ff-trigger]") || document.querySelector("button:not([disabled])");
              const res = document.querySelector("#ff-result");
              return {
                expanded: t?.getAttribute("aria-expanded"),
                resultHidden: res ? res.hidden : null,
                bodyLen: document.body.innerText.length,
                overflow: document.documentElement.scrollWidth - window.innerWidth,
              };
            });
            postInteractionOverflow = afterState.overflow;
            const changed =
              afterState.expanded !== beforeState.expanded ||
              afterState.resultHidden !== beforeState.resultHidden ||
              afterState.bodyLen !== beforeState.bodyLen;
            interactionResults.tested = 1;
            interactionResults.passed = changed;
            interactionResults.detail = changed ? "Observable DOM/ARIA state update confirmed" : "Trigger click produced zero observable DOM change";

            const actDir = evidenceScenarioDir(rDir, routePath, vp, "after-interaction", "trigger");
            const actShotPath = path.join(actDir, "page.png");
            seenShotPaths.add(actShotPath);
            screenshots.push(await captureScreenshot(page, actShotPath, false));
          }

          // State completeness probe
          const stuckLoadingCount = await page.evaluate(
            () => document.querySelectorAll('[aria-busy="true"], [data-loading-stuck]').length,
          );
          const stateProbes = {
            focusWorked: keyboardProbe.reachedInteractive,
            stuckLoadingCount,
            disabledWronglyInteractive: false,
          };

          // Motion probe (all viewports run lightweight delta + reducedMotion check when motion inspector requested or representative width)
          const motionRequested = selectedInspectors.includes("behavior/motion");
          let motionProbes = null;
          if (motionRequested || vp === 1440 || vp === 390) {
            motionProbes = await probeMotion(page, rDir, routePath, vp, brief, screenshots, seenShotPaths);
          }

          // Resilience probe on representative 1440 / 390 or explicit request
          const resilienceRequested = selectedInspectors.includes("quality/resilience");
          let resilienceProbes = null;
          if (resilienceRequested || vp === 1440 || vp === 390) {
            resilienceProbes = await probeResilience(page, vp);
          }

          // Effects probe if canvas present
          let effectProbes = null;
          if (snapshot.canvasCount > 0) {
            effectProbes = await page.evaluate(() => {
              const canvas = document.querySelector("canvas");
              let nonBlank = false;
              try {
                const ctx2d = canvas.getContext("2d");
                if (ctx2d) {
                  const data = ctx2d.getImageData(0, 0, Math.min(canvas.width, 64), Math.min(canvas.height, 64)).data;
                  nonBlank = data.some((v, idx) => idx % 4 === 3 && v > 0);
                } else {
                  nonBlank = canvas.width > 0 && canvas.height > 0;
                }
              } catch {
                nonBlank = true;
              }
              const fallbackEl = document.querySelector("[data-ff-nogpu-fallback]");
              return {
                blankCanvas: !nonBlank,
                missingFallback: !fallbackEl,
              };
            });
          }

          const evidenceFile = path.join(initDir, "snapshot.json");
          const rawEvidence = {
            schemaVersion: "5.0.0",
            route: routePath,
            viewport: vp,
            snapshot,
            axeViolations,
            domUsageProbes,
            keyboardProbe,
            interactionResults,
            stateProbes,
            motionProbes,
            resilienceProbes,
            screenshots,
          };
          writeJsonAtomic(evidenceFile, rawEvidence);
          const evidenceHash = sha256(rawEvidence);

          perfRecords.push({
            route: routePath,
            viewport: vp,
            transferBytes: snapshot.transferBytes,
            lcpMs: snapshot.lcpMs,
            cls: snapshot.cls,
          });

          const ctx = {
            projectRoot: absProject,
            runRoot: rDir,
            serveDir,
            route: routePath,
            viewport: vp,
            auditedViewports: targetViewports,
            thresholds,
            profiles,
            domainProfile,
            motionProfileSpec,
            brief,
            brand,
            dna,
            concepts,
            inventory,
            backgroundPlan,
            tokens,
            ir,
            selection,
            selectedItems,
            manifest,
            usage,
            review,
            snapshot,
            axeViolations,
            domUsageProbes,
            keyboardProbe,
            interactionResults,
            postInteractionOverflow,
            stateProbes,
            motionProbes,
            resilienceProbes,
            effectProbes,
            screenshots,
            consoleErrors,
            pageErrors,
            failedRequests,
            requiredAssertions,
            taskId,
            cohortFingerprints,
            allowSharedDesignSystem,
            isBenchmark: Boolean(runMeta?.isBenchmark || runMeta?.mode === "benchmark"),
            isSkillImprovement: Boolean(runMeta?.isSkillImprovement || brief?.workflow === "improve"),
            evidenceFile: path.relative(rDir, evidenceFile),
            evidenceHash,
            conditions: { browser: browserName, browserVersion, viewport: vp, route: routePath },
          };

          for (const inspectorId of selectedInspectors) {
            if (STATIC_INSPECTOR_IDS.has(inspectorId) && vp !== primaryStaticViewport) {
              continue;
            }
            const fn = getInspector(inspectorId);
            const rawRes = fn(ctx);
            const resList = Array.isArray(rawRes) ? rawRes : [rawRes];
            for (const res of resList) {
              if (res._usageSummary) {
                latestUsageSummary = res._usageSummary;
                delete res._usageSummary;
              }
              findings.push(res);
            }
          }
        } finally {
          await context.close().catch(() => {});
        }
      }
    }
  }, { browser });

  // Persist verified build/usage.json if behavior/usage executed
  if (latestUsageSummary && usage) {
    usage = assertSchema(
      "usage",
      {
        ...usage,
        eligibleCount: latestUsageSummary.eligibleCount,
        verifiedCount: latestUsageSummary.verifiedCount,
        coverage: latestUsageSummary.coverage,
        records: latestUsageSummary.records,
      },
      "build/usage.json",
    );
    writeJsonAtomic(path.join(rDir, "build/usage.json"), usage);
  }

  ensureDir(path.join(rDir, "reports"));
  const findingsPath = path.join(rDir, "reports/findings.json");
  writeFindingsReport(findingsPath, { runId, environment: envMeta, findings });

  const pass = findings.filter((f) => f.status === "PASS").length;
  const fail = findings.filter((f) => f.status === "FAIL").length;
  const blocked = findings.filter((f) => f.status === "BLOCKED").length;
  const notApplicable = findings.filter((f) => f.status === "NOT_APPLICABLE").length;

  const adapterName = manifest?.adapter || brief?.stack || "vanilla";
  const verificationMode = manifest?.verificationMode || (adapterName === "vanilla" ? "native-build" : "sidecar-bundle");
  const nativeBuildExecuted = Boolean(
    manifest?.nativeBuildExecuted &&
    manifest?.buildMode !== "static-vanilla" &&
    adapterName !== "vanilla" &&
    verificationMode === "native-build",
  );

  const coveragePath = path.join(rDir, "reports/coverage.json");
  writeJsonAtomic(coveragePath, {
    schemaVersion: "5.0.0",
    runId,
    policyDigest: getPolicyBundleDigest(),
    adapter: adapterName,
    verificationMode,
    nativeBuildExecuted,
    auditedViewports: targetViewports,
    executedInspectors: selectedInspectors,
    counts: { pass, fail, blocked, notApplicable, total: findings.length },
    usageCoverage: usage?.coverage ?? null,
  });

  writeJsonAtomic(path.join(rDir, "reports/performance.json"), {
    schemaVersion: "5.0.0",
    runId,
    measurementClass: "lab-local",
    environment: envMeta,
    records: perfRecords,
  });

  writeJsonAtomic(path.join(projectWorkspaceDir(absProject), "state.json"), {
    schemaVersion: "5.0.0",
    activeRunId: runId,
    state: "AUDITING",
    updatedAt: new Date().toISOString(),
  });

  const exitCode = fail > 0
    ? EXIT_CODES.RULE_FAILURE
    : blocked > 0
      ? EXIT_CODES.BLOCKED
      : EXIT_CODES.OK;

  return {
    ok: exitCode === EXIT_CODES.OK,
    exitCode,
    runId,
    adapter: adapterName,
    verificationMode,
    nativeBuildExecuted,
    summary: { pass, fail, blocked, notApplicable, total: findings.length },
    usageCoverage: usage?.coverage ?? null,
    findingsPath,
    coveragePath,
    findings,
  };
}
