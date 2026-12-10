---
id: FF-STUDY-0029
schema_version: 1
kind: study
title: Cellular distance and coherent noise as different surface structures
summary: Choose nearest-feature fields for readable regions and coherent noise for continuous variation;
  test a seeded still before a runtime field.
category: expressive
status: active
compatibility: The Book of Shaders and p5.js primary tutorials. Original constructions are proposed and
  shader output was not benchmarked.
observations:
- The tutorial explains nearest-feature distance fields, whereas the p5.js reference describes coherence
  of nearby noise inputs.
inferences:
- A first-to-second distance difference can define an equal-distance edge cue for the original unweighted
  field.
purposes:
- LEARN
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
accessibility: Protect readable text with a stable backing surface and provide the useful static equivalent.
performance: CPU export, Canvas and fragment shader costs are implementation hypotheses.
relations:
  INSPIRED_BY:
  - FF-SRC-0036
  - FF-SRC-0037
evidence:
- kind: source_inspected
  method: Primary publisher documentation or content
  scope: The tutorial explains nearest-feature distance fields, whereas the p5.js reference describes
    coherence of nearby noise inputs.
  result: PASS
  limitations: Published mechanisms, not a copied implementation or comparison benchmark.
---

# Cellular distance and coherent noise as different surface structures

**Scope:** Documented mechanism study. The Book of Shaders and p5.js primary tutorials. Original constructions are proposed and shader output was not benchmarked.

## Decision

Choose the function by what a viewer should see. A nearest-feature field creates domains and boundaries when distinctions matter. A coherent field changes gradually and is useful when the same material should vary across space. A single noisy field seldom communicates both boundaries and within-region variation clearly.

## Mechanism and art direction

The Book of Shaders demonstrates cellular noise using distance to feature points; p5.js documents that nearby inputs to noise return similar values. For an original abstraction, each pixel or SVG polygon can take its nearest seed ID for region identity or its nearest-seed distance for an interior gradient. The difference between the distances to the two nearest points is a plausible edge cue: it approaches zero at an equal-distance boundary under an unweighted Euclidean metric. For continuous variation use a seeded coordinate field, with sample scale deciding whether transitions feel broad or granular. If the surface requires both, keep region geometry and material modulation independently adjustable. A seed makes variants reproducible within an implementation; the same integer need not match across algorithms or runtimes.

Keep a stable field boundary or a controlled text plane. Vary seed, cell density, point jitter, gradient stops, noise scale and amplitude. Use fewer cells and simpler edges for a narrow backdrop. A map of fictional seed dispersal could show bounded territories with detached labels, where boundaries carry information. A surface swatch for a ceramic catalogue can use coherent tonal variation inside a stable silhouette. Start with vector polygons for countable regions or a precomputed bitmap for diffuse color. Canvas is plausible for a user-driven regeneration, and a fragment shader for a dynamic full-frame field where measured GPU cost and fallback warrant it. Avoid constant redraw for a background with no time value. If informative, accompany the field with labels or a diagram independent of color. Candidates R05-T33 and R05-T34; see R05-A07.


**Sources and credits:** [FF-SRC-0036](../../sources/computational-data/shaderbook.md) — Patricio Gonzalez Vivo and Jen Lowe · [FF-SRC-0037](../../sources/computational-data/p5.md) — p5.js project. Research reference only.

## Claim register

| ID | Classification | Claim | Evidence | Limitation |
| --- | --- | --- | --- | --- |
| C01 | PUBLISHER_DOCUMENTED | The tutorial explains nearest-feature distance fields, whereas the p5.js reference describes coherence of nearby noise inputs. | The Book of Shaders chapter 12 and p5.js noise reference. | Published mechanisms, not a copied implementation or comparison benchmark. |
| C02 | INFERRED | A first-to-second distance difference can define an equal-distance edge cue for the original unweighted field. | Mathematical consequence of the proposed distance representation. | Edge thickness and visual result depend on units and density. |
| C03 | PROPOSED_ADAPTATION | Use separate parameters for domain membership and within-domain surface variation. | Original dispersal diagram and ceramic study. | Verify determinism, static equivalence, label contrast and actual rendering work. |
