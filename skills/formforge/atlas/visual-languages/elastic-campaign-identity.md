---
id: FF-TECH-0008
schema_version: 1
kind: technique
title: Campaign identity with stable event information
summary: Vary how titles are set across a program while keeping the venue, schedule and access route predictable.
category: visual-languages
status: active
compatibility: Use approved identity tokens and live text. Suits cultural, exhibition and seasonal programs.
entry_type: visual-language
select_when:
- Distinct events need their own display treatment within a recognizable series.
- Visitors must still find the date, venue and access information quickly.
avoid_when:
- The surface is primarily a dense schedule, transaction or operational tool that benefits from uniform navigation.
- Full titles cannot fit in real text with reliable wrap, adequate contrast and a usable fallback font.
parameters:
- 'Fixed: venue and program attribution, order of title and schedule, and position of the access control.'
- 'Variable: title scale, line measure, spacing and weight within its reserved slot.'
- 'Fallback: return to a regular wrapping title and keep the complete metadata and action.'
responsive: Let longer titles occupy more lines and grow the card. Preserve action wording and DOM order at narrow widths.
purposes: [PERSUADE, EXPERIENCE, INFORM]
ambition: [EXPRESSIVE, RESTRAINED]
intents: [CREATE, REDESIGN, EXPLORE, ADAPT]
scope: [SURFACE, MULTI_SURFACE]
technical_complexity: simple
visual_complexity: moderate
interaction: Reuse the same named event details path across treatments and preserve a clear focus state.
accessibility: Keep dates and venue readable and full titles selectable. Use text and structure to distinguish events.
performance: Local system fonts and native wrapping make a sufficient first specimen. Measure any added font payload.
relations:
  INSPIRED_BY: [FF-STUDY-0021]
evidence:
- kind: browser_rendered
  method: Headless Chromium and review of an original three-event program
  scope: Short, stacked and long titles with machine-readable dates and a shared access pattern at 320 to 1440 CSS px
  result: PASS
  limitations: Fictional venue, system type and one engine. Outdoor scale and visitor recognition were not measured.
- kind: interaction_tested
  method: Keyboard Tab and Enter on native event disclosures in Headless Chromium
  scope: Event details open and close with focus retained on the control
  result: PASS
  limitations: Screen-reader output and production booking workflows were not tested.
---

# Campaign identity with stable event information

Give a series a recognizable signature using the same venue byline, schedule role and access control. Change how each event's title is composed within that frame. The Public Theater case study documents a contemporary identity that has kept an expressive typographic vocabulary through changes in structure. [Campaign typography case study](../../observatory/case-studies/objects/variable-campaign-typography.md)

1. Put venue, event title, schedule and next action in a stable reading order. Preserve exact event names and dates across a campaign surface and its plain listing.
2. Choose a few permitted title treatments. A short name can occupy a broad display line, a phrase can stack on a narrow measure, and a long title can use a quieter scale and flow over several lines. Each treatment should be recognizable when set in fallback type.
3. Keep metadata and controls on a separate composition seam. Let the title take space by growing its region. Choose compact navigation or a plain listing for schedules that readers need to scan repeatedly.
4. Check a long localized title and a small screen before committing to display rules. Verify that the venue, time and action stay easy to locate when the title changes, when color is removed, and when users magnify text. Reuse phrasing and keyboard behavior across events.
