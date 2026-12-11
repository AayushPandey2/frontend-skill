# Formforge

Formforge is a compact frontend-design skill for Codex and compatible agent systems. It helps plan, build, refine, and critique accessible interfaces with maximum taste and minimum waste.

## Install

Copy `skills/formforge/` into your agent skills directory:

```text
.agents/skills/formforge/
```

Keep `SKILL.md` at the installed directory root. Formforge needs no package manager, build step, CDN, or runtime dependency.

## Use

Describe the frontend task in normal language:

```text
Design a responsive command palette with keyboard navigation and reduced-motion support.
```

For a repair or review, include the relevant files and desired behavior:

```text
Audit this form for mobile layout, focus states, contrast, and error handling.
```

The skill routes the work by surface purpose and ambition, then uses the smallest suitable native HTML, CSS, SVG, and JavaScript solution.

## Find patterns

- `atlas/` — 110 concise techniques across 11 visual and product categories.
- `laboratory/` — zero-dependency runnable recipes; open any `demo.html` directly in a browser.
- `observatory/` — distilled external references and case studies.
- `references/` — critique, motion, color, routing, and creative-direction rules.
- `knowledge/` — lightweight `PRODUCT.md` and `DESIGN.md` templates.

Start with the relevant category `INDEX.md`, then read the linked entry before implementing it.

## Formforge rules

- Use semantic HTML and preserve keyboard access.
- Meet WCAG 2.2 AA contrast and provide visible focus states.
- Gate motion with `prefers-reduced-motion: reduce`.
- Design the mobile reflow deliberately; do not merely shrink desktop.
- Include useful loading, empty, error, and success states.
- Prefer native platform capabilities and avoid ornamental complexity.

## License

MIT. See [`skills/formforge/LICENSE`](skills/formforge/LICENSE).
