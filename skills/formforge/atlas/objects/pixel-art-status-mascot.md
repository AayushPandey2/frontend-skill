---
id: FF-TECH-0075
schema_version: 1
kind: technique
title: "Pixel-art status mascot"
summary: "A tiny integer-scaled sprite adds recognizable character to named status states."
category: objects
status: active
compatibility: "Native HTML and CSS or local SVG. Keep the text and a solid status bullet when graphics are unavailable."
entry_type: pattern
taste_theme: "T08 — Retro-Futurist Pixel & Terminal"
select_when:
- "The status set has a small number of stable meanings."
- "A playful visual asset can sit beside a real text label."
avoid_when:
- "Users must parse the sprite alone to know which error occurred."
- "Rendering requires arbitrary fractional scale and live filters."
parameters:
- 'Fixed: Every mascot pose has an unambiguous status label.'
- 'Variable: Use a 16×16 or 24×24 unit grid and an integer display multiple.'
- 'Fallback: Keep the text and a solid status bullet when graphics are unavailable.'
responsive: "At 390px, use the base icon size beside a wrapped state label. At 1440px, scale the icon by an integer only in a dedicated status slot."
purposes: [OPERATE, EXPERIENCE]
ambition: [EXPRESSIVE]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [COMPONENT]
technical_complexity: simple
visual_complexity: moderate
interaction: "Mascots stay inert unless a separate labeled action opens details."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Keep status words visible and give motion-sensitive users a still sprite. Keep focus visible and preserve the settled state under reduced motion."
performance: "Use a tiny inline SVG or local bitmap and swap states without layout shifts."
---

# Pixel-art status mascot

## Taste Signature

A 1-bit silhouette and a small green phosphor detail evoke a cartridge helper. Each pose changes its
outline more than its hue.

## Mechanism

Draw integer rectangles in an SVG `viewBox` with `shape-rendering="crispEdges"`. For bitmap variants
use `image-rendering: pixelated`. Set the slot size independently of the state artwork.

## Failure Modes & Guardrails

- Sprites blur at fractional zoom → retain the label and switch to the smaller crisp asset.
- Two statuses share a silhouette → change the pose and keep the explicit words.
