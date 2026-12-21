/**
 * Visual Substance Gate for Formforge v6.0.0-alpha.5 (`ff verify`).
 *
 * - Evaluates rendered DOM observations (`images[]`, `svgs[]`, `charts[]`, `skeletons[]`,
 *   `sections[]`) alongside optional `direction` and `visualManifest` expectations.
 * - Flags broken non-decorative images (`naturalWidth === 0`), unresolved skeleton loaders,
 *   empty required media/content regions, empty SVG shells, and placeholder charts.
 * - Preserves intentional minimalist websites without photos (`allowMinimalistWithoutPhotos`),
 *   data-focused dashboards (`allowDataFocusedDashboards`), and legitimate simple icon/logo SVGs.
 * - Zero third-party dependencies; Node.js >=18.18.0 pure ESM.
 */
import fs from "node:fs";
import path from "node:path";
import { POLICY_ROOT } from "../core/paths.mjs";

export const SUBSTANCE_RULES = Object.freeze({
  SUBSTANCE_BROKEN_IMAGE: Object.freeze({
    id: "SUBSTANCE_BROKEN_IMAGE",
    name: "BrokenRenderedImage",
    severity: "CRITICAL",
    shortDescription: "Non-decorative <img> elements must load with naturalWidth > 0.",
  }),
  SUBSTANCE_UNRESOLVED_SKELETON: Object.freeze({
    id: "SUBSTANCE_UNRESOLVED_SKELETON",
    name: "UnresolvedSkeletonLoader",
    severity: "MAJOR",
    shortDescription: "Skeleton or aria-busy loading placeholders must resolve to real content after settle.",
  }),
  SUBSTANCE_PLACEHOLDER_CHART: Object.freeze({
    id: "SUBSTANCE_PLACEHOLDER_CHART",
    name: "PlaceholderChartContainer",
    severity: "MAJOR",
    shortDescription: "Labeled chart containers must render canvas/SVG graphics or data points rather than empty placeholders.",
  }),
  SUBSTANCE_EMPTY_SVG: Object.freeze({
    id: "SUBSTANCE_EMPTY_SVG",
    name: "EmptySvgShell",
    severity: "MAJOR",
    shortDescription: "Visible SVG elements must contain rendered shapes or paths rather than empty shells.",
  }),
  SUBSTANCE_EMPTY_REQUIRED_REGION: Object.freeze({
    id: "SUBSTANCE_EMPTY_REQUIRED_REGION",
    name: "EmptyRequiredRegion",
    severity: "MAJOR",
    shortDescription: "Required content or media sections must not render empty.",
  }),
  SUBSTANCE_MISSING_EXPECTED_MEDIA: Object.freeze({
    id: "SUBSTANCE_MISSING_EXPECTED_MEDIA",
    name: "MissingExpectedManifestMedia",
    severity: "MAJOR",
    shortDescription: "Media assets explicitly assigned to a route in visual-manifest.json must render on that route.",
  }),
});

let cachedSubstancePolicy = null;

/**
 * Load `visualSubstance` settings from `assets/policy/quality-gates.json`.
 * @returns {{ allowMinimalistWithoutPhotos: boolean, allowDataFocusedDashboards: boolean, requireImageDimensionsWhenPresent: boolean }}
 */
export function loadSubstancePolicy() {
  if (!cachedSubstancePolicy) {
    const filePath = path.join(POLICY_ROOT, "quality-gates.json");
    const gates = JSON.parse(fs.readFileSync(filePath, "utf8"));
    const vs = gates?.visualSubstance || {};
    cachedSubstancePolicy = {
      allowMinimalistWithoutPhotos: vs.allowMinimalistWithoutPhotos !== false,
      allowDataFocusedDashboards: vs.allowDataFocusedDashboards !== false,
      requireImageDimensionsWhenPresent: vs.requireImageDimensionsWhenPresent !== false,
    };
  }
  return cachedSubstancePolicy;
}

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

