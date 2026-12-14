import { getThresholds } from "../core/config.mjs";

export function buildResponsivePlan(sections, grammar) {
  const thresholds = getThresholds();
  const widths = thresholds.viewports;
  const substitutions = [];

  if (grammar.id === "application" || grammar.id === "documentation") {
    substitutions.push({
      desktopPattern: "persistent-sidebar-nav",
      mobilePattern: "collapsible-disclosure-nav",
      breakpointPx: 768,
      rationale: "Preserve main content width at 320px and 390px without hiding navigation links.",
    });
  }

  return {
    canonicalWidths: widths,
    preserveDomOrder: true,
    allowHorizontalOverflow: thresholds.horizontalOverflowTolerancePx > 0,
    substitutions,
    rules: sections.map((sec) => ({
      sectionId: sec.id,
      at320: "1fr",
      at390: "1fr",
      at768: sec.desktopLayout,
      at1024: sec.desktopLayout,
      at1440: sec.desktopLayout,
    })),
  };
}
