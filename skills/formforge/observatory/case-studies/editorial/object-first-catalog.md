---
id: FF-STUDY-0010
schema_version: 1
kind: study
title: Stripe Press and the object-first catalog
summary: Separate shelf position, stable bibliographic identity and edition metadata so visitors can browse
  visually or arrive at a specific item.
category: expressive
status: active
compatibility: Desktop shelf and one narrow book route. Complete responsive catalog reflow and cover controls
  remain unverified.
observations:
- The book route supplies identity, description and format information while the publisher groups multimedia
  separately.
inferences:
- Provide canonical item IDs under both visual browsing and text-based lookup.
purposes:
- EXPLORE
- INFORM
ambition:
- EXPRESSIVE
intents:
- EXPLORE
- CREATE
scope:
- SURFACE
technical_complexity: moderate
visual_complexity: moderate
interaction: Live behavior unverified beyond declared study scope
accessibility: Keep text identity reachable without a canvas, image or gesture.
performance: No measured asset weight or renderer claims.
relations:
  INSPIRED_BY:
  - FF-SRC-0014
evidence:
- kind: source_inspected
  method: Scoped inspection as recorded for those claims
  scope: Claim register C01, C03
  result: PASS
  limitations: See the individual claim limitations.
- kind: browser_rendered
  method: Inspection of rendered page or publisher specimen
  scope: The desktop shelf shows a foreground book and a strip of adjacent titles; a narrow book route
    shows cover and title vertically.
  result: PASS
  limitations: Different routes; cover gesture and full responsive behavior unverified.
---

# Stripe Press and the object-first catalog

**Scope:** Visual composition study. Desktop shelf and one narrow book route. Complete responsive catalog reflow and cover controls remain unverified.

## Decision

Use the collection object as the initial entry point when objects can be recognized by appearance and the visitor is choosing among them. Use stable label, edition and destination when the visitor already knows the title. Shelf position is an orientation aid; the object ID survives reordering.

## Catalogue structure

Stripe Press separates featured releases, the full book collection and multimedia. Public item material names title and author, describes the book and presents format choices. Loaded desktop shelf frames show a foreground book cover against a broad scenic field, with neighboring titles in a running header. A narrow book-route sample shows a cover and its title in a vertical frame. These are different routes and establish different content roles, not a matched breakpoint. The text extraction of Poor Charlie's Almanack also lists a numbered sequence of books. A number phrased as position in a deck describes that deck at that point. It is weak as permanent accession metadata unless backed by a separate stable identifier. The distinction changes the site architecture: browsing can vary width, highlight and ordering while deep item pages carry the recognized title and record details.

Freeze canonical item identity, name, and return path. Vary motif, cover proportions, density, edition display and featured order. In a paleontology catalog, lead with specimen photos for discovery and accession code for direct retrieval. In a technical component library, use a preview tile for visual selection and a name-and-capability index for known-item lookup. On a narrow route move the title and primary action before supporting edition detail, preserve return context, and keep media optional. A CSS image shelf can provide a quick browsing layer. Additional object depth is a proposal contingent on better comparison or interpretation. Failure comes from image-only identity, misleading sequence numbers, and reset-to-start navigation. Candidate R05-T11; compare the Rijksmuseum entry.


**Sources and credits:** [FF-SRC-0014](../../sources/editorial-type/stripe.md) — Stripe Press. Research reference only.

## Claim register

| ID | Classification | Claim | Evidence | Limitation |
| --- | --- | --- | --- | --- |
| C01 | PUBLISHER_DOCUMENTED | The book route supplies identity, description and format information while the publisher groups multimedia separately. | Canonical Stripe Press catalog and signed-out route /book/poor-charlies-almanack. | Publisher page content, with commerce controls left untouched. |
| C02 | OBSERVED_VISUAL | The desktop shelf shows a foreground book and a strip of adjacent titles; a narrow book route shows cover and title vertically. | Phase 06 Stripe Press recovered shelf and item frames. | Different routes; cover gesture and full responsive behavior unverified. |
| C03 | PUBLISHER_DOCUMENTED | A numbered text sequence indicates book progression in the publisher's public item material. | Public item route text and catalog content. | A position does not establish an official accession ID. |
| C04 | PROPOSED_ADAPTATION | Provide canonical item IDs under both visual browsing and text-based lookup. | Specimen catalog and component library examples. | Test media failure, 390px, direct item link and preserved return order. |
