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
select_when:
- Some visitors browse by subject or appearance while others arrive with an exact object name or ID.
- One collection supports both a guided narrative and direct record navigation.
avoid_when:
- The underlying record lacks a stable identifier and cannot support durable links.
- An image-only gallery would conceal names, identities or primary routes when media fails.
parameters:
- 'Fixed: canonical name, accession, destination, and a visible route back to the index.'
- 'Variable: feature order, illustration proportion, crop and subject grouping.'
- 'Lookup: keep subject and record format explicit and connect filtered results to identical record links.'
responsive: Place a reachable text label with each jacket and keep metadata in the stack. Preserve reading order with media and scripts unavailable.
purposes: [EXPLORE, INFORM, LEARN]
ambition: [PRESERVE, RESTRAINED, EXPRESSIVE]
intents: [CREATE, REDESIGN, EXTEND, ADAPT]
scope: [SECTION, SURFACE, FLOW]
technical_complexity: moderate
visual_complexity: moderate
interaction: Use named links for discovery and an optional name or ID filter. Announce results, handle no matches, and keep durable deep links independent of filtering.
accessibility: Keep complete names, topics and formats in live text, and test keyboard focus, direct arrival, empty results and index return.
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

Choose a canonical name and accession first. Use the object jacket as a browsing cue and let the adjacent label identify the record when the picture fails. Give narrative links, catalog links and filtered results the same destination. Treat featured placement as flexible. [Object-first catalog](../../observatory/case-studies/editorial/object-first-catalog.md) · [Browse and exact lookup](../../observatory/case-studies/editorial/browse-and-exact-lookup.md)

Separate the subject that helps a visitor browse from the format that tells them what the record contains. A shoreline collection can group a torch and cast under Observation while labeling them Instrument and Cast. A field note can appear under Recording with its own format. Keep the accession visible in either path. [Editorial topic and format](../../observatory/case-studies/editorial/topic-and-editorial-format.md)

Start with a named text index. Add filtering when it saves scanning, with a result count, a meaningful empty state and a clear action. Keep direct record links independent of the current filter. Verify that opening a matching record and returning to the index preserves the query when that remains helpful. Test long localized titles, direct URLs, absent artwork and the no-script list.
