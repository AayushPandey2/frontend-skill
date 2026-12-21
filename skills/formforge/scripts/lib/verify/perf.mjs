/**
 * Formforge v6.0.0-alpha.5 — Lab Performance & Motion/Layout Pressure Verification.
 *
 * - Pure ESM, Node.js >=18.18.0 compatible (zero `import.meta.dirname`).
 * - Collects Navigation Timing, Resource Timing, Paint entries, PerformanceObserver
 *   long tasks / CLS / LCP observations, and motion frame / DOM-layout pressure.
 * - Always records exact lab measurement environment (`browser`, `viewport`,
 *   `throttling`, `cacheState`, `runCount`, `measurementDurationMs`).
 * - Explicitly marks `fieldDataAvailable: false`, `isLabMeasurementOnly: true`,
 *   and any unavailable metrics as `null` / `UNAVAILABLE` (never fabricates metrics
 *   or claims 60 FPS / field INP).
 */

export const METRIC_AVAILABILITY = Object.freeze({
  AVAILABLE: "AVAILABLE",
  UNAVAILABLE: "UNAVAILABLE",
});

export const DEFAULT_PERF_BUDGETS = Object.freeze({
  slowResourceMs: 1000,
  maxTotalTransferBytes: 2_000_000,
  maxCls: 0.1,
  criticalCls: 0.25,
  maxLongTaskMs: 200,
  maxTotalBlockingMs: 300,
  maxDomNodes: 2500,
  maxJankFrames: 3,
});

function roundMs(value) {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return null;
  return Math.round(value * 100) / 100;
}

/**
 * Browser-side performance & DOM-layout pressure collector.
 * Must stay self-contained for `pageHandle.evaluate(...)`.
 *
 * @param {{ slowResourceMs?: number, observeWindowMs?: number, frameSampleCount?: number, frameSampleTimeoutMs?: number }} opts
 */
