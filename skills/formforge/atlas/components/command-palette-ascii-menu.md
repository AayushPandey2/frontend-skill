---
id: FF-TECH-0046
schema_version: 1
kind: technique
title: "Command palette ASCII menu"
summary: "A slash-command dialog frames search and active results with crisp terminal punctuation."
category: components
status: active
compatibility: "Native HTML and CSS with optional local JavaScript. Expose the same commands in ordinary navigation when scripting is unavailable."
entry_type: component
taste_theme: "T08 — Retro-Futurist Pixel & Terminal"
select_when:
- "Frequent keyboard users need fast command lookup."
- "Commands have short, disambiguated names."
avoid_when:
- "A shortcut would capture text input globally."
- "Result order depends on briefly animated decorations."
parameters:
- 'Fixed: Each action keeps a unique label and stable ID.'
- 'Variable: Use one phosphor hue, ASCII brackets and tabular shortcut badges.'
- 'Fallback: Expose the same commands in ordinary navigation when scripting is unavailable.'
responsive: "At 390px, use a full-width dialog and wrap help below command labels. At 1440px, use a bounded centered dialog with shortcut badges in an aligned end column."
purposes: [OPERATE, EXPLORE]
ambition: [RESTRAINED, EXPRESSIVE]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [COMPONENT]
technical_complexity: moderate
visual_complexity: moderate
interaction: "Use a visible opener, combobox navigation, Enter to run and Escape to close."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Keep input focus for arrow navigation and expose the active option in the accessibility tree. Keep focus visible and preserve the settled state under reduced motion."
performance: "Filter the small local list once per input and reserve a stable result region."
---

# Command palette ASCII menu

## Taste Signature

Square brackets and aligned monospace shortcut chips evoke a terminal launcher. The phosphor stays
crisp against an untextured dark pane.

## Mechanism

Use `<dialog>` with an input, controlled listbox, stable option IDs and `aria-activedescendant`.
Honor arrow keys only while the palette owns focus and preserve ordinary input editing shortcuts.

## Failure Modes & Guardrails

- The slash shortcut fires while typing → skip editable targets.
- An empty filter traps focus → show a named empty state and allow Escape or Clear.