function isDecorativeImage(img) {
  if (!img || typeof img !== "object") return false;
  if (img.decorative === true || img.ariaHidden === true) return true;
  const role = typeof img.role === "string" ? img.role.toLowerCase() : "";
  if (role === "presentation" || role === "none") return true;
  return false;
}

function isBrokenImage(img) {
  if (!img || typeof img !== "object") return false;
  if (img.broken === true) return true;
  if (typeof img.naturalWidth === "number" && img.naturalWidth === 0) return true;
  if (img.complete === false && !(typeof img.naturalWidth === "number" && img.naturalWidth > 0)) return true;
  return false;
}

function isChartPlaceholder(chart) {
  if (!chart || typeof chart !== "object") return false;
  if (chart.intentionalEmptyState === true) return false;
  if (chart.isPlaceholder === true) return true;

  const hasCanvas = chart.hasCanvas === true;
  const hasSvg = chart.hasSvg === true;
  const hasDataPoints = typeof chart.dataPointCount === "number" && chart.dataPointCount > 0;

  if (!hasCanvas && !hasSvg && !hasDataPoints) {
    return true;
  }
  if (hasSvg && typeof chart.svgElementCount === "number" && chart.svgElementCount === 0 && !hasCanvas && !hasDataPoints) {
    return true;
  }
  if (typeof chart.dataPointCount === "number" && chart.dataPointCount === 0 && !hasCanvas && !(hasSvg && (chart.svgElementCount ?? 1) > 0)) {
    return true;
  }
  return false;
}

function isEmptySvg(svg) {
  if (!svg || typeof svg !== "object") return false;
  if (svg.visible === false || svg.ariaHidden === true) return false;
  if (svg.isPlaceholder === true) return true;

  // Preserve legitimate simple icon and logo SVGs as long as they contain at least one shape/path
  const shapeCount =
    typeof svg.shapeCount === "number"
      ? svg.shapeCount
      : typeof svg.pathCount === "number"
        ? svg.pathCount
        : typeof svg.childCount === "number"
          ? svg.childCount
          : null;

  if (shapeCount !== null && shapeCount === 0) {
    return true;
  }
  return false;
}

function makeSubstanceIssue({
  index,
  ruleId,
  severity,
  route,
  viewport,
  target = null,
  expected,
  observed,
  evidence = [],
  criticalRequirement = false,
  recommendedCorrection,
}) {
  return {
    id: `substance-${String(index).padStart(3, "0")}`,
    ruleId,
    category: "substance",
    severity,
    status: "CONFIRMED",
    route,
    viewport,
    target,
    expected,
    observed,
    reproduction: [`Inspect rendered visual substance on route ${route}`],
    evidence,
    sourceLocations: [],
    criticalRequirement,
    recommendedCorrection,
  };
}

/**
 * Evaluate rendered visual substance against DOM observations and optional direction/manifest expectations.
 *
 * @param {{
 *   route?: string,
 *   viewport?: { width: number, height: number, deviceScaleFactor?: number } | null,
 *   images?: Array<Record<string, any>>,
 *   svgs?: Array<Record<string, any>>,
 *   charts?: Array<Record<string, any>>,
 *   skeletons?: Array<Record<string, any>>,
 *   sections?: Array<Record<string, any>>,
 * }} [observation]
 * @param {{
 *   direction?: Record<string, any> | null,
 *   visualManifest?: Record<string, any> | null,
 *   allowMinimalistWithoutPhotos?: boolean,
 *   allowDataFocusedDashboards?: boolean,
 *   requireImageDimensionsWhenPresent?: boolean,
 * }} [options]
 */
