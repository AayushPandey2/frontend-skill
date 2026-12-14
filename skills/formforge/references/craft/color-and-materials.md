# Color and Materials

Build cohesive primitive, semantic, and component token layers compatible with the W3C DTCG format.

- Pair foreground and background tokens explicitly and verify WCAG contrast ratios across light, dark, and interactive states.
- Use neutral or subtle surface steps for structure and reserve accent color for primary actions and focal highlights.
- Keep backgrounds, grain, and glass materials subordinate to content legibility across desktop and mobile viewports.
- Scope CSS tokens cleanly using cascade layers or explicit prefixes so existing projects experience zero style leaks.
- Enforce minimum rounded corner geometry from `assets/policy/thresholds.json` on applicable surfaced controls and containers.
