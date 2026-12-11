---
id: FF-TECH-0083
schema_version: 1
kind: technique
title: "Keyboard-native CLI inspector"
summary: "A real searchable terminal transcript keeps filtering, shortcuts and copying accessible through native controls."
category: product
status: active
compatibility: "Native HTML and CSS with optional local JavaScript. Use an ordinary filter, wrap toggle and copy control without shortcuts."
entry_type: pattern
taste_theme: "T08 — Retro-Futurist Pixel & Terminal"
select_when:
- "Operators need to search and quote output rapidly."
- "A shortcut vocabulary supplements familiar controls."
avoid_when:
- "Global key bindings would interfere with typing and screen-reader shortcuts."
- "Output must be rendered as unsanitized HTML."
parameters:
- 'Fixed: The transcript is real selectable text and shortcuts are optional.'
- 'Variable: Use a phosphor accent, a fixed monospace output measure and short shortcut badges.'
- 'Fallback: Use an ordinary filter, wrap toggle and copy control without shortcuts.'
responsive: "At 390px, stack controls before bounded wrapped output. At 1440px, pin the filter rail and place selected details beside the readout."
purposes: [OPERATE, EXPLORE]
ambition: [RESTRAINED]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [SURFACE]
technical_complexity: moderate
visual_complexity: moderate
interaction: "Expose filtering, copy and line movement through buttons. Scope optional j/k shortcuts to a focused output control."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Keep an explicit wrapping mode, visible focus and a status message for copy feedback. Keep focus visible and preserve the settled state under reduced motion."
performance: "Filter and render in one pass and avoid reflow on every keypress with large output."
---

# Keyboard-native CLI inspector

## Taste Signature

Monospace output, square rules and a small glyph prompt recall a single terminal window. A phosphor
accent signals location rather than decorating the text.

## Mechanism

Use `input type="search"`, a labeled `pre`, native buttons and text nodes for the output. Enable
shortcuts only where they do not override browser or text input behavior.

## Failure Modes & Guardrails

- The screenshot-like transcript cannot be selected → render actual text and provide Copy.
- The horizontal scroll traps the page → keep it local and offer Wrap.