export function evaluateVisualSubstance(observation = {}, options = {}) {
  const policy = loadSubstancePolicy();
  const allowMinimalistWithoutPhotos =
    options?.allowMinimalistWithoutPhotos ?? policy.allowMinimalistWithoutPhotos;
  const allowDataFocusedDashboards =
    options?.allowDataFocusedDashboards ?? policy.allowDataFocusedDashboards;
  const requireImageDimensionsWhenPresent =
    options?.requireImageDimensionsWhenPresent ?? policy.requireImageDimensionsWhenPresent;

  const route = typeof observation?.route === "string" && observation.route.trim() ? observation.route.trim() : "/";
  const viewport = sanitizeViewport(observation?.viewport);

  const images = Array.isArray(observation?.images) ? observation.images : [];
  const svgs = Array.isArray(observation?.svgs) ? observation.svgs : [];
  const charts = Array.isArray(observation?.charts) ? observation.charts : [];
  const skeletons = Array.isArray(observation?.skeletons) ? observation.skeletons : [];
  const sections = Array.isArray(observation?.sections) ? observation.sections : [];

  const issues = [];
  let issueIndex = 1;

  let brokenImageCount = 0;
  let loadedNonDecorativeImageCount = 0;

  // 1. Evaluate <img> elements (skip decorative; flag naturalWidth === 0 or broken)
  for (const img of images) {
    if (!img || typeof img !== "object") continue;
    if (isDecorativeImage(img)) continue;

    if (isBrokenImage(img)) {
      brokenImageCount += 1;
      issues.push(
        makeSubstanceIssue({
          index: issueIndex++,
          ruleId: "SUBSTANCE_BROKEN_IMAGE",
          severity: "CRITICAL",
          route,
          viewport,
          target: {
            role: typeof img.role === "string" ? img.role : "img",
            accessibleName: typeof img.alt === "string" && img.alt.trim() ? img.alt.trim() : null,
            selector: typeof img.selector === "string" ? img.selector : null,
            tagName: "img",
          },
          expected: "Non-decorative <img> elements load with naturalWidth > 0",
          observed: `Broken image detected (${img.selector || img.src || "img"}): naturalWidth=${img.naturalWidth ?? "unknown"}`,
          evidence: [{ src: img.src || null, naturalWidth: img.naturalWidth ?? null, naturalHeight: img.naturalHeight ?? null }],
          criticalRequirement: Boolean(img.critical),
          recommendedCorrection: "Verify local asset path and ensure the image loads with non-zero natural dimensions.",
        }),
      );
      continue;
    }

    loadedNonDecorativeImageCount += 1;

    if (
      requireImageDimensionsWhenPresent &&
      img.visible !== false &&
      typeof img.renderedWidth === "number" &&
      typeof img.renderedHeight === "number" &&
      (img.renderedWidth === 0 || img.renderedHeight === 0)
    ) {
      issues.push(
        makeSubstanceIssue({
          index: issueIndex++,
          ruleId: "SUBSTANCE_BROKEN_IMAGE",
          severity: "MAJOR",
          route,
          viewport,
          target: {
            role: "img",
            accessibleName: typeof img.alt === "string" && img.alt.trim() ? img.alt.trim() : null,
            selector: typeof img.selector === "string" ? img.selector : null,
            tagName: "img",
          },
          expected: "Visible non-decorative images render with non-zero layout box dimensions",
          observed: `Visible image (${img.selector || img.src || "img"}) collapsed to ${img.renderedWidth}x${img.renderedHeight}px`,
          evidence: [{ src: img.src || null, renderedWidth: img.renderedWidth, renderedHeight: img.renderedHeight }],
          recommendedCorrection: "Provide explicit width/height or aspect-ratio styling so the image container does not collapse.",
        }),
      );
    }
  }

  // 2. Evaluate unresolved skeleton loaders
  let unresolvedSkeletonCount = 0;
  for (const sk of skeletons) {
    if (!sk || typeof sk !== "object") continue;
    if (sk.visible === false || sk.resolved === true) continue;

    unresolvedSkeletonCount += 1;
    issues.push(
      makeSubstanceIssue({
        index: issueIndex++,
        ruleId: "SUBSTANCE_UNRESOLVED_SKELETON",
        severity: "MAJOR",
        route,
        viewport,
        target: {
          role: typeof sk.role === "string" ? sk.role : null,
          accessibleName: typeof sk.label === "string" ? sk.label : null,
          selector: typeof sk.selector === "string" ? sk.selector : null,
          tagName: typeof sk.tagName === "string" ? sk.tagName.toLowerCase() : null,
        },
        expected: "Loading skeletons and aria-busy states resolve to real content after page settle",
        observed: `Unresolved skeleton loader remains visible on route ${route} (${sk.selector || "skeleton"})`,
        evidence: [{ selector: sk.selector || null, ariaBusy: Boolean(sk.ariaBusy) }],
        recommendedCorrection: "Ensure async data resolves or renders concrete content/error fallback before settle completes.",
      }),
    );
  }

  // 3. Evaluate chart containers (data-focused dashboards pass when charts have real canvas/SVG/data)
  let placeholderChartCount = 0;
  for (const chart of charts) {
    if (!chart || typeof chart !== "object") continue;
    if (isChartPlaceholder(chart)) {
      placeholderChartCount += 1;
      issues.push(
        makeSubstanceIssue({
          index: issueIndex++,
          ruleId: "SUBSTANCE_PLACEHOLDER_CHART",
          severity: "MAJOR",
          route,
          viewport,
          target: {
            role: typeof chart.role === "string" ? chart.role : "img",
            accessibleName: typeof chart.label === "string" ? chart.label : null,
            selector: typeof chart.selector === "string" ? chart.selector : null,
            tagName: typeof chart.tagName === "string" ? chart.tagName.toLowerCase() : null,
          },
          expected: "Chart containers render populated SVG/canvas graphics or data points",
          observed: `Placeholder chart container detected (${chart.selector || chart.label || "chart"}) with no rendered data series`,
          evidence: [{
            hasCanvas: Boolean(chart.hasCanvas),
            hasSvg: Boolean(chart.hasSvg),
            svgElementCount: chart.svgElementCount ?? null,
            dataPointCount: chart.dataPointCount ?? null,
          }],
          recommendedCorrection: "Render concrete chart series via canvas/SVG or replace empty placeholder with an explicit empty state.",
        }),
      );
    }
  }

  // 4. Evaluate SVGs (NEVER reject legitimate simple icon/logo SVGs)
  let emptySvgCount = 0;
  for (const svg of svgs) {
    if (!svg || typeof svg !== "object") continue;
    if (isEmptySvg(svg)) {
      emptySvgCount += 1;
      issues.push(
        makeSubstanceIssue({
          index: issueIndex++,
          ruleId: "SUBSTANCE_EMPTY_SVG",
          severity: "MAJOR",
          route,
          viewport,
          target: {
            role: typeof svg.role === "string" ? svg.role : "img",
            accessibleName: typeof svg.accessibleName === "string" ? svg.accessibleName : null,
            selector: typeof svg.selector === "string" ? svg.selector : null,
            tagName: "svg",
          },
          expected: "Rendered SVG elements contain vector paths or shapes",
          observed: `Empty SVG shell detected (${svg.selector || "svg"}) with zero vector paths/shapes`,
          evidence: [{ selector: svg.selector || null, shapeCount: svg.shapeCount ?? svg.pathCount ?? 0 }],
          recommendedCorrection: "Populate the SVG with valid paths/shapes or remove the empty SVG placeholder.",
        }),
      );
    }
  }

  // 5. Evaluate empty required content/media regions
  let emptyRequiredRegionCount = 0;
  for (const section of sections) {
    if (!section || typeof section !== "object") continue;
    const isRequired = section.required === true || section.expectsMedia === true;
    if (!isRequired) continue;

    const textLen = typeof section.textLength === "number" ? section.textLength : 0;
    const mediaCount =
      typeof section.mediaCount === "number"
        ? section.mediaCount
        : (typeof section.imageCount === "number" ? section.imageCount : 0) +
          (typeof section.svgCount === "number" ? section.svgCount : 0) +
          (typeof section.chartCount === "number" ? section.chartCount : 0);
    const interactiveCount = typeof section.interactiveCount === "number" ? section.interactiveCount : 0;

    const isEmptyRegion =
      section.isEmpty === true ||
      (textLen === 0 && mediaCount === 0 && interactiveCount === 0) ||
      (section.expectsMedia === true && mediaCount === 0);

    if (isEmptyRegion) {
      emptyRequiredRegionCount += 1;
      issues.push(
        makeSubstanceIssue({
          index: issueIndex++,
          ruleId: "SUBSTANCE_EMPTY_REQUIRED_REGION",
          severity: "MAJOR",
          route,
          viewport,
          target: {
            role: typeof section.role === "string" ? section.role : "region",
            accessibleName: typeof section.label === "string" ? section.label : null,
            selector: typeof section.selector === "string" ? section.selector : null,
            tagName: typeof section.tagName === "string" ? section.tagName.toLowerCase() : "section",
          },
          expected: "Required sections render meaningful content or expected visual media",
          observed: `Required section (${section.selector || section.label || "section"}) rendered empty on route ${route}`,
          evidence: [{
            expectsMedia: Boolean(section.expectsMedia),
            textLength: textLen,
            mediaCount,
            interactiveCount,
          }],
          recommendedCorrection: "Populate the required region with real content or media assets.",
        }),
      );
    }
  }

  // 6. Optional visualManifest route media expectations (only when manifest explicitly binds non-decorative visual media to this route)
  const manifestAssets = Array.isArray(options?.visualManifest?.assets) ? options.visualManifest.assets : [];
  const expectedRouteImages = manifestAssets.filter((asset) => {
    if (!asset || typeof asset !== "object") return false;
    if (!["image", "illustration", "video"].includes(asset.category)) return false;
    if (asset.usage?.decorative === true) return false;
    const routes = Array.isArray(asset.usage?.routes) ? asset.usage.routes : [];
    return routes.includes(route);
  });

  if (expectedRouteImages.length > 0 && loadedNonDecorativeImageCount === 0 && brokenImageCount === 0) {
    issues.push(
      makeSubstanceIssue({
        index: issueIndex++,
        ruleId: "SUBSTANCE_MISSING_EXPECTED_MEDIA",
        severity: "MAJOR",
        route,
        viewport,
        target: { role: "region", accessibleName: null, selector: "main", tagName: "main" },
        expected: `Route ${route} renders ${expectedRouteImages.length} visual asset(s) declared in visual-manifest.json`,
        observed: `visual-manifest.json assigns ${expectedRouteImages.map((a) => a.id).join(", ")} to ${route}, but 0 non-decorative images rendered`,
        evidence: [{ expectedAssetIds: expectedRouteImages.map((a) => a.id) }],
        recommendedCorrection: "Render the expected visual-manifest assets on the assigned route or update visual-manifest usage.routes.",
      }),
    );
  }

  // Note: When allowMinimalistWithoutPhotos=true (default) and expectedRouteImages.length === 0,
  // 0 images passes cleanly. When allowDataFocusedDashboards=true (default), dashboards with charts
  // and 0 photos pass cleanly.
  return {
    ok: issues.length === 0,
    issues,
    summary: {
      route,
      imagesChecked: images.length,
      loadedNonDecorativeImages: loadedNonDecorativeImageCount,
      brokenImages: brokenImageCount,
      svgsChecked: svgs.length,
      emptySvgs: emptySvgCount,
      chartsChecked: charts.length,
      placeholderCharts: placeholderChartCount,
      skeletonsChecked: skeletons.length,
      unresolvedSkeletons: unresolvedSkeletonCount,
      emptyRequiredRegions: emptyRequiredRegionCount,
      minimalistAllowed: Boolean(allowMinimalistWithoutPhotos),
      dashboardAllowed: Boolean(allowDataFocusedDashboards),
      mediaProminence: options?.direction?.baseDimensions?.mediaProminence ?? null,
    },
  };
}
