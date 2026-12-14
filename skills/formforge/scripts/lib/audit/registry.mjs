import { badArgs } from "../core/errors.mjs";
import { inspectStaticSource } from "./static/source.mjs";
import { inspectStaticDependencies } from "./static/dependencies.mjs";
import { inspectStaticArtifacts } from "./static/artifacts.mjs";
import { inspectStaticProvenance } from "./static/provenance.mjs";
import { inspectStaticCopy } from "./static/copy.mjs";
import { inspectVisualLayout } from "./visual/layout.mjs";
import { inspectVisualType } from "./visual/type.mjs";
import { inspectVisualColor } from "./visual/color.mjs";
import { inspectVisualGeometry } from "./visual/geometry.mjs";
import { inspectVisualBackground } from "./visual/background.mjs";
import { inspectVisualMedia } from "./visual/media.mjs";
import { inspectVisualIcons } from "./visual/icons.mjs";
import { inspectVisualCoherence } from "./visual/coherence.mjs";
import { inspectBehaviorComponents } from "./behavior/components.mjs";
import { inspectBehaviorUsage } from "./behavior/usage.mjs";
import { inspectBehaviorInteractions } from "./behavior/interactions.mjs";
import { inspectBehaviorStates } from "./behavior/states.mjs";
import { inspectBehaviorMotion } from "./behavior/motion.mjs";
import { inspectBehaviorScenes } from "./behavior/scenes.mjs";
import { inspectBehaviorEffects } from "./behavior/effects.mjs";
import { inspectBehaviorDiagrams } from "./behavior/diagrams.mjs";
import { inspectQualityAccessibility } from "./quality/accessibility.mjs";
import { inspectQualityResponsive } from "./quality/responsive.mjs";
import { inspectQualityPerformance } from "./quality/performance.mjs";
import { inspectQualityResilience } from "./quality/resilience.mjs";
import { inspectQualityOriginality } from "./quality/originality.mjs";
import { inspectEvidenceCapture } from "./evidence/capture.mjs";
import { inspectEvidenceVerify } from "./evidence/verify.mjs";

export const INSPECTOR_REGISTRY = Object.freeze({
  "static/artifacts": inspectStaticArtifacts,
  "static/provenance": inspectStaticProvenance,
  "static/dependencies": inspectStaticDependencies,
  "static/source": inspectStaticSource,
  "static/copy": inspectStaticCopy,
  "evidence/capture": inspectEvidenceCapture,
  "visual/layout": inspectVisualLayout,
  "visual/type": inspectVisualType,
  "visual/color": inspectVisualColor,
  "visual/geometry": inspectVisualGeometry,
  "visual/background": inspectVisualBackground,
  "visual/media": inspectVisualMedia,
  "visual/icons": inspectVisualIcons,
  "visual/coherence": inspectVisualCoherence,
  "behavior/components": inspectBehaviorComponents,
  "behavior/usage": inspectBehaviorUsage,
  "behavior/interactions": inspectBehaviorInteractions,
  "behavior/states": inspectBehaviorStates,
  "behavior/motion": inspectBehaviorMotion,
  "behavior/scenes": inspectBehaviorScenes,
  "behavior/effects": inspectBehaviorEffects,
  "behavior/diagrams": inspectBehaviorDiagrams,
  "quality/accessibility": inspectQualityAccessibility,
  "quality/responsive": inspectQualityResponsive,
  "quality/performance": inspectQualityPerformance,
  "quality/resilience": inspectQualityResilience,
  "quality/originality": inspectQualityOriginality,
  "evidence/verify": inspectEvidenceVerify,
});

export const STATIC_INSPECTOR_IDS = new Set([
  "static/artifacts",
  "static/provenance",
  "static/dependencies",
  "static/source",
  "static/copy",
]);

export function listInspectors() {
  return Object.keys(INSPECTOR_REGISTRY);
}

export function getInspector(id) {
  if (!Object.hasOwn(INSPECTOR_REGISTRY, id)) {
    throw badArgs(`Unknown audit inspector '${id}'`, { knownInspectors: listInspectors() });
  }
  return INSPECTOR_REGISTRY[id];
}

export function resolveInspectorSelection({ all = true, inspect = null } = {}) {
  if (!inspect) {
    return listInspectors();
  }
  const tokens = Array.isArray(inspect)
    ? inspect
    : String(inspect).split(",").map((s) => s.trim()).filter(Boolean);

  if (tokens.length === 0) {
    throw badArgs("Empty --inspect selector list");
  }

  const allIds = listInspectors();
  const resolved = [];
  for (const tok of tokens) {
    if (Object.hasOwn(INSPECTOR_REGISTRY, tok)) {
      if (!resolved.includes(tok)) resolved.push(tok);
      continue;
    }
    const matches = allIds.filter((id) => id.endsWith(`/${tok}`));
    if (matches.length === 1) {
      if (!resolved.includes(matches[0])) resolved.push(matches[0]);
      continue;
    }
    if (matches.length > 1) {
      throw badArgs(`Ambiguous inspector alias '${tok}'`, { matches });
    }
    throw badArgs(`Unknown inspector '${tok}'`, { knownInspectors: allIds });
  }
  return resolved;
}
