---
id: FF-TECH-0072
schema_version: 1
kind: technique
title: "Live node topology graph"
summary: "An understated dark node-and-edge diagram pairs current topology with a directly usable text summary."
category: objects
status: active
compatibility: "Native HTML and CSS with optional local JavaScript. Render an HTML list or table with the same connectivity and statuses."
entry_type: pattern
taste_theme: "T05 — Dark Telemetry & Command Deck"
select_when:
- "Operators need to see which relationships are currently active."
- "The node set is small enough to label with stable IDs."
avoid_when:
- "Dense graphs need constant animation to remain legible."
- "Edge color alone would identify an outage."
parameters:
- 'Fixed: Nodes and edges have named states and stable IDs.'
- 'Variable: Use 1px edges with a separate highlighted path and 4–6px node cores.'
- 'Fallback: Render an HTML list or table with the same connectivity and statuses.'
responsive: "At 390px, show the readable list first with a bounded static diagram. At 1440px, place the SVG next to the list and keep labels outside dense crossings."
purposes: [OPERATE, INFORM, EXPLORE]
ambition: [RESTRAINED, EXPRESSIVE]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [COMPONENT]
technical_complexity: moderate
visual_complexity: moderate
interaction: "Select nodes through labeled HTML buttons or list links and update the visible summary with the graph."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Expose edge direction and status through words or shapes and make focus independent of glow. Keep focus visible and preserve the settled state under reduced motion."
performance: "Reuse existing SVG paths and update only changed data classes."
---

# Live node topology graph

## Taste Signature

Cool hairlines connect sparse nodes over slate. Monospace labels and one bright path resemble a
telemetry snapshot.

## Mechanism

Use inline SVG `line` and `circle` elements driven by stable record IDs. Mirror adjacency and status
in an HTML list or table. Highlight a selected route using a class tied to the list selection.

## Failure Modes & Guardrails

- Crossing edges hide a failure → emphasize the one affected path and list both endpoints.
- Live refresh moves focus → keep layout and node IDs stable during updates.
