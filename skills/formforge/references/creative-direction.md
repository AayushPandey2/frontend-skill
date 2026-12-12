# Creative direction

Identify the audience, action and artifact. Choose a visual signature that clarifies one of them. Check the signature at narrow width, in the settled state and with representative data.

| Steering verb | Implementation |
| --- | --- |
| Shape | Map the UX flow, hierarchy and states before writing code. |
| Bolder | Raise lead type or give the focal artifact another track. Drop a competing accent. |
| Quieter | Lower surface chroma and remove secondary shadows. Keep focus contrast. |
| Distill | Remove duplicate labels and put optional context in a named disclosure. |
| Clarify | Give controls a verb and object. Place units and caveats beside measurements. |
| Typeset | Set role-specific measure, weight and line height. Test fallback wraps and numerals. |
| Delight | Add one interruptible response to a meaningful event and an instant reduced-motion cue. |
| Harden | Exercise empty, loading, error, long-text and narrow-viewport states. Keep recovery in scope. |
| Onboard | Make first-run emptiness actionable. Reveal optional instruction as the user progresses. |
| Extract | Move repeated inline values into `:root` tokens and reusable primitives. |
| Polish | Align baselines and exercise focus, hover and active states. |

## Compare the same material

For a public-facing story with room to explore, use real copy and one focal asset. Keep factual content, accessibility and brand pins constant. For a prescribed reproduction or routine repair, preserve the given structure and compare implementation fidelity instead.

|Decision|Use and reason|Avoid and failure|Build and verify|Alternative|
|---|---|---|---|---|
|Editorial hierarchy|For a visual argument, a large plate and adjacent annotation tie detail to interpretation.|Skip when readers need immediate lookup. Cropping the subject or stranding the caption breaks the argument.|Place the figure with its caption in one grid area. Test fallback type, long captions and reading order at 320px.|Lead with a short thesis, then a sequence of annotated details.|
|Material and identity|For a physical object, choose an identifying feature such as a seam or a transparent edge. A consistent light source explains its shape.|Avoid decorative reflections on controls or a data table. Uniform gloss erases material differences.|Draw an original silhouette or use cleared media. Set one light direction, reserve dimensions and verify edges in grayscale and at small size.|Use a flat orthographic diagram with dimension labels when comparison matters.|
|Operational density|When people compare records, aligned identifiers, values and units reduce scanning effort.|Avoid requiring hover for decisive facts. A full set of repeated cards breaks cross-row comparison.|Use headers, tabular numerals and a stable sort. Check missing, zero, long labels and tied values. Keep the selected record identifiable after edits.|For a single task, group fields by decision in reading order.|
|Spatial exploration|When location teaches relationships, a map plus keyed index preserves orientation.|Avoid requiring a drag or immersive camera to reach content. Motion can hide a missing endpoint.|Start from working anchors and a settled view. Add optional transitions. Reverse midway, disable motion and navigate by keyboard.|Use a linear chapter with the same captions and destinations.|

For example, a geological essay could lead with a full-width strata drawing and a narrow inset key, or a vertical depth scale whose stops reveal field notes. Choose the first for visual identification and the second for comparing layers. Reject either if the key disappears at narrow widths.

```css
.plate { margin: 0; display: grid; gap: 1rem; align-items: end; }
.plate img { display: block; width: 100%; height: auto; }
.plate figcaption { max-inline-size: 34ch; overflow-wrap: anywhere; }
@media (min-width: 48em) {
  .plate { grid-template-columns: minmax(0, 3fr) minmax(12rem, 1fr); }
}
```

[Carbon data tables](https://carbondesignsystem.com/components/data-table/usage/) · [WCAG reflow](https://www.w3.org/TR/WCAG22/#reflow)