async function collectPerfInPage(opts = {}) {
  const slowResourceMs = typeof opts.slowResourceMs === "number" ? opts.slowResourceMs : 1000;
  const observeWindowMs = typeof opts.observeWindowMs === "number" ? opts.observeWindowMs : 120;
  const frameSampleCount = typeof opts.frameSampleCount === "number" ? opts.frameSampleCount : 6;
  const frameSampleTimeoutMs = typeof opts.frameSampleTimeoutMs === "number" ? opts.frameSampleTimeoutMs : 250;

  const round2 = (v) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.round(v * 100) / 100 : null);

  // 1. Navigation Timing
  const navEntries = typeof performance?.getEntriesByType === "function"
    ? performance.getEntriesByType("navigation")
    : [];
  const nav = navEntries && navEntries.length > 0 ? navEntries[0] : null;
  const navigation = nav
    ? {
        ttfbMs:
          typeof nav.responseStart === "number" &&
          typeof nav.requestStart === "number" &&
          nav.responseStart > 0 &&
          nav.responseStart >= nav.requestStart
            ? round2(nav.responseStart - nav.requestStart)
            : null,
        domContentLoadedMs:
          typeof nav.domContentLoadedEventEnd === "number" && nav.domContentLoadedEventEnd > 0
            ? round2(nav.domContentLoadedEventEnd - (nav.startTime || 0))
            : null,
        loadEventMs:
          typeof nav.loadEventEnd === "number" && nav.loadEventEnd > 0
            ? round2(nav.loadEventEnd - (nav.startTime || 0))
            : null,
        domInteractiveMs:
          typeof nav.domInteractive === "number" && nav.domInteractive > 0
            ? round2(nav.domInteractive - (nav.startTime || 0))
            : null,
        documentTransferBytes: typeof nav.transferSize === "number" ? nav.transferSize : null,
      }
    : {
        ttfbMs: null,
        domContentLoadedMs: null,
        loadEventMs: null,
        domInteractiveMs: null,
        documentTransferBytes: null,
      };

  // 2. Resource Timing
  const resourceEntries = typeof performance?.getEntriesByType === "function"
    ? performance.getEntriesByType("resource")
    : [];
  let totalTransferBytes = resourceEntries.length > 0 ? 0 : 0;
  let hasNumericTransferSize = false;
  let totalEncodedBodyBytes = 0;
  let hasNumericEncodedSize = false;
  let opaqueTimingCount = 0;
  const failedOrSlowResources = [];

  for (const r of resourceEntries) {
    if (typeof r.transferSize === "number" && Number.isFinite(r.transferSize)) {
      totalTransferBytes += r.transferSize;
      hasNumericTransferSize = true;
    }
    if (typeof r.encodedBodySize === "number" && Number.isFinite(r.encodedBodySize)) {
      totalEncodedBodyBytes += r.encodedBodySize;
      hasNumericEncodedSize = true;
    }
    if (r.transferSize === 0 && r.encodedBodySize === 0 && r.duration > 0) {
      opaqueTimingCount += 1;
    }

    const status = typeof r.responseStatus === "number" ? r.responseStatus : null;
    const durationMs = round2(r.duration);
    if (status !== null && status >= 400) {
      failedOrSlowResources.push({
        name: String(r.name || ""),
        initiatorType: String(r.initiatorType || "unknown"),
        durationMs,
        transferSize: typeof r.transferSize === "number" ? r.transferSize : null,
        responseStatus: status,
        reason: "HTTP_ERROR",
      });
    } else if (durationMs !== null && durationMs >= slowResourceMs) {
      failedOrSlowResources.push({
        name: String(r.name || ""),
        initiatorType: String(r.initiatorType || "unknown"),
        durationMs,
        transferSize: typeof r.transferSize === "number" ? r.transferSize : null,
        responseStatus: status,
        reason: "SLOW_RESOURCE",
      });
    }
  }

  const resources = {
    resourceCount: resourceEntries.length,
    totalTransferBytes:
      resourceEntries.length === 0 ? 0 : hasNumericTransferSize ? totalTransferBytes : null,
    totalEncodedBodyBytes:
      resourceEntries.length === 0 ? 0 : hasNumericEncodedSize ? totalEncodedBodyBytes : null,
    opaqueTimingCount,
    failedOrSlowResources,
  };

  // 3. Paint entries
  const paintEntries = typeof performance?.getEntriesByType === "function"
    ? performance.getEntriesByType("paint")
    : [];
  let firstPaintMs = null;
  let firstContentfulPaintMs = null;
  for (const p of paintEntries) {
    if (p.name === "first-paint") firstPaintMs = round2(p.startTime);
    if (p.name === "first-contentful-paint") firstContentfulPaintMs = round2(p.startTime);
  }

  // 4. PerformanceObserver observations (longtask, layout-shift, largest-contentful-paint)
  const supported =
    typeof PerformanceObserver === "function" && Array.isArray(PerformanceObserver.supportedEntryTypes)
      ? new Set(PerformanceObserver.supportedEntryTypes)
      : new Set();

  const longTaskEntries = [];
  const layoutShiftEntries = [];
  const lcpEntries = [];
  const activeObservers = [];

  const attachObserver = (type, sink) => {
    if (!supported.has(type)) return false;
    try {
      const obs = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          sink.push(entry);
        }
      });
      obs.observe({ type, buffered: true });
      activeObservers.push(obs);
      return true;
    } catch {
      return false;
    }
  };

  const longTaskSupported = attachObserver("longtask", longTaskEntries);
  const clsSupported = attachObserver("layout-shift", layoutShiftEntries);
  const lcpSupported = attachObserver("largest-contentful-paint", lcpEntries);

  // 5. Motion frame cadence & DOM/layout pressure foundation
  const frameDeltas = [];
  const sampleFrames = async () => {
    if (typeof requestAnimationFrame !== "function" || frameSampleCount <= 0) {
      return;
    }
    await new Promise((resolve) => {
      let lastTs = null;
      let done = false;
      const timer = setTimeout(() => {
        if (!done) {
          done = true;
          resolve();
        }
      }, frameSampleTimeoutMs);

      const step = (ts) => {
        if (done) return;
        if (lastTs !== null) {
          frameDeltas.push(Math.max(0, ts - lastTs));
        }
        lastTs = ts;
        if (frameDeltas.length >= frameSampleCount) {
          done = true;
          clearTimeout(timer);
          resolve();
          return;
        }
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  };

  await Promise.all([
    observeWindowMs > 0 ? new Promise((r) => setTimeout(r, observeWindowMs)) : Promise.resolve(),
    sampleFrames(),
  ]);

  for (const obs of activeObservers) {
    try {
      obs.disconnect();
    } catch {
      // Ignore observer cleanup errors
    }
  }

  let longTasks = {
    status: "UNAVAILABLE",
    count: null,
    totalBlockingDurationMs: null,
    maxTaskDurationMs: null,
  };
  if (longTaskSupported) {
    let totalBlocking = 0;
    let maxDur = 0;
    for (const t of longTaskEntries) {
      const dur = typeof t.duration === "number" ? t.duration : 0;
      if (dur > maxDur) maxDur = dur;
      totalBlocking += Math.max(0, dur - 50);
    }
    longTasks = {
      status: "AVAILABLE",
      count: longTaskEntries.length,
      totalBlockingDurationMs: round2(totalBlocking),
      maxTaskDurationMs: round2(maxDur),
    };
  }

  let clsObservation = {
    status: "UNAVAILABLE",
    cls: null,
    shiftCount: null,
  };
  if (clsSupported) {
    let clsTotal = 0;
    let nonInputShifts = 0;
    for (const s of layoutShiftEntries) {
      if (!s.hadRecentInput && typeof s.value === "number") {
        clsTotal += s.value;
        nonInputShifts += 1;
      }
    }
    clsObservation = {
      status: "AVAILABLE",
      cls: Math.round(clsTotal * 10000) / 10000,
      shiftCount: nonInputShifts,
    };
  }

  let lcpMs = null;
  if (lcpSupported && lcpEntries.length > 0) {
    lcpMs = round2(lcpEntries[lcpEntries.length - 1].startTime);
  }

  const allNodes = document.querySelectorAll("*");
  let heavyFilterCount = 0;
  for (let i = 0; i < Math.min(allNodes.length, 500); i += 1) {
    const cs = window.getComputedStyle(allNodes[i]);
    if (
      (cs.backdropFilter && cs.backdropFilter !== "none") ||
      (cs.filter && cs.filter !== "none")
    ) {
      heavyFilterCount += 1;
    }
  }

  let rafMeanFrameDeltaMs = null;
  let rafP95FrameDeltaMs = null;
  let jankFrameCount = null;
  if (frameDeltas.length >= 2) {
    const sum = frameDeltas.reduce((a, b) => a + b, 0);
    rafMeanFrameDeltaMs = round2(sum / frameDeltas.length);
    const sorted = [...frameDeltas].sort((a, b) => a - b);
    const p95Idx = Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95));
    rafP95FrameDeltaMs = round2(sorted[p95Idx]);
    jankFrameCount = frameDeltas.filter((d) => d > 50).length;
  }

  return {
    navigation,
    resources,
    paint: {
      firstPaintMs,
      firstContentfulPaintMs,
      largestContentfulPaintMs: lcpMs,
      lcpStatus: lcpSupported && lcpMs !== null ? "AVAILABLE" : "UNAVAILABLE",
    },
    longTasks,
    layoutShift: clsObservation,
    motionAndLayoutPressure: {
      domNodeCount: allNodes.length,
      activeAnimationCount:
        typeof document.getAnimations === "function" ? document.getAnimations().length : null,
      heavyFilterCount,
      rafSampleCount: frameDeltas.length,
      rafMeanFrameDeltaMs,
      rafP95FrameDeltaMs,
      jankFrameCount,
      fpsClaim: null,
    },
    viewport: {
      width: window.innerWidth,
      height: window.innerHeight,
      deviceScaleFactor: window.devicePixelRatio || 1,
    },
    userAgent: typeof navigator !== "undefined" ? navigator.userAgent : null,
  };
}

