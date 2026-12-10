---
id: FF-SRC-0023
schema_version: 1
kind: source
title: Teenage Engineering OP–1 field
summary: The manufacturer pairs descriptions of the screen, physical controls and enclosure with exact working
  modes.
category: website
status: active
compatibility: Research reference only. Scoped Chromium render evidence.
url: https://teenage.engineering/products/op-1
creator: teenage engineering
purposes:
- PERSUADE
- LEARN
ambition:
- RESTRAINED
- EXPRESSIVE
topics:
- industrial-interfaces
- recording
- product-staging
accessed_on: '2026-12-03'
availability: INSPECTED
inspected_material: Publisher material on industrial-interfaces, recording, product-staging.
license: Hardware graphics, fonts, illustrations and device imagery are research only.
redistribution: REFERENCE_ONLY
relations: {}
evidence:
- kind: source_inspected
  method: Read the primary publisher’s public text and headings via direct HTML extraction
  scope: The manufacturer pairs descriptions of the screen, physical controls and enclosure with exact working
    modes.
  result: PASS
  limitations: Product and companion guide are public documentation. Physical device operation and product
    prototypes were not tested.
- kind: browser_rendered
  method: Inspected local Chromium 150.0.7871.250 captures of the public URL at 1440 × 864 and 390 × 844 CSS
    px
  scope: The product is shown vertically with a top crop on desktop, while at 390px more of the whole object
    is visible above the next headline.
  result: PASS
  limitations: Upper product page and desktop scroll only. Physical controls and audio were outside this review.
---

# Teenage Engineering OP–1 field

[Primary publisher](https://teenage.engineering/products/op-1)

## Observed in the source

The manufacturer pairs descriptions of the screen, physical controls and enclosure with exact working modes. Its companion field guide describes multiple tapes and recording actions such as lift and drop using the vocabulary of the instrument.

[Supporting publisher material 1](https://teenage.engineering/guides/op-1)

**Browser observation.** The product is shown vertically with a top crop on desktop, while at 390px more of the whole object is visible above the next headline. Upper product page and desktop scroll only. Physical controls and audio were outside this review.

## Transfer to original work

Use technical labels and a diagram of actionable regions when a product has distinct controls or modes. Keep hardware metaphors consistent with the actual state machine.

## Limits and rights

Product and companion guide are public documentation. Physical device operation and product prototypes were not tested. Hardware graphics, fonts, illustrations and device imagery are research only.

## Follow-up

How does the guide keep hardware control positions and software mode differences intelligible across a dense sequence of explanations?
