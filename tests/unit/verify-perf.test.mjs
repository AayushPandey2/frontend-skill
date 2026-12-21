import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_PERF_BUDGETS,
  METRIC_AVAILABILITY,
  collectPerformanceMetrics,
  evaluatePerformanceSnapshot,
} from "../../skills/formforge/scripts/lib/verify/perf.mjs";
import { validateSchema } from "../../skills/formforge/scripts/lib/core/schema.mjs";

function assertValidIssues(issues) {
  assert.ok(Array.isArray(issues));
  for (const issue of issues) {
    const res = validateSchema("issue", issue);
    assert.equal(res.valid, true, `Invalid issue ${issue.id}: ${JSON.stringify(res.errors)}`);
  }
}

describe("verify/perf — Lab Performance, Observers & Motion/Layout Pressure", () => {
  it("records exact lab environment, sets fieldDataAvailable=false & isLabMeasurementOnly=true, and never fabricates FPS or field INP", async () => {
    const mockPage = {
      async evaluate() {
        return {
          navigation: {
            ttfbMs: 14.25,
            domContentLoadedMs: 120.5,
            loadEventMs: 245.75,
            domInteractiveMs: 110.1,
            documentTransferBytes: 8420,
          },
          resources: {
            resourceCount: 6,
            totalTransferBytes: 185400,
            totalEncodedBodyBytes: 180000,
            opaqueTimingCount: 0,
            failedOrSlowResources: [],
          },
          paint: {
            firstPaintMs: 95.4,
            firstContentfulPaintMs: 102.8,
            largestContentfulPaintMs: 140.2,
            lcpStatus: "AVAILABLE",
          },
          longTasks: {
            status: "AVAILABLE",
            count: 0,
            totalBlockingDurationMs: 0,
            maxTaskDurationMs: 0,
          },
          layoutShift: {
            status: "AVAILABLE",
            cls: 0.012,
            shiftCount: 1,
          },
          motionAndLayoutPressure: {
            domNodeCount: 240,
            activeAnimationCount: 2,
            heavyFilterCount: 1,
            rafSampleCount: 6,
            rafMeanFrameDeltaMs: 16.7,
            rafP95FrameDeltaMs: 18.1,
            jankFrameCount: 0,
            fpsClaim: null,
          },
          viewport: { width: 1440, height: 900, deviceScaleFactor: 1 },
          userAgent: "HeadlessChrome/131.0.0.0",
        };
      },
    };

    const report = await collectPerformanceMetrics(mockPage, {
      route: "/",
      browser: "chromium-headless",
      viewport: { width: 1440, height: 900, deviceScaleFactor: 1 },
      throttling: "none",
      cacheState: "cold",
      runCount: 1,
    });

    assert.equal(report.ok, true);
    assert.equal(report.fieldDataAvailable, false);
    assert.equal(report.isLabMeasurementOnly, true);
    assert.equal(report.environment.browser, "chromium-headless");
    assert.deepEqual(report.environment.viewport, { width: 1440, height: 900, deviceScaleFactor: 1 });
    assert.equal(report.environment.throttling, "none");
    assert.equal(report.environment.cacheState, "cold");
    assert.equal(report.environment.runCount, 1);
    assert.equal(typeof report.environment.measurementDurationMs, "number");
    assert.ok(report.environment.measurementDurationMs >= 0);

    assert.equal(report.navigation.ttfbMs, 14.25);
    assert.equal(report.navigation.domContentLoadedMs, 120.5);
    assert.equal(report.navigation.loadEventMs, 245.75);
    assert.equal(report.resources.resourceCount, 6);
    assert.equal(report.resources.totalTransferBytes, 185400);
    assert.equal(report.paint.firstContentfulPaintMs, 102.8);
    assert.equal(report.observers.cls.value, 0.012);
    assert.equal(report.observers.longTasks.count, 0);

    // Must never fabricate field INP or 60 FPS claims
    assert.equal(report.observers.fieldInpMs, null);
    assert.equal(report.observers.fieldInpStatus, METRIC_AVAILABILITY.UNAVAILABLE);
    assert.equal(report.metricAvailability.fieldInpMs, METRIC_AVAILABILITY.UNAVAILABLE);
    assert.equal(report.metricAvailability.sustained60FpsClaim, METRIC_AVAILABILITY.UNAVAILABLE);
    assert.equal(report.motionAndLayoutPressure.fpsClaim, null);
    assert.equal(report.motionAndLayoutPressure.sixtyFpsVerified, false);
    assert.deepEqual(report.issues, []);
  });

  it("marks missing metrics honestly as null / UNAVAILABLE without fabricating values", () => {
    const report = evaluatePerformanceSnapshot(
      {
        navigation: { ttfbMs: null, domContentLoadedMs: null, loadEventMs: null },
        resources: { resourceCount: 0, totalTransferBytes: null, failedOrSlowResources: [] },
        paint: { firstPaintMs: null, firstContentfulPaintMs: null, largestContentfulPaintMs: null },
        longTasks: { status: "UNAVAILABLE", count: null, totalBlockingDurationMs: null, maxTaskDurationMs: null },
        layoutShift: { status: "UNAVAILABLE", cls: null, shiftCount: null },
        motionAndLayoutPressure: { domNodeCount: 12, rafSampleCount: 0, rafMeanFrameDeltaMs: null, jankFrameCount: null },
      },
      { route: "/degraded", cacheState: "unknown" },
    );

    assert.equal(report.ok, true);
    assert.equal(report.fieldDataAvailable, false);
    assert.equal(report.isLabMeasurementOnly, true);
    assert.equal(report.navigation.ttfbMs, null);
    assert.equal(report.paint.firstContentfulPaintMs, null);
    assert.equal(report.observers.cls.status, METRIC_AVAILABILITY.UNAVAILABLE);
    assert.equal(report.observers.cls.value, null);
    assert.equal(report.observers.longTasks.status, METRIC_AVAILABILITY.UNAVAILABLE);
    assert.equal(report.metricAvailability.ttfbMs, METRIC_AVAILABILITY.UNAVAILABLE);
    assert.equal(report.metricAvailability.firstContentfulPaintMs, METRIC_AVAILABILITY.UNAVAILABLE);
    assert.equal(report.metricAvailability.cls, METRIC_AVAILABILITY.UNAVAILABLE);
    assert.equal(report.metricAvailability.longTasks, METRIC_AVAILABILITY.UNAVAILABLE);
    assert.equal(report.metricAvailability.frameCadence, METRIC_AVAILABILITY.UNAVAILABLE);
  });

  it("detects failed/slow resources, transfer budget breaches, CLS, long tasks, DOM pressure, and jank frames", () => {
    const report = evaluatePerformanceSnapshot(
      {
        navigation: { ttfbMs: 50, domContentLoadedMs: 400, loadEventMs: 1800 },
        resources: {
          resourceCount: 4,
          totalTransferBytes: DEFAULT_PERF_BUDGETS.maxTotalTransferBytes + 500000,
          failedOrSlowResources: [
            {
              name: "http://127.0.0.1:4173/missing.js",
              initiatorType: "script",
              durationMs: 45,
              transferSize: 0,
              responseStatus: 404,
              reason: "HTTP_ERROR",
            },
            {
              name: "http://127.0.0.1:4173/heavy.png",
              initiatorType: "img",
              durationMs: 1550,
              transferSize: 1800000,
              responseStatus: 200,
              reason: "SLOW_RESOURCE",
            },
          ],
        },
        paint: { firstPaintMs: 300, firstContentfulPaintMs: 350, largestContentfulPaintMs: 900 },
        longTasks: { status: "AVAILABLE", count: 2, totalBlockingDurationMs: 420, maxTaskDurationMs: 280 },
        layoutShift: { status: "AVAILABLE", cls: 0.31, shiftCount: 3 },
        motionAndLayoutPressure: {
          domNodeCount: 3200,
          activeAnimationCount: 12,
          heavyFilterCount: 18,
          rafSampleCount: 6,
          rafMeanFrameDeltaMs: 65,
          rafP95FrameDeltaMs: 95,
          jankFrameCount: 4,
          fpsClaim: null,
        },
      },
      {
        route: "/dashboard",
        viewport: { width: 390, height: 844, deviceScaleFactor: 2 },
      },
    );

    assert.equal(report.ok, false);
    const ruleIds = new Set(report.issues.map((i) => i.ruleId));
    assert.ok(ruleIds.has("PERF_FAILED_RESOURCE"));
    assert.ok(ruleIds.has("PERF_SLOW_RESOURCE"));
    assert.ok(ruleIds.has("PERF_TRANSFER_BUDGET_EXCEEDED"));
    assert.ok(ruleIds.has("PERF_CLS_THRESHOLD_EXCEEDED"));
    assert.ok(ruleIds.has("PERF_LONG_TASK_PRESSURE"));
    assert.ok(ruleIds.has("PERF_DOM_SIZE_PRESSURE"));
    assert.ok(ruleIds.has("MOTION_FRAME_JANK_OBSERVED"));
    assertValidIssues(report.issues);
  });
});
