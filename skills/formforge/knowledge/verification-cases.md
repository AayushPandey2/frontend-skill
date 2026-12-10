# Frontend defects and confirming checks

Use the applicable [quality gates](../references/verification-and-refinement.md). Reproduce a
concrete defect at the affected width, state or route first. After correction, rerun the reproduction
and one shared or neighboring path likely to regress.

| Symptom | Confirm and remediate | Evidence after correction |
| --- | --- | --- |
| Layout fits with short demo text and clips real content | Exercise long translated text, fallback font and narrow reflow. Remove the fixed sizing or allow wrapping at the right boundary. | Rendered width and readable content at the affected and adjacent breakpoints. |
| Motion hides the only useful information | Disable animation, reduce viewport height, scroll both ways and follow the keyboard path. Keep essential text and a complete default figure in flow. | Visible initial and final reading states, reduced-motion rendering and functional navigation. |
| Count badges disagree with the displayed state | Trace which predicates own the total, facet and visible subset. Label the scope and derive counts from the same input records. | Known intersections and empty results, with count labels tied to the current scope. |
| A batch action includes selected records outside the current view | Filter a selected row out. Name the scope before applying the action and provide a recovery route where appropriate. | Resulting record states, undo or clear and verified focus location. |
| A decorative fallback erases an object or chart value | Remove the media or custom colors. Keep names, units, values and the scope qualifier in text. | Usable text routes, equivalent comparisons and sensible forced-colors treatment. |
| A dialog or disclosure loses its return location | Verify keyboard entry, exit and the case where the trigger was removed. Use the pattern that matches the required focus ownership. | Observed focus, state and next reachable control. |
| An optional renderer fails or never settles | Exercise absence and context loss under the same seed and controls. Bound work and restore a still with a clear status. | Complete fallback content and usable controls after the failure. |

Report the observed failure and its impact. Identify applicable gaps in tooling or sampling in
the handoff. A static check supports a source claim. Browser behavior and performance need
their own evidence.
