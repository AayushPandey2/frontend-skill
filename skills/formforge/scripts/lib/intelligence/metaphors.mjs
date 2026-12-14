export function deriveMetaphors(brief) {
  const map = {
    ai: { mechanism: "Connected inference graph trace", link: "Visualizes model routing and latency paths directly", feasibility: "SVG/CSS", fallback: "Static architecture diagram" },
    devtools: { mechanism: "Command ledger & protocol frames", link: "Reflects CLI execution and deterministic verification", feasibility: "HTML/CSS", fallback: "Plain structured spec list" },
    finance: { mechanism: "Precision ledger & delta bands", link: "Surfaces balances, spreads, and audit trails clearly", feasibility: "HTML/CSS/SVG", fallback: "Semantic data table" },
    architecture: { mechanism: "Drafting plates & proportional grid", link: "Echoes architectural elevation drawings and material boards", feasibility: "CSS Grid/SVG", fallback: "Single-column monograph" },
    music: { mechanism: "Harmonic waveform bars & stage rhythm", link: "Translates cadence and tempo into interactive controls", feasibility: "SVG/CSS", fallback: "Static release index" },
    restaurant: { mechanism: "Tactile menu card & warm grain", link: "Evokes printed dining menus and culinary craft", feasibility: "HTML/CSS", fallback: "Clean text menu" },
    research: { mechanism: "Topographic contour & specimen plates", link: "Mirrors scientific instrumentation and field logs", feasibility: "SVG/CSS", fallback: "Structured abstract" },
  };
  const chosen = map[brief.domain] || {
    mechanism: "Focused task workbench",
    link: `Centers the visitor's primary task: ${brief.primaryUserTask}`,
    feasibility: "HTML/CSS",
    fallback: "Semantic linear flow",
  };
  return {
    primary: chosen,
    alternatives: [
      { mechanism: "Asymmetric editorial plate", link: "Pairs primary statement with live specimen", feasibility: "CSS Grid", fallback: "Stacked flow" },
      { mechanism: "Interactive state demonstrator", link: "Lets visitors test real control outcomes immediately", feasibility: "HTML/JS", fallback: "Static state summary" },
    ],
    accessibilityNote: "Metaphor never obscures primary action, reading order, or contrast.",
  };
}
