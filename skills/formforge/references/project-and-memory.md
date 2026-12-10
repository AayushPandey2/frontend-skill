# Project Awareness & Persistent Design Memory

## 1. Proportional Stack & Dependency Discipline

Inspect only what the task requires (`package.json`, framework/TS config, styling/tokens, component primitives, routing, state/data interfaces, test tools, project instructions).
- **Preserve the stack**: Write idiomatic code for the project's framework, styling engine, and router; never migrate stacks unrequested. For greenfield work, pick the lightest suitable stack and note key assumptions.
- **Before adding any dependency**: Confirm (1) not already installed, (2) no installed package covers it, (3) native HTML/CSS/Browser APIs cannot solve it, and (4) bundle, a11y, and maintenance cost are justified.

Preserve working component APIs, data and accessibility contracts through visual changes. An authorized redesign can replace the visual layer within the brief. Use the kernel’s visual authority rules when tokens, shipped UI and references disagree.

## 2. Lightweight Persistent Design Memory

Use the [design decision note](../knowledge/project-decisions.md) for authorized multi-session work when the project has no established format. Reconcile the note with project files and the current brief before adopting it.

- **Scope**: Read existing tokens/themes/design notes first. When authorized, create or update a concise design-decisions note for multi-page or multi-session continuity. Skip for trivial edits.
- **Authority & economy**: Code/CSS tokens remain authoritative. Store only non-obvious decisions not easily recovered from code (product identity, audience, direction, type/color rationale, density/motion/a11y conventions). Never store secrets, API keys, transcripts, code snippets, or stale notes.
- **Conflicts**: When design memory conflicts with code, inspect the discrepancy; explicit user intent wins, followed by authoritative project code, then report stale memory or update it when authorized.
