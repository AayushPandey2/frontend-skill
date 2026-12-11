# Rendered Inspection, Screenshot Economy & Visual Critique

**Load when**: Inspecting rendered UI, capturing screenshots, auditing visual/design-system quality, or critiquing craftsmanship.

## 1. Rendered Inspection & Screenshot Economy

- Reuse existing startup commands/running servers; verify target routes reach a representative state.
- **Screenshot economy**: Capture only viewports/states answering concrete questions (desktop, mobile, overlays, errors)—never capture unchanged states, redundant viewports, or nonvisual edits. Hold viewport, route, data, theme, and animation/loading state constant for before/after comparisons.
- **Limits**: Screenshots reveal visual defects only; pair them with behavioral/technical checks for keyboard a11y, security, and functionality.

## 2. Multi-Scale Critique & Domain Audits

- **Scales** (use only relevant scales): **Macro** (composition, nav, IA, rhythm, identity) -> **Meso** (section hierarchy, grids, grouping, spacing) -> **Micro** (type roles, states, icons, focus rings, alignment, targets).
- **8-field finding format**: `issue | location | evidence | why it matters | principle | root cause | proposed fix | necessity`. Ban vague feedback ("make it more premium"); separate objective defects from `PREFERENCE` alternatives.
- **Domain checks**: Verify rendered font loading/measure/clipping, computed contrast, semantic token drift (fix shared tokens over local overrides), honest copy/assets, and contextual anti-generic fit using the checklist below.

## 3. Deterministic Anti-Slop & Craft Checklist

Apply under G07. At L1, read the brief, markup, tokens and state definitions. At L2, run available checks against heading levels, token pairs and state fixtures. Record the triggering file or state and the explicit request for any intentional visual default.

| Flag when | Correction |
| --- | --- |
| Inter is the default for every surface | Use the type roles specified by the brief or design system. |
| A purple-to-blue gradient appears without a brief or token role | Use the product accent or assign the gradient a concrete material role. |
| One card shell encloses another | Group inner items with spacing or dividers. |
| Every heading starts with an icon tile | Keep icons that carry navigation, recognition or status. |
| Gray text is placed on a colored fill without a verified token pair | Check the rendered foreground against the darkest and lightest applicable fill. |
| A heading descends by more than one level | Set levels by hierarchy and style size independently. |
| Async or data UI lacks an empty or error state | Exercise both states. Name the failure and provide a recovery action. |
| An icon or label visibly misses its optical axis at actual size | Compare its baseline or visual center and adjust by ±1px where needed. |
| Comparable or changing numbers shift the column | Apply `font-variant-numeric: tabular-nums` and check the chosen font. |
| Display copy uses straight quotation marks | Use curly quotes in prose and preserve literal characters in code and inputs. |
| Display copy uses three periods for an ellipsis | Use the ellipsis character (`…`). |
| A sticky header covers an anchor target | Set `scroll-margin-top` to clear the header and verify target focus. |

[Vercel Web Interface Guidelines](../observatory/sources/operations/vercel-web-interface-guidelines.md)
