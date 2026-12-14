import { sha256 } from "../core/hash.mjs";

export function extractSiteFingerprint({ brief = {}, ir = {}, snapshot = {}, tokens = {}, backgroundPlan = {} } = {}) {
  const sections = (ir.nodes || []).filter((n) => n.role === "section").map((n) => n.region);
  const features = {
    domain: brief.domain || "general",
    archetype: brief.experienceArchetype || "marketing",
    sectionFlow: sections.join(">"),
    sectionCount: sections.length,
    headingCount: (snapshot.headings || []).length,
    controlCount: (snapshot.controls || []).length,
    backgroundId: backgroundPlan.selectedBackgroundId || backgroundPlan.selectedId || "plain",
    paletteBg: tokens.dtcg?.primitive?.color?.bg?.$value || tokens.dtcg?.color?.background?.$value || null,
    paletteAccent: tokens.dtcg?.primitive?.color?.accent?.$value || null,
    displayFont: tokens.dtcg?.primitive?.typography?.displayFamily?.$value || snapshot.bodyFont || null,
    motionProfile: brief.motionProfile || "product",
  };
  return {
    hash: sha256(features),
    features,
  };
}
