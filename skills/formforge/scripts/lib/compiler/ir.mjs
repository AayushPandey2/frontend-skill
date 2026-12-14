import { getCapabilities } from "../core/config.mjs";
import { sha256 } from "../core/hash.mjs";
import { assertSchema } from "../core/schema.mjs";

export function buildDesignIr({ brief, dna, content, inventory, composition, selectedItems }) {
  const nodes = [];
  const bgItem = selectedItems.find((x) => x.category === "backgrounds") || null;
  const primaryButton = selectedItems.find((x) => x.category === "components" && x.family === "buttons")
    || selectedItems.find((x) => x.category === "components")
    || null;
  const motionItem = selectedItems.find((x) => x.category === "motion") || null;

  nodes.push({
    id: "doc-body",
    parentId: null,
    role: "document",
    tag: "body",
    region: "document",
    assetRef: bgItem?.id || null,
    contentRef: null,
    tokenAliases: {
      bg: "{semantic.surface.canvas}",
      text: "{semantic.ink.primary}",
    },
    layoutConstraints: { responsiveWidths: composition.responsive.canonicalWidths },
    responsiveOverrides: {},
    states: ["initial"],
    actions: [],
    accessibleName: brief.routes[0]?.title || brief.id,
  });

  nodes.push({
    id: "root-main",
    parentId: "doc-body",
    role: "main",
    tag: "main",
    region: "primary",
    assetRef: null,
    contentRef: "content.headline",
    tokenAliases: { maxWidth: "{primitive.spacing.maxWidth}" },
    layoutConstraints: { grammar: composition.grammar },
    responsiveOverrides: { mobile: "1fr" },
    states: ["initial"],
    actions: [],
    accessibleName: "Primary workspace",
  });

  for (const [idx, sec] of composition.sections.entries()) {
    const secId = sec.id;
    nodes.push({
      id: secId,
      parentId: "root-main",
      role: "section",
      tag: "section",
      region: sec.role,
      assetRef: idx === 0 ? null : sec.primaryAssetId,
      contentRef: sec.contentSlice,
      tokenAliases: { surface: "{semantic.surface.card}", radius: "{component.card.radius}" },
      layoutConstraints: { desktop: sec.desktopLayout, mobile: "1fr" },
      responsiveOverrides: {},
      states: ["initial"],
      actions: [],
      accessibleName: sec.purpose,
    });

    if (idx === 0) {
      nodes.push({
        id: "hero-heading",
        parentId: secId,
        role: "heading",
        tag: "h1",
        region: sec.role,
        assetRef: null,
        contentRef: content.headline,
        tokenAliases: { font: "{primitive.typography.displayFamily}" },
        layoutConstraints: {},
        responsiveOverrides: {},
        states: ["initial"],
        actions: [],
        accessibleName: content.headline,
      });

      if (primaryButton) {
        nodes.push({
          id: "hero-primary-cta",
          parentId: secId,
          role: "primary-cta",
          tag: "button",
          region: sec.role,
          assetRef: primaryButton.id,
          contentRef: content.primaryActionLabel,
          tokenAliases: {
            radius: "{component.button.radius}",
            bg: "{component.button.background}",
            fg: "{component.button.foreground}",
          },
          layoutConstraints: { minTouchTargetPx: 44 },
          responsiveOverrides: {},
          states: ["initial", "hover", "focus-visible", "active", "expanded"],
          actions: [
            {
              trigger: "click",
              targetId: "hero-action-output",
              effect: "toggle-expanded-result",
            },
          ],
          accessibleName: content.primaryActionLabel,
        });

        nodes.push({
          id: "hero-action-output",
          parentId: secId,
          role: "status-output",
          tag: "output",
          region: sec.role,
          assetRef: null,
          contentRef: `Action verified for ${brief.domain}: ${brief.primaryUserTask}`,
          tokenAliases: {},
          layoutConstraints: {},
          responsiveOverrides: {},
          states: ["hidden", "visible"],
          actions: [],
          accessibleName: "Action result",
        });
      }
    }
  }

  const caps = getCapabilities().adapters;
  const supported = Object.entries(caps).filter(([, v]) => v.status === "supported").map(([k]) => k);
  const adapter = supported.includes(brief.stack) ? brief.stack : "vanilla";

  const ir = {
    schemaVersion: "5.0.0",
    runId: brief.runId,
    producer: "formforge/compiler/ir",
    inputDigest: sha256({ briefId: brief.id, dnaId: dna.id }),
    createdAt: new Date().toISOString(),
    adapter,
    routes: brief.routes.map((r) => ({ id: r.id, path: r.path, title: r.title })),
    tokensRef: "plan/tokens.json",
    nodes,
    stateGraph: {
      initial: "idle",
      transitions: [
        { from: "idle", event: "activate-primary-cta", to: "expanded" },
        { from: "expanded", event: "activate-primary-cta", to: "idle" },
      ],
    },
    motionGraph: {
      personality: dna.motionPersonality,
      motionItemId: motionItem?.id || null,
      reducedMotionFallback: "static-instant-state",
    },
    accessibilityMap: {
      landmarks: ["main"],
      primaryHeading: content.headline,
      controls: nodes.filter((n) => n.tag === "button").map((n) => ({ id: n.id, label: n.accessibleName })),
    },
  };

  return assertSchema("design-ir", ir, "plan/design-ir.json");
}
