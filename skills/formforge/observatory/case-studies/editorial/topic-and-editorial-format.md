---
id: FF-STUDY-0013
schema_version: 1
kind: study
title: The Creative Independent and a text-led editorial archive
summary: Separate what an article addresses from how the publisher treats it, using descriptive titles
  as the first navigation layer.
category: expressive
status: active
compatibility: Public text and archive taxonomy. Rendered navigation reflow and topic filtering behavior
  unverified.
observations:
- The public archive exposes editorial formats, themes and disciplines, and publishes descriptive, topic-led
  entry titles.
inferences:
- Make topic and form separately navigable while keeping the title as the index's decision surface.
purposes:
- INFORM
- EXPLORE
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
accessibility: Expose editorial format and topic as readable metadata on independently usable links.
performance: No site performance comparison.
relations:
  INSPIRED_BY:
  - FF-SRC-0017
evidence:
- kind: source_inspected
  method: Primary publisher documentation or content
  scope: The public archive exposes editorial formats, themes and disciplines, and publishes descriptive,
    topic-led entry titles.
  result: PASS
  limitations: Text scope only; no verified effect of taxonomy on visitor behavior.
---

# The Creative Independent and a text-led editorial archive

**Scope:** Documented mechanism study. Public text and archive taxonomy. Rendered navigation reflow and topic filtering behavior unverified.

## Decision

Use a title-led index for a collection whose visitors arrive with questions or interests that can be stated in words. A title should help readers decide whether to open the item. Format helps determine the expected kind of answer; topic helps find recurring subject matter.

## Structure and adaptation

The Creative Independent publishes interviews, guides, essays and other formats alongside titles framed as questions or concrete topics. The public text separately exposes a format menu and Themes and Disciplines filter vocabulary. The archive's article titles are specific enough to carry the choice without a preview image. This separates the work of an editorial headline from the work of archive navigation. A stable label for format sets a promise about treatment. A stable topic term connects pieces whose titles differ widely. Translation and new editorial programs can expand the vocabulary without changing the reading structure.

For an original resident-learning archive, keep topic such as "winter preparation" and format such as "walkthrough" independent. Postcards or features may use photography, while the searchable archive prioritizes title, form and useful date. For an engineering knowledge base, choose a problem-led heading, show whether the entry is a failure analysis or a procedure, and provide links to related practices. At narrow widths let titles wrap and put secondary metadata after them in reading order. Test multi-format items and avoid forcing each title into a thumbnail grid whose image consumes space without aiding choice. A nested menu is excessive when two clear entry points and a search field solve the main task. Candidate R05-T14.


**Sources and credits:** [FF-SRC-0017](../../sources/editorial-type/tci.md) — The Creative Independent. Research reference only.

## Claim register

| ID | Classification | Claim | Evidence | Limitation |
| --- | --- | --- | --- | --- |
| C01 | PUBLISHER_DOCUMENTED | The public archive exposes editorial formats, themes and disciplines, and publishes descriptive, topic-led entry titles. | The Creative Independent archive and entry listings. | Text scope only; no verified effect of taxonomy on visitor behavior. |
| C02 | PROPOSED_ADAPTATION | Make topic and form separately navigable while keeping the title as the index's decision surface. | Original resident and engineering examples. | Test long titles and overlap between form and topic. |
