---
id: FF-TECH-0100
schema_version: 1
kind: technique
title: "Chromatic split retro accent"
summary: "A brief one-pixel RGB fringe adds CRT character to an interactive title without degrading the main glyph."
category: visual-effects
status: active
compatibility: "Native HTML and CSS or local SVG. Use the steady core glyph without fringe under reduced motion or forced colors."
entry_type: technique
taste_theme: "T08 — Retro-Futurist Pixel & Terminal"
select_when:
- "One short terminal-themed title has a real interactive trigger."
- "A visible solid state cue accompanies the fringe."
avoid_when:
- "Small text must stay undistorted."
- "Rapid repeated state changes could create a flashing effect."
parameters:
- 'Fixed: The underlying glyph stays crisp and its target fixed.'
- 'Variable: Use 1px red/cyan edge offsets and at most 100–140ms local response.'
- 'Fallback: Use the steady core glyph without fringe under reduced motion or forced colors.'
responsive: "At 390px, limit the accent to a short display label. At 1440px, allow it on one interactive headline above the terminal pane."
purposes: [EXPERIENCE, PERSUADE]
ambition: [EXPRESSIVE]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [COMPONENT, SECTION]
technical_complexity: simple
visual_complexity: moderate
interaction: "Activate the accent via hover or focus-visible and retain a solid link cue."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Use no automatic flashing and preserve core text contrast and a visible focus outline. Keep focus visible and preserve the settled state under reduced motion."
performance: "Translate small decorative duplicates without changing the font metrics."
---

# Chromatic split retro accent

## Taste Signature

A thin red/cyan separation recalls an imperfect screen alignment. The phosphor core stays sharp and
the effect is brief.

## Mechanism

Add two aria-hidden decorative outline layers offset by 1px around the live title and show them only
under a motion-enabled interaction. Keep the real glyph above both with a solid foreground.

## Failure Modes & Guardrails

- Color fringes make type unreadable → limit them to decorative edges or remove them.
- A rapid toggle makes repeated flashes → use a steady interaction state without cycling.