/**
 * Evaluate and normalize a raw browser performance snapshot into the canonical Formforge
 * performance report with explicit lab-only disclaimers, availability flags, and issues.
 *
 * @param {Record<string, any>} raw
 * @param {{
 *   route?: string,
 *   browser?: string,
 *   viewport?: { width: number, height: number, deviceScaleFactor?: number } | null,
 *   throttling?: string,
 *   cacheState?: string,
 *   runCount?: number,
 *   measurementDurationMs?: number,
 *   budgets?: Partial<typeof DEFAULT_PERF_BUDGETS>,
 * }} [options]
 */
export function evaluatePerformanceSnapshot(raw, options = {}) {
  const route = options.route || "/";
  const budgets = { ...DEFAULT_PERF_BUDGETS, ...(options.budgets || {}) };
  const safeRaw = raw && typeof raw === "object" ? raw : {};

  const nav = safeRaw.navigation || {};
  const res = safeRaw.resources || {};
  const paint = safeRaw.paint || {};
  const longTasks = safeRaw.longTasks || {};
  const layoutShift = safeRaw.layoutShift || {};
  const pressure = safeRaw.motionAndLayoutPressure || {};

  const ttfbMs = roundMs(nav.ttfbMs);
  const domContentLoadedMs = roundMs(nav.domContentLoadedMs);
  const loadEventMs = roundMs(nav.loadEventMs);
  const domInteractiveMs = roundMs(nav.domInteractiveMs);
  const documentTransferBytes =
    typeof nav.documentTransferBytes === "number" && Number.isFinite(nav.documentTransferBytes)
      ? nav.documentTransferBytes
      : null;

  const resourceCount =
    typeof res.resourceCount === "number" && Number.isInteger(res.resourceCount)
      ? res.resourceCount
      : null;
  const totalTransferBytes =
    typeof res.totalTransferBytes === "number" && Number.isFinite(res.totalTransferBytes)
      ? res.totalTransferBytes
      : null;
  const totalEncodedBodyBytes =
    typeof res.totalEncodedBodyBytes === "number" && Number.isFinite(res.totalEncodedBodyBytes)
      ? res.totalEncodedBodyBytes
      : null;
  const failedOrSlowResources = Array.isArray(res.failedOrSlowResources)
    ? res.failedOrSlowResources
    : [];

  const firstPaintMs = roundMs(paint.firstPaintMs);
  const firstContentfulPaintMs = roundMs(paint.firstContentfulPaintMs);
  const largestContentfulPaintMs = roundMs(paint.largestContentfulPaintMs);

  const clsValue =
    typeof layoutShift.cls === "number" && Number.isFinite(layoutShift.cls)
      ? layoutShift.cls
      : null;

  const maxTaskDurationMs = roundMs(longTasks.maxTaskDurationMs);
  const totalBlockingDurationMs = roundMs(longTasks.totalBlockingDurationMs);
  const longTaskCount =
    typeof longTasks.count === "number" && Number.isInteger(longTasks.count)
      ? longTasks.count
      : null;

  const environment = {
    browser: options.browser || safeRaw.userAgent || "unknown",
    viewport: options.viewport ?? safeRaw.viewport ?? null,
    throttling: typeof options.throttling === "string" && options.throttling.trim() ? options.throttling : "none",
    cacheState: typeof options.cacheState === "string" && options.cacheState.trim() ? options.cacheState : "unknown",
    runCount: Number.isInteger(options.runCount) && options.runCount >= 1 ? options.runCount : 1,
    measurementDurationMs:
      typeof options.measurementDurationMs === "number" && Number.isFinite(options.measurementDurationMs) && options.measurementDurationMs >= 0
        ? Math.round(options.measurementDurationMs * 100) / 100
        : 0,
  };

  const metricAvailability = {
    ttfbMs: ttfbMs !== null ? METRIC_AVAILABILITY.AVAILABLE : METRIC_AVAILABILITY.UNAVAILABLE,
    domContentLoadedMs:
      domContentLoadedMs !== null ? METRIC_AVAILABILITY.AVAILABLE : METRIC_AVAILABILITY.UNAVAILABLE,
    loadEventMs: loadEventMs !== null ? METRIC_AVAILABILITY.AVAILABLE : METRIC_AVAILABILITY.UNAVAILABLE,
    firstContentfulPaintMs:
      firstContentfulPaintMs !== null ? METRIC_AVAILABILITY.AVAILABLE : METRIC_AVAILABILITY.UNAVAILABLE,
    largestContentfulPaintMs:
      largestContentfulPaintMs !== null ? METRIC_AVAILABILITY.AVAILABLE : METRIC_AVAILABILITY.UNAVAILABLE,
    cls: clsValue !== null ? METRIC_AVAILABILITY.AVAILABLE : METRIC_AVAILABILITY.UNAVAILABLE,
    longTasks:
      longTaskCount !== null ? METRIC_AVAILABILITY.AVAILABLE : METRIC_AVAILABILITY.UNAVAILABLE,
    frameCadence:
      typeof pressure.rafMeanFrameDeltaMs === "number"
        ? METRIC_AVAILABILITY.AVAILABLE
        : METRIC_AVAILABILITY.UNAVAILABLE,
    fieldInpMs: METRIC_AVAILABILITY.UNAVAILABLE,
    fieldCls: METRIC_AVAILABILITY.UNAVAILABLE,
    fieldLcpMs: METRIC_AVAILABILITY.UNAVAILABLE,
    sustained60FpsClaim: METRIC_AVAILABILITY.UNAVAILABLE,
  };

  const issues = [];
  let issueIdx = 1;

  if (failedOrSlowResources.length > 0) {
    const httpFailed = failedOrSlowResources.filter((r) => r.reason === "HTTP_ERROR");
    const slowOnly = failedOrSlowResources.filter((r) => r.reason !== "HTTP_ERROR");
    if (httpFailed.length > 0) {
      issues.push({
        id: `perf-${String(issueIdx++).padStart(3, "0")}`,
        ruleId: "PERF_FAILED_RESOURCE",
        category: "performance",
        severity: "MAJOR",
        status: "CONFIRMED",
        route,
        viewport: environment.viewport,
        target: null,
        expected: "All page resources load with HTTP status < 400",
        observed: `${httpFailed.length} resource(s) returned HTTP error status (e.g. ${httpFailed[0].name} -> ${httpFailed[0].responseStatus})`,
        reproduction: [`Navigate to ${route}`],
        evidence: [],
        sourceLocations: [],
        criticalRequirement: false,
        recommendedCorrection: "Fix broken asset URLs or server responses for failed resources.",
      });
    }
    if (slowOnly.length > 0) {
      issues.push({
        id: `perf-${String(issueIdx++).padStart(3, "0")}`,
        ruleId: "PERF_SLOW_RESOURCE",
        category: "performance",
        severity: "MINOR",
        status: "REVIEW_SIGNAL",
        route,
        viewport: environment.viewport,
        target: null,
        expected: `Page resources load in < ${budgets.slowResourceMs}ms`,
        observed: `${slowOnly.length} slow resource(s) observed (e.g. ${slowOnly[0].name}: ${slowOnly[0].durationMs}ms)`,
        reproduction: [`Navigate to ${route}`],
        evidence: [],
        sourceLocations: [],
        criticalRequirement: false,
        recommendedCorrection: "Optimize, compress, or defer slow assets.",
      });
    }
  }

  if (totalTransferBytes !== null && totalTransferBytes > budgets.maxTotalTransferBytes) {
    issues.push({
      id: `perf-${String(issueIdx++).padStart(3, "0")}`,
      ruleId: "PERF_TRANSFER_BUDGET_EXCEEDED",
      category: "performance",
      severity: "MAJOR",
      status: "CONFIRMED",
      route,
      viewport: environment.viewport,
      target: null,
      expected: `Total resource transfer <= ${budgets.maxTotalTransferBytes} bytes`,
      observed: `Total resource transfer measured at ${totalTransferBytes} bytes across ${resourceCount ?? 0} resources`,
      reproduction: [`Navigate to ${route}`],
      evidence: [],
      sourceLocations: [],
      criticalRequirement: false,
      recommendedCorrection: "Reduce bundle, image, or font transfer payload.",
    });
  }

  if (clsValue !== null && clsValue > budgets.maxCls) {
    const isCritical = clsValue > budgets.criticalCls;
    issues.push({
      id: `perf-${String(issueIdx++).padStart(3, "0")}`,
      ruleId: "PERF_CLS_THRESHOLD_EXCEEDED",
      category: "performance",
      severity: isCritical ? "CRITICAL" : "MAJOR",
      status: "CONFIRMED",
      route,
      viewport: environment.viewport,
      target: null,
      expected: `Lab layout shift (CLS) <= ${budgets.maxCls}`,
      observed: `Measured lab CLS=${clsValue} across ${layoutShift.shiftCount ?? 0} layout shift(s)`,
      reproduction: [`Navigate to ${route}`],
      evidence: [],
      sourceLocations: [],
      criticalRequirement: isCritical,
      recommendedCorrection: "Reserve explicit width/height or aspect-ratio for media and dynamic containers.",
    });
  }

  if (
    (maxTaskDurationMs !== null && maxTaskDurationMs > budgets.maxLongTaskMs) ||
    (totalBlockingDurationMs !== null && totalBlockingDurationMs > budgets.maxTotalBlockingMs)
  ) {
    issues.push({
      id: `perf-${String(issueIdx++).padStart(3, "0")}`,
      ruleId: "PERF_LONG_TASK_PRESSURE",
      category: "performance",
      severity: "MAJOR",
      status: "CONFIRMED",
      route,
      viewport: environment.viewport,
      target: null,
      expected: `Main-thread long tasks <= ${budgets.maxLongTaskMs}ms max / <= ${budgets.maxTotalBlockingMs}ms total blocking`,
      observed: `Observed ${longTaskCount} long task(s), max=${maxTaskDurationMs}ms, totalBlocking=${totalBlockingDurationMs}ms`,
      reproduction: [`Navigate to ${route}`],
      evidence: [],
      sourceLocations: [],
      criticalRequirement: false,
      recommendedCorrection: "Break up heavy synchronous script execution and defer non-critical initialization.",
    });
  }

  if (typeof pressure.domNodeCount === "number" && pressure.domNodeCount > budgets.maxDomNodes) {
    issues.push({
      id: `perf-${String(issueIdx++).padStart(3, "0")}`,
      ruleId: "PERF_DOM_SIZE_PRESSURE",
      category: "performance",
      severity: "MINOR",
      status: "REVIEW_SIGNAL",
      route,
      viewport: environment.viewport,
      target: null,
      expected: `DOM node count <= ${budgets.maxDomNodes}`,
      observed: `Measured ${pressure.domNodeCount} DOM nodes`,
      reproduction: [`Navigate to ${route}`],
      evidence: [],
      sourceLocations: [],
      criticalRequirement: false,
      recommendedCorrection: "Virtualize long lists and simplify deeply nested DOM wrappers.",
    });
  }

  if (typeof pressure.jankFrameCount === "number" && pressure.jankFrameCount > budgets.maxJankFrames) {
    issues.push({
      id: `perf-${String(issueIdx++).padStart(3, "0")}`,
      ruleId: "MOTION_FRAME_JANK_OBSERVED",
      category: "motion",
      severity: "MINOR",
      status: "REVIEW_SIGNAL",
      route,
      viewport: environment.viewport,
      target: null,
      expected: `Animation frame deltas <= 50ms (<= ${budgets.maxJankFrames} jank frames in lab sample)`,
      observed: `Observed ${pressure.jankFrameCount} frame(s) > 50ms in ${pressure.rafSampleCount}-frame lab sample (mean=${pressure.rafMeanFrameDeltaMs}ms)`,
      reproduction: [`Navigate to ${route}`],
      evidence: [],
      sourceLocations: [],
      criticalRequirement: false,
      recommendedCorrection: "Prefer compositor-only transform/opacity animations and reduce heavy blur/filter layers.",
    });
  }

  const hasConfirmedFailure = issues.some((iss) => iss.status === "CONFIRMED");

  return {
    ok: !hasConfirmedFailure,
    fieldDataAvailable: false,
    isLabMeasurementOnly: true,
    environment,
    metricAvailability,
    navigation: {
      ttfbMs,
      domContentLoadedMs,
      loadEventMs,
      domInteractiveMs,
      documentTransferBytes,
    },
    resources: {
      resourceCount,
      totalTransferBytes,
      totalEncodedBodyBytes,
      opaqueTimingCount: typeof res.opaqueTimingCount === "number" ? res.opaqueTimingCount : null,
      failedOrSlowResources,
    },
    paint: {
      firstPaintMs,
      firstContentfulPaintMs,
      largestContentfulPaintMs,
    },
    observers: {
      longTasks: {
        status: longTaskCount !== null ? METRIC_AVAILABILITY.AVAILABLE : METRIC_AVAILABILITY.UNAVAILABLE,
        count: longTaskCount,
        totalBlockingDurationMs,
        maxTaskDurationMs,
      },
      cls: {
        status: clsValue !== null ? METRIC_AVAILABILITY.AVAILABLE : METRIC_AVAILABILITY.UNAVAILABLE,
        value: clsValue,
        shiftCount: typeof layoutShift.shiftCount === "number" ? layoutShift.shiftCount : null,
      },
      fieldInpMs: null,
      fieldInpStatus: METRIC_AVAILABILITY.UNAVAILABLE,
    },
    motionAndLayoutPressure: {
      domNodeCount: typeof pressure.domNodeCount === "number" ? pressure.domNodeCount : null,
      activeAnimationCount:
        typeof pressure.activeAnimationCount === "number" ? pressure.activeAnimationCount : null,
      heavyFilterCount: typeof pressure.heavyFilterCount === "number" ? pressure.heavyFilterCount : null,
      rafSampleCount: typeof pressure.rafSampleCount === "number" ? pressure.rafSampleCount : 0,
      rafMeanFrameDeltaMs:
        typeof pressure.rafMeanFrameDeltaMs === "number" ? pressure.rafMeanFrameDeltaMs : null,
      rafP95FrameDeltaMs:
        typeof pressure.rafP95FrameDeltaMs === "number" ? pressure.rafP95FrameDeltaMs : null,
      jankFrameCount: typeof pressure.jankFrameCount === "number" ? pressure.jankFrameCount : null,
      fpsClaim: null,
      sixtyFpsVerified: false,
    },
    issues,
  };
}

