---
id: FF-TECH-0015
schema_version: 1
kind: technique
title: Local evidence and caveat
summary: Move the finding, measure and caveat as a unit when an editorial layout or representation changes.
category: composition
status: active
compatibility: Fits reports, editorial comparisons and explanatory charts with a stated scope. Reuse the existing data definitions.
entry_type: technique
taste_theme: "T05 — Dark Telemetry & Command Deck"
select_when:
- A comparison needs an adjacent qualifier to prevent an unsupported inference.
- The same content moves between lead and supporting positions or between different sizes of figure.
avoid_when:
- Grouping two measures implies comparison across incompatible scopes or units.
- Free arrangement would separate an essential limitation from the claim it qualifies.
parameters:
- 'Fixed: Keep names, units, population, observation window, exclusions and methodology route.'
- 'Variable: Vary lead position, visual representation, measure and supporting detail.'
- 'Fallback: Show a text comparison with the same qualifier when charts or media are absent.'
responsive: "At 390px stack claim, measure and caveat as a unit. At 1440px align several units against the same annotation column."
purposes: [INFORM, LEARN, OPERATE]
ambition: [PRESERVE, RESTRAINED]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [COMPONENT, SECTION, SURFACE]
technical_complexity: simple
visual_complexity: moderate
interaction: Keep methodology reachable by name. If scope changes, update the visible definition and qualifier together with the values.
accessibility: "Use explicit text labels and values with the qualifying statement available without hover or imagery. Meet WCAG 2.2 AA for the actual colors and controls. Retain visible focus and a settled state under reduced motion."
performance: Keep a native text representation. Add chart complexity only for a comparison the text and layout cannot serve on their own.
relations:
  INSPIRED_BY: [FF-STUDY-0011, FF-STUDY-0031]
  COMPLEMENTS: [FF-TECH-0009, FF-TECH-0013]
evidence:
- kind: browser_rendered
  method: Comparison of identical content in three original layouts in headless Chromium
  scope: Claim, site totals, scale and caveat preserved when figure order, viewport and media availability change
  result: PASS
  limitations: Fixed fictional comparison. No dynamic selection, study of reader inference or screen-reader audit.
---

# Local evidence and caveat

## Taste Signature

Keep the evidence unit on a low-glare dark deck with tabular values and restrained rules.

## Mechanism

Group the finding, exact comparison and short qualifier before deciding which region leads. Use direct labels, a shared scale where appropriate, and a visible route to methods. For a wider follow-up comparison, state its new population and exclusions before the reader draws the next conclusion. [Claim, comparison and caveat](../../observatory/case-studies/editorial/claim-comparison-caveat.md) · [Portable metric definition](../../observatory/case-studies/computational/portable-metric-definition.md)

Move the whole group when it reflows. Keep a competing title, figure or journal entry outside that group so it cannot interrupt the qualifier. Check whether a reader receiving only text still has the evidence and its scope. A dusk survey can report eight signs at one site and three at another, then state that the counts describe one visit and give no wildlife population estimate. Place details such as the field procedure on a named methods route. [Direct chart labels](../color/selective-chart-accent.md)
