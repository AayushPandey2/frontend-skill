---
id: FF-STUDY-0033
schema_version: 1
kind: study
title: GT America Intl and width allocation across scripts
summary: Choose type width by role and script, with independent fallbacks and coordinated display, text
  and mono treatments.
category: expressive
status: active
compatibility: Foundry specimen material, public control inventory and bounded render recovery. Live script
  metrics and type licensing beyond research remain open.
observations:
- Grilli Type presents multiple widths and a Mono branch, and the Intl specimen lists several scripts.
inferences:
- Freeze role hierarchy and test localized string extents per supported face before choosing widths.
purposes:
- INFORM
- EXPERIENCE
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
accessibility: Validate real localized strings, script-specific shaping and zoom before locking line breaks.
performance: No font loading or alternative family performance compared.
relations:
  INSPIRED_BY:
  - FF-SRC-0042
  - FF-SRC-0043
evidence:
- kind: source_inspected
  method: Scoped inspection as recorded for those claims
  scope: Claim register C01, C03
  result: PASS
  limitations: See the individual claim limitations.
- kind: browser_rendered
  method: Inspection of rendered page or publisher specimen
  scope: The bounded render exposed a saturated orange-and-blue packaging montage and the specimen title
    after initial loading.
  result: PASS
  limitations: Full glyph and multi-script comparison unverified.
---

# GT America Intl and width allocation across scripts

**Scope:** Documented mechanism study. Foundry specimen material, public control inventory and bounded render recovery. Live script metrics and type licensing beyond research remain open.

## Decision

Use a coordinated type family when different surfaces must share character without sharing a single width or rhythm. Assign separate brief constraints to compact display titles, running text and aligned data. Expand language treatment from the target script and actual content.

## Type hierarchy and script adaptation

Grilli Type presents wide-ranging widths and a Mono branch. The Intl specimen lists script options including Latin, Cyrillic, Greek, Vietnamese, Arabic, Devanagari, Hebrew, Korean and Thai. That list is evidence of the tester's script vocabulary; it supplies no claim that every style is available identically in every script. Phase 06 recovered a rendered title and opening specimen montage after the Phase 05 loading shell. The foundry foregrounds assertive short display forms on packaging in the montage, which is distinct from the readable role of the surrounding tester labels. A view of a Latin title supplies no comparative measurement of Arabic or Devanagari. IBM Plex makes another coordinated design-language case, including a dedicated Mono. It provides a different way to structure role families without establishing stylistic or metric equivalence with GT America.

Keep a stable hierarchy, meaning and alignment role. Vary supported width, line-break allowance, script fallback and paragraph measure. For a bilingual engineering journal, use a deliberate title treatment per language and retain units in an aligned technical area. For a transit operations portal, give code and stable identifiers their own type face while messages have room for translated wrapping. Separate logo-like display type from long-form body. Test long words, right-to-left labels, script shaping and fallback at narrow sizes. An original interface can succeed with suitable width and text texture from different licensed faces. Commercial trial or specimen access grants no package redistribution permission. Candidate R05-T39, R05-T40 and R05-A10.


**Sources and credits:** [FF-SRC-0042](../../sources/editorial-type/gtamerica.md) — Grilli Type and the development team credited on the specimen · [FF-SRC-0043](../../sources/editorial-type/ibmplex.md) — IBM and the IBM Plex team. Research reference only.

## Claim register

| ID | Classification | Claim | Evidence | Limitation |
| --- | --- | --- | --- | --- |
| C01 | PUBLISHER_DOCUMENTED | Grilli Type presents multiple widths and a Mono branch, and the Intl specimen lists several scripts. | GT America foundry documentation and public tester. | No uniform cross-script styles or metrics established. |
| C02 | OBSERVED_VISUAL | The bounded render exposed a saturated orange-and-blue packaging montage and the specimen title after initial loading. | Desktop browser paint frame and public control inventory, session gt. | Full glyph and multi-script comparison unverified. |
| C03 | PUBLISHER_DOCUMENTED | IBM Plex presents a coordinated family including Mono. | IBM Plex family material. | No shared metrics with GT America claimed. |
| C04 | PROPOSED_ADAPTATION | Freeze role hierarchy and test localized string extents per supported face before choosing widths. | Original journal and transit examples. | Verify specific commercial rights, fallbacks and line breaking before use. |
