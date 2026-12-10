---
id: FF-SRC-0012
schema_version: 1
kind: source
title: Claude Citations source granularity
summary: The developer guide distinguishes default sentence-based chunking from author-supplied custom content
  blocks.
category: documentation
status: active
compatibility: Research reference only. Published or static text evidence.
url: https://platform.claude.com/docs/en/build-with-claude/citations
creator: Anthropic
purposes:
- INFORM
- OPERATE
ambition:
- PRESERVE
- RESTRAINED
topics:
- AI-workflow
- citations
- provenance
accessed_on: '2026-12-03'
availability: INSPECTED
inspected_material: Publisher material on AI-workflow, citations, provenance.
license: Published docs for reference only. No sample text, code or interface assets are shipped.
redistribution: REFERENCE_ONLY
relations: {}
evidence:
- kind: source_inspected
  method: Read the primary publisher’s public text and headings via direct HTML extraction
  scope: The developer guide distinguishes default sentence-based chunking from author-supplied custom content
    blocks.
  result: PASS
  limitations: Public API documentation only. The resulting citation UI and accessibility were not observed.
---

# Claude Citations source granularity

[Primary publisher](https://platform.claude.com/docs/en/build-with-claude/citations)

## Observed in the source

The developer guide distinguishes default sentence-based chunking from author-supplied custom content blocks. It requires citations to map back to provided text or documents and describes citations arriving during streaming.

## Transfer to original work

Make passage-level citation handles stable as an answer grows and open the corresponding source region. Choose quote granularity based on the kind of source rather than making every citation point to an entire file.

## Limits and rights

Public API documentation only. The resulting citation UI and accessibility were not observed. Published docs for reference only. No sample text, code or interface assets are shipped.

## Follow-up

Can users inspect a source passage while keeping their reading location when an answer is still arriving?
