# Formforge

Formforge is a frontend-design skill for Codex and other agents that support the Agent Skills format. It helps with frontend design, implementation, redesign, UI repair, responsive behavior, components, interaction, motion, accessibility, performance, critique, and frontend education.

## Install

Copy the `skills/formforge` directory into the agent's skills directory:

```text
.agents/skills/formforge/
```

The installed directory must contain `SKILL.md` at its root. No runtime package manager, build step, or external dependency is required.

## What it includes

- `SKILL.md` — operating instructions and activation rules.
- `references/` — focused guidance for layout, HTML/CSS, accessibility, typography, motion, performance, components, and audits.
- `atlas/` — reusable design techniques and implementation patterns.
- `laboratory/` — small frontend recipes and runnable examples.
- `knowledge/` — verification cases, workflows, and project-memory templates.
- `observatory/` — source and case-study references.
- `assets/` — asset guidance and index.
- `LICENSE` — MIT license.

## How to use it

Ask the agent for a frontend task in ordinary language, for example:

```text
Build a responsive settings page with keyboard-accessible disclosure sections.
```

```text
Audit this interface for responsive, accessibility, and interaction problems.
```

Formforge applies only to the frontend portion of mixed tasks. It does not authorize writes, publication, external mutations, or destructive actions by itself.

## Design principles

- Preserve the user's actual content and intent.
- Prefer clear structure, semantic HTML, and resilient CSS.
- Treat responsive behavior, keyboard access, reduced motion, and failure states as part of the design.
- Use the smallest useful implementation and avoid ornamental complexity.
- Verify important behavior in the rendered interface, not only in source code.

## License

Formforge is released under the MIT license. See [`skills/formforge/LICENSE`](skills/formforge/LICENSE).
