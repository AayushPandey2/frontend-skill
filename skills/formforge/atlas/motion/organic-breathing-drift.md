---
id: FF-TECH-0066
schema_version: 1
kind: technique
title: "Organic breathing drift"
summary: "A near-static botanical silhouette gently changes position over one finite breathing cycle."
category: motion
status: active
compatibility: "Use a static HTML or SVG layer with optional CSS transform keyframes. Keep a fully still silhouette under reduced motion and pause on user request if longer motion repeats."
entry_type: technique
taste_theme: "T07 — Botanical / Organic Soft Surface"
select_when:
- "A decorative organic form has room to drift without attracting attention."
- "A single quiet cue reinforces the scene."
avoid_when:
- "Continuous motion would intrude on reading or focus."
- "A fixed reference diagram needs exact coordinates."
parameters:
- 'Fixed: The content and controls never move.'
- 'Variable: Use a 4–6s cycle and 2–4px translation with smooth reversible easing.'
- 'Fallback: Keep a fully still silhouette under reduced motion and pause on user request if longer motion repeats.'
responsive: "At 390px, use a still crop around the body of the form. At 1440px, allow one gentle cycle in a side margin away from prose."
purposes: [EXPERIENCE, PERSUADE]
ambition: [EXPRESSIVE]
intents: [CREATE, REDESIGN, REFINE, ADAPT]
scope: [COMPONENT, SECTION]
technical_complexity: simple
visual_complexity: moderate
interaction: "Keep motion independent of input and provide Pause for repeating animation."
accessibility: "Meet WCAG 2.2 AA for applicable text, controls and graphics. Use the settled static composition when motion is reduced and preserve the full visual outline. Keep focus visible and preserve the settled state under reduced motion."
performance: "Transform one decorative layer and stop at the settled frame."
---

# Organic breathing drift

## Taste Signature

A soft leaf shadow shifts almost imperceptibly across linen. Slow movement reads as ambient light
rather than a signaling animation.

## Mechanism

Apply a small translate keyframe cycle under no-preference. Use rest poses at 0% and 100% with peak drift at 50% and easing on each half. Let it end once by default and keep it
on a clipped pseudo-element. Expose a persistent stop control for any automatic motion that
continues beyond five seconds.

## Failure Modes & Guardrails

- Drift distracts from reading → reduce displacement and end after one cycle.
- The shadow crosses type → move the layer entirely into the quiet margin.
