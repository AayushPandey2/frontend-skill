export const ARCHETYPE_GRAMMARS = Object.freeze({
  marketing: {
    id: "marketing",
    desktopGrid: "repeat(12, minmax(0, 1fr))",
    heroColumns: "7fr 5fr",
    sectionPattern: ["hero-proof", "capability-specimen", "architecture-detail", "closing-action"],
  },
  application: {
    id: "application",
    desktopGrid: "260px minmax(0, 1fr)",
    heroColumns: "1fr",
    sectionPattern: ["workspace-header", "metrics-and-controls", "operational-ledger"],
  },
  commerce: {
    id: "commerce",
    desktopGrid: "repeat(12, minmax(0, 1fr))",
    heroColumns: "6fr 6fr",
    sectionPattern: ["product-stage", "variant-configurator", "specifications-matrix", "acquisition-band"],
  },
  editorial: {
    id: "editorial",
    desktopGrid: "repeat(12, minmax(0, 1fr))",
    heroColumns: "5fr 7fr",
    sectionPattern: ["editorial-opening", "featured-plate", "monograph-notes", "index-closing"],
  },
  documentation: {
    id: "documentation",
    desktopGrid: "240px minmax(0, 1fr)",
    heroColumns: "1fr",
    sectionPattern: ["docs-header", "quickstart-workbench", "protocol-reference", "troubleshooting"],
  },
  mobile: {
    id: "mobile",
    desktopGrid: "minmax(0, 480px)",
    heroColumns: "1fr",
    sectionPattern: ["task-opening", "interactive-controls", "confirmation-summary"],
  },
  immersive: {
    id: "immersive",
    desktopGrid: "repeat(12, minmax(0, 1fr))",
    heroColumns: "1fr",
    sectionPattern: ["stage-opening", "interactive-scene", "artifact-detail", "closing-invite"],
  },
});

export function getArchetypeGrammar(archetype) {
  return ARCHETYPE_GRAMMARS[archetype] || ARCHETYPE_GRAMMARS.marketing;
}
