# Creative Direction & Contextual Anti-Generic Judgment

**Load when**: A new or substantially redesigned surface needs direction, the incumbent direction cannot meet the brief, or originality is under review. For established-system extensions, specified reproductions and local fixes, use the visual authority already in place.

## 1. Product Understanding & Brief

When establishing substantial direction, derive a concise brief:
- **Facts**: product category, audience, primary user goal, primary/secondary actions, brand tone, density, device/a11y/industry constraints, existing design language.
- **Integrity**: Separate explicit requirements from reversible assumptions; ask only when ambiguity blocks a responsible decision. Never fabricate research, testimonials, or metrics.

## 2. Creative Direction, Exploration & Visual Signature

Define visual character, emotional tone, type/color/composition/surface/image direction, density, and motion intensity.
- **Exploration (substantial and open direction)**: Compare a few structurally distinct directions against the same content, primary task and constraints. Skip exploration when the design authority settles the direction. Use approved assets and pattern libraries where they serve the brief.
- **Visual signature**: Anchor in one memorable idea (editorial grid, tactile contrast, interactive hero artifact, or typographic hierarchy) without unmotivated asymmetry or fragile navigation.

## 3. Synthesize and choose a direction

1. Fix the facts, primary task and required content. Write what success looks like for the visitor. Preserve those inputs across alternatives so a missing action or caveat cannot make a concept look cleaner.
2. Vary what leads, how information groups and how the visitor reaches the next meaningful step. For the same editorial brief, an orientation-led grid can open with a map, an object-led catalog with named specimens, a field journal with observations in time order, and an evidence-led story with a claim and its comparison. Keep stable names, destinations and data definitions across treatments.
3. If precedent would resolve a specific gap, extract the reason a mechanism works, its constraints and a failure condition. Then design the geometry, hierarchy, wording and imagery around this brief. For layout precedents, compare the [flexible grid](../observatory/case-studies/editorial/invariant-grid-variable-composition.md) and [object-first catalog](../observatory/case-studies/editorial/object-first-catalog.md) when those reading paths are relevant.
4. Choose the option that makes the primary task clearest. State its first reading path, the alternative it displaces and the tradeoff. Sketch both wide and narrow reading order. In operational work, give every count an explicit population and surface a separate summary only when it changes what the user can do. For objects, materials and motion, start with a still that communicates the role and add variation only where it improves recognition or understanding.
5. Check the rendered first reading path, responsive stack, and routes to required content. Test the concept with its imagery removed if the media carries meaning. Keep claim, measure and caveat together, and preserve the equivalent text and controls under reduced motion. Record evidence under the applicable [verification gates](verification-and-refinement.md).

## 4. Adaptive Aesthetics & Contextual Anti-Generic Audit

Describe a visual language through the relationships that carry across surfaces. Identify what remains recognizable when the content changes, where variation helps, and where the design returns to a familiar reading order. For an editorial series or event program, use the [Atlas visual languages](../atlas/visual-languages/INDEX.md) to compare rules for alignment, identity and legibility.

Treat aesthetic languages as flexible toolkits, never templates:
- **Minimalist / Swiss / Editorial**: Typographic clarity, structural alignment; avoid sterile emptiness in operational tools.
- **Luxury / Material**: Restraint, tactile contrast, pacing; never equate black-and-gold clichés with luxury.
- **Contemporary SaaS / High-Density Tools / Enterprise**: Scannable hierarchy, predictable patterns, keyboard efficiency; skip marketing fluff.
- **Brutalist / Experimental / Organic / Retro / Futuristic**: Use only when brand fits; WCAG contrast and keyboard clarity remain mandatory.

**Contextual anti-generic check** (apply the design-dial thresholds to new direction):
1. Could this layout belong to any unrelated product?
2. Is composition shaped by real content rather than cloned card grids?
3. Does every badge, icon, blur, gradient, or border serve hierarchy or meaning?
4. Could decorative chrome be removed without losing clarity?

For rendered inspection and multi-scale critique, load [visual-critique.md](visual-critique.md).

## 5. Named Steering Moves

### bolder

- Increase the lead type one scale step or give its artifact one more grid track. Remove the strongest competing accent.
- Check the lead and primary action at narrow width.

### quieter

- Remove secondary shadows, surface sheen and decorative motion. Lower background chroma while keeping text and focus contrast.
- Keep a visible cue for the next action.

### distill

- List the inputs required for the primary task. Remove repeated labels and move optional detail into a named disclosure.
- Exercise the default, empty and recovery paths with the shorter surface.

### clarify

- Use an action verb and object in each label. Put each measure alongside its unit, scope and caveat.
- Read headings and focus targets in order to check the path.

### typeset

- Set size, line height and measure for display, body and data roles. Use tabular figures for comparisons.
- Check headline wraps, the longest labels and fallback fonts at narrow width.

### delight

- Add one interruptible response to a meaningful event. Under reduced motion, use an instant text or shape cue.
- Test repeat activation, keyboard parity and dismissal where applicable.

### polish

- Inspect rendered optical alignment, spacing and baselines. Exercise hover, focus, active, empty and error states where applicable.
- Recheck the width and state that exposed the issue.

## 6. Design Dials

Score each dial from 1–10 for open direction. Use the starting values and adjust for the brief. The Ambition bands are PRESERVE (1–2, match incumbent), RESTRAINED (3–4), EXPRESSIVE (5–7) and EXPERIMENTAL (8–10) for DESIGN_VARIANCE. In PRESERVE work, inherit the incumbent motion and density. For RESTRAINED direction, cap motion intensity at 3. EXPRESSIVE can use 4–6 when the task calls for it, and reserve 7–10 for EXPERIMENTAL spatial work. Let purpose set density in every band.

| Surface purpose | DESIGN_VARIANCE | MOTION_INTENSITY | VISUAL_DENSITY |
| --- | --- | --- | --- |
| OPERATE | 3 | 2 | 8 |
| INFORM | 4 | 2 | 6 |
| LEARN | 5 | 3 | 5 |
| PERSUADE | 6 | 4 | 3 |
| EXPLORE | 6 | 5 | 6 |
| EXPERIENCE | 8 | 7 | 4 |

- **DESIGN_VARIANCE** goes from incumbent geometry (1) to freeform composition (10). Above 4, forbid centered hero layouts. Align copy to a shared edge or use an asymmetric split.
- **MOTION_INTENSITY** goes from instant states (1) to user-driven spatial choreography (10). Under `prefers-reduced-motion: reduce`, use instant state changes and complete settled views.
- **VISUAL_DENSITY** goes from a single reading column (1) to a dense task or comparison surface (10). Above 7, replace generic card boxes with spacing and 1px dividers. Keep labels, focus outlines and target sizes.
