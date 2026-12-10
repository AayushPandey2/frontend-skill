---
id: FF-SRC-0019
schema_version: 1
kind: source
title: Miranda’s Paper Portfolio
summary: The public portfolio uses newspaper-like headers and project headlines and credits.
category: website
status: active
compatibility: Research reference only. Scoped Chromium render evidence.
url: https://www.niccolomiranda.com/
creator: Niccolò Miranda
purposes:
- EXPERIENCE
- EXPLORE
ambition:
- EXPRESSIVE
- EXPERIMENTAL
topics:
- editorial
- portfolio
- print-inspired
accessed_on: '2026-12-03'
availability: INSPECTED
inspected_material: Publisher material on editorial, portfolio, print-inspired.
license: Project photography, brands and layout are reference only. Use an original organizing metaphor and
  original content.
redistribution: REFERENCE_ONLY
relations: {}
evidence:
- kind: source_inspected
  method: Read the primary publisher’s public text and headings via direct HTML extraction
  scope: The public portfolio uses newspaper-like headers and project headlines and credits.
  result: PASS
  limitations: Browser scope is limited to rendered states listed in the visual register. No stack attribution,
    performance or keyboard certification.
- kind: browser_rendered
  method: Inspected local Chromium 150.0.7871.250 captures of the public URL at 1440 × 864 and 390 × 844 CSS
    px
  scope: Desktop capture shows the page in a tilted newspaper state. The scrolled desktop sample and narrow
    sample show aligned masthead, portrait and stacked typographic blocks.
  result: PASS
  limitations: Viewport and elapsed time differ. The snapshots establish appearance at those states. Causation,
    trigger and full motion are untested.
---

# Miranda’s Paper Portfolio

[Primary publisher](https://www.niccolomiranda.com/)

## Observed in the source

The public portfolio uses newspaper-like headers and project headlines and credits. Its recurring newspaper vocabulary establishes a single artifact metaphor for both the collected work and the surrounding interface.

**Browser observation.** Desktop capture shows the page in a tilted newspaper state. The scrolled desktop sample and narrow sample show aligned masthead, portrait and stacked typographic blocks. Viewport and elapsed time differ. The snapshots establish appearance at those states. Causation, trigger and full motion are untested.

**Motion observation.** Five Chromium frames at 1440 × 864 CSS px showed the sheet entering from below, rotating and filling the viewport. All samples were at scrollY 0, 186–5,303 ms after navigation resolved. There was no user input. Reduced motion, reversibility and the animation code remain unverified.

## Transfer to original work

Design a portfolio around an organizing artifact with its own index and hierarchy. Keep credit and project labels legible and usable independently of large typographic motifs.

## Limits and rights

Browser scope is limited to rendered states listed in the visual register. No stack attribution, performance or keyboard certification. Project photography, brands and layout are reference only. Use an original organizing metaphor and original content.

## Follow-up

Which edition cues survive a narrow screen, and where do display headlines or dense secondary fragments interrupt orientation?
