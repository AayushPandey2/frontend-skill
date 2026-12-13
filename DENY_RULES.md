# Anti-Slop Rejection Gate (`DENY_RULES.md`)

Every build must pass all rules below before visual scoring.

## Background & Surface Clichés
- **NO plain flat backgrounds:** Ban solid `#000`, `#fff`, `#09090b`, or `#0f172a` canvases with zero texture, grid, light, or shader craft. Require at least 2 layered surface techniques (`feTurbulence` grain, radial-masked geometry, interactive Canvas/shader backdrop, or directional light wash).
- **NO AI dark-mode glow cliché:** Ban neon purple/indigo/cyan radial blobs floating behind centered hero text.
- **NO unmotivated glassmorphism:** Ban heavy `backdrop-filter: blur(...)` smeared on every card without optical necessity.
- **NO occluded backdrop layers (`z-index: -1` behind `body` background):** Place fixed grid/shader/canvas backdrop layers at `z-index: 0` with `<main>`/`<footer>` at `z-index: 2` so opaque `body` canvas fills never bury surface craft.

## Geometry & Color Clichés
- **NO radius extremes or broken concentric nesting:** Ban blanket `0px` corners on non-brutalist sites and blanket `24px+` pill cards on dense UI. Primary `[data-card]` containers stay in `8px–14px` and controls in `6px–10px` with `InnerRadius = max(2px, OuterRadius - Padding)`.
- **NO raw pure extremes:** Replace `#000000` and `#FFFFFF` canvas surfaces with tinted neutrals.

## Typography & Layout Clichés
- **NO lazy font defaults:** Ban repeating `Inter`, `Roboto`, `Arial`, or `Space Grotesk` across consecutive iterations.
- **NO weak display contrast:** Ban `h1 / body < 2.0` on desktop or loose positive tracking (`>= 0`) on large hero display headlines.
- **NO cookie-cutter SaaS skeleton:** Ban repeating `[Navbar -> Centered Badge+Gradient Headline+2 Pills -> Grayscale Logos -> 3 Icon-in-Box Cards -> 3-Tier Pricing -> FAQ -> 4-Col Footer]`.

## Control, Motion & Copy Clichés
- **NO lifeless buttons:** Ban default solid-color hover-darken buttons with zero tactile depth, specular edge, liquid sweep, magnetic pull, or border-beam craft.
- **NO uniform fade-up slop:** Ban identical `opacity: 0, y: 20` scroll reveals across every section; animate GPU-composited properties only (`transform`, `opacity`, `clip-path`) — never animate `letter-spacing` on scroll.
- **NO unclipped SVG sub-dials or unguarded hover transforms:** Clip moving SVG elements inside aperture `<clipPath>` bounds, gate hover `transform` swaps inside `@media (prefers-reduced-motion: no-preference)`, and keep spotlight input gradients inactive (`opacity 0` / clean fill) at rest.
- **NO `[hidden]` override or orphaned units:** Pair toggleable panels with `[hidden] { display: none !important; }` and bind paired numbers/units with `\u00A0` / `white-space: nowrap`.
- **NO AI buzzword copy:** Ban `"Unleash"`, `"Elevate"`, `"Supercharge"`, `"Next-Gen"`, `"Revolutionize"`, `"Seamless"`, `"Cutting-edge"`, `"Built for the future"`, and fake personas like `"Sarah Jenkins"` or `"TechCorp"`.