/**
 * Collect and evaluate lab performance metrics from a canonical page handle.
 *
 * @param {{
 *   evaluate: (fn: Function, arg?: unknown) => Promise<any>,
 * }} pageHandle
 * @param {{
 *   route?: string,
 *   browser?: string,
 *   viewport?: { width: number, height: number, deviceScaleFactor?: number } | null,
 *   throttling?: string,
 *   cacheState?: string,
 *   runCount?: number,
 *   observeWindowMs?: number,
 *   frameSampleCount?: number,
 *   frameSampleTimeoutMs?: number,
 *   budgets?: Partial<typeof DEFAULT_PERF_BUDGETS>,
 * }} [options]
 */
export async function collectPerformanceMetrics(pageHandle, options = {}) {
  const budgets = { ...DEFAULT_PERF_BUDGETS, ...(options.budgets || {}) };
  const startNs = process.hrtime.bigint();

  let raw = {};
  if (pageHandle && typeof pageHandle.evaluate === "function") {
    raw =
      (await pageHandle.evaluate(collectPerfInPage, {
        slowResourceMs: budgets.slowResourceMs,
        observeWindowMs: options.observeWindowMs ?? 120,
        frameSampleCount: options.frameSampleCount ?? 6,
        frameSampleTimeoutMs: options.frameSampleTimeoutMs ?? 250,
      })) || {};
  }

  const measurementDurationMs = Number(process.hrtime.bigint() - startNs) / 1e6;

  return evaluatePerformanceSnapshot(raw, {
    ...options,
    budgets,
    measurementDurationMs,
  });
}
