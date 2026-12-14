import { getThresholds } from "../core/config.mjs";
import { sha256 } from "../core/hash.mjs";
import { assertSchema } from "../core/schema.mjs";

export function buildInventory(brief) {
  const thresholds = getThresholds();
  const instances = [];

  for (const route of brief.routes) {
    instances.push({
      instanceId: `${route.id}-background`,
      route: route.path,
      region: "document",
      semanticRole: "background",
      requiredStates: ["initial"],
      task: "Visual ground and legibility framing",
      viewportBehavior: { responsiveWidths: thresholds.viewports, mobileSafe: true },
      interaction: "none",
      eligibleCategories: ["backgrounds"],
      expectedEvidence: ["computed-background", "contrast"],
      exclusions: [],
    });

    instances.push({
      instanceId: `${route.id}-hero-primary-cta`,
      route: route.path,
      region: "hero",
      semanticRole: "buttons",
      requiredStates: ["default", "hover", "focus-visible", "active"],
      task: brief.primaryUserTask,
      viewportBehavior: { responsiveWidths: thresholds.viewports, touchTargetMinPx: 44 },
      interaction: "click-or-keyboard-activate",
      eligibleCategories: ["components"],
      expectedEvidence: ["dom-visible", "interaction-delta", "rounded-geometry"],
      exclusions: [],
    });

    if (/form|contact|subscribe|signup|checkout|book|login/i.test(brief.rawBrief)) {
      instances.push({
        instanceId: `${route.id}-primary-input`,
        route: route.path,
        region: "task-flow",
        semanticRole: "inputs",
        requiredStates: ["default", "focus-visible", "error"],
        task: "Collect and validate user input",
        viewportBehavior: { responsiveWidths: thresholds.viewports, mobileSafe: true },
        interaction: "input-and-submit",
        eligibleCategories: ["components"],
        expectedEvidence: ["dom-visible", "accessible-label", "rounded-geometry"],
        exclusions: [],
      });
    }

    if (/tab|filter|switch|compare|pricing|config|dashboard/i.test(brief.rawBrief)) {
      instances.push({
        instanceId: `${route.id}-view-switcher`,
        route: route.path,
        region: "workspace",
        semanticRole: "tabs-segments",
        requiredStates: ["default", "selected", "focus-visible"],
        task: "Switch active dataset or view",
        viewportBehavior: { responsiveWidths: thresholds.viewports, mobileSafe: true },
        interaction: "click-or-arrow-keys",
        eligibleCategories: ["components"],
        expectedEvidence: ["dom-visible", "state-change"],
        exclusions: [],
      });
    }
  }

  return assertSchema(
    "inventory",
    {
      schemaVersion: "5.0.0",
      runId: brief.runId,
      producer: "formforge/planning/inventory",
      inputDigest: sha256(brief),
      createdAt: new Date().toISOString(),
      frozen: true,
      instances,
    },
    "plan/inventory.json",
  );
}
