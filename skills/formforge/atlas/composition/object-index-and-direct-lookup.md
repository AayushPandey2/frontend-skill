---
id: FF-TECH-0014
schema_version: 1
kind: technique
title: Object index and direct lookup
summary: Pair an optional visual jacket with usable names, stable record IDs and a single destination per object.
category: composition
status: active
compatibility: Works with existing records and conceptually separate subject and format fields. Use ordinary links for durable destinations.
entry_type: technique
taste_theme: "T02 — Industrial Hardware Instrument"
select_when:
- Some visitors browse by subject or appearance while others arrive with an exact object name or ID.
- One collection supports both a guided narrative and direct record navigation.
avoid_when:
- The underlying record lacks a stable identifier and cannot support durable links.
- An image-only gallery would conceal names, identities or primary routes when media fails.
parameters:
- 'Fixed: Keep canonical name, accession, destination and return route visible.'
- 'Variable: Vary feature order, illustration proportion, crop and subject grouping.'
- 'Fallback: Keep the same record links and explicit formats in a plain index without media or script.'
responsive: "At 390px stack direct text links with formats. At 1440px align specimen jackets beside explicit lookup fields."
purposes: [EXPLORE, INFORM, LEARN]
ambition: [PRESERVE, RESTRAINED, EXPRESSIVE]
intents: [CREATE, REDESIGN, EXTEND, ADAPT]
scope: [SECTION, SURFACE, FLOW]
technical_complexity: moderate
visual_complexity: moderate
interaction: Use named links for discovery and an optional name or ID filter. Announce results, handle no matches, and keep durable deep links independent of filtering.
accessibility: "Keep complete names, topics and formats in live text, and test keyboard focus, direct arrival, empty results and index return. Meet WCAG 2.2 AA for the actual colors and controls. Retain visible focus and a settled state under reduced motion."
performance: Serve appropriate jacket sizes. Keep a plain index usable without media or scripting.
relations:
  INSPIRED_BY: [FF-STUDY-0010, FF-STUDY-0013, FF-STUDY-0014]
evidence:
- kind: interaction_tested
  method: Headless Chromium keyboard and route checks on an original three-record collection
  scope: Browse, name and exact ID lookup, empty and clear states, direct record arrival, return with filter retained, and text-only routing
  result: PASS
  limitations: Local fixture and one engine. Large collections, full assistive-technology behavior and production search were not evaluated.
---

# Object index and direct lookup

## Taste Signature

Use an aluminum-gray object tray, stable accession numbers and one signal notch for selection.

## Mechanism

Choose a canonical name and accession first. Use the object jacket as a browsing cue and let the adjacent label identify the record when the picture fails. Give narrative links, catalog links and filtered results the same destination. Treat featured placement as flexible. [Object-first catalog](../../observatory/case-studies/editorial/object-first-catalog.md) · [Browse and exact lookup](../../observatory/case-studies/editorial/browse-and-exact-lookup.md)

Separate the subject that helps a visitor browse from the format that tells them what the record contains. A shoreline collection can group a torch and cast under Observation while labeling them Instrument and Cast. A field note can appear under Recording with its own format. Keep the accession visible in either path. [Editorial topic and format](../../observatory/case-studies/editorial/topic-and-editorial-format.md)

Start with a named text index. Add filtering when it saves scanning, with a result count, a meaningful empty state and a clear action. Keep direct record links independent of the current filter. Verify that opening a matching record and returning to the index preserves the query when that remains helpful. Test long localized titles, direct URLs, absent artwork and the no-script list.
