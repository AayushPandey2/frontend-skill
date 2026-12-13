# Anti-Slop Rejection Gate (`DENY_RULES.md`)

Every build must pass all rules below before visual scoring.

## Visual & Surface Clichés
- **NO default AI dark-mode glow:** Ban `#09090b` / `#0f172a` backgrounds paired with neon purple, indigo, or cyan radial gradients.
- **NO unmotivated glassmorphism:** Ban `backdrop-filter: blur(...)` cards placed across every section without optical necessity.
- **NO decorative floating orbs** or generic blurred mesh blobs behind hero text.
- **NO rainbow glowing borders** on generic bento grids unless explicitly justified by the brief.

## Typography Clichés
- **NO font laziness:** Ban defaulting to `Inter`, `Roboto`, `Arial`, or `Space Grotesk` across consecutive builds.
- **NO weak hierarchy:** Ban display headlines with weak scale contrast against body copy (`h1 / body < 2.0` on desktop) or loose positive tracking on large display type.
- **NO centered hero stack default:** Ban `[small pill badge -> centered 2-line gradient headline -> centered 3-line subtitle -> 2 pill buttons]` as the default opening layout.

## Layout & Component Clichés
- **NO cookie-cutter SaaS skeleton:** Ban repeating `[Navbar -> Centered Hero -> Grayscale Logos -> 3-Col Icon Cards -> 3-Tier Pricing -> Accordion FAQ -> 4-Col Footer]`.
- **NO icon-in-a-tinted-box cards:** Ban placing a stock icon inside a small colored rounded square above a bold title and 2 lines of muted gray text.
- **NO lifeless buttons:** Ban plain solid-color hover-darken buttons with zero tactile depth, micro-interaction, or state craft.
- **NO un-scoped mobile full-width button rules:** Never apply global `button { width: 100%; }` inside narrow media queries—scope full-width stacking strictly to hero action groups so modal/toolbar buttons never crush sibling inputs.
- **NO unbacked chart reference labels:** Never float bare SVG threshold or bar-value text over dashed lines or bars without an opaque backing pill or dedicated gutter.
- **NO tiny scaled SVG axis captions or unfocusable overflow tables:** Move primary diagram axis/legend labels into HTML text (`>= 11px`) or backed SVG badges, and give any `overflow-x: auto` data table container `tabindex="0"`, `role="region"`, and an accessible label.
- **NO CSS `display` rules overriding `[hidden]`:** Always include `[hidden] { display: none !important; }` when styling `display: flex` / `grid` banners, drawers, or undo bars so closed states never leak on initial load.

## Motion & Copy Clichés
- **NO uniform fade-up slop:** Ban applying identical `opacity: 0, y: 20` scroll reveals to every section.
- **NO layout-thrashing animations:** Animate GPU-composited properties (`transform`, `opacity`, `clip-path`) instead of `width`, `height`, `top`, or `left`.
- **NO text-clipping pre-scroll reveals:** Never apply low `opacity` (`< 0.9`) or `clip-path: inset(...)` directly to un-scrolled readable prose containers; restrict curtain wipes to decorative accents or keep text 100% legible at rest.
- **NO AI buzzword copy:** Ban `"Unleash"`, `"Elevate"`, `"Supercharge"`, `"Next-Gen"`, `"Revolutionize"`, `"Seamless"`, `"Cutting-edge"`, `"Built for the future"`, and fake personas like `"Sarah Jenkins"` or `"TechCorp"`.
