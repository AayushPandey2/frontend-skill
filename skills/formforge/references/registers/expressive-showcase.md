# Surface Register: Expressive Showcase

Art-directed portfolios, creative studios, exhibitions, lookbooks, festivals, and interactive brand stories.

## Core Priorities

- **Cohesive Visual Thesis:** Ground the layout, type pairing, motif, and motion personality in the subject's real discipline or physical materiality rather than generic dark-neon or glassmorphism clichés.
- **Hero-Dominant Pacing:** Let photography, video, typography, or interactive scenes command visual attention with deliberate whitespace and asymmetric or editorial grids.
- **Graceful Degradation:** Every expressive scene, scroll transition, or WebGL/Canvas piece must retain complete content readability and navigation under `prefers-reduced-motion: reduce` and on lower-power mobile devices.

## Visual & Structural Guidance

- Spend visual complexity on one signature focal mechanism per view; keep secondary navigation, project metadata, and contact actions crisp and unmistakable.
- Preserve strict aspect ratios (`aspect-ratio`, explicit `width`/`height`) on gallery media so layout shifts (`CLS`) stay near zero.
- Enforce `mount`, `update`, `pause`, `resume`, and `destroy` lifecycle hygiene on Canvas/WebGL scenes; pause offscreen animations and clean up listeners.
- Never sacrifice text contrast over imagery—use controlled scrims, solid caption bands, or isolated typographic zones.

## Verification Checklist

- Full site remains navigable by keyboard alone without requiring hover-only reveals or scroll-jacking traps.
- Reduced-motion mode delivers a calm, complete visual presentation with zero broken or invisible sections.
- Media assets decode cleanly with meaningful `alt` text and transparent provenance (never presenting stock/generated images as real client work without labeling).
