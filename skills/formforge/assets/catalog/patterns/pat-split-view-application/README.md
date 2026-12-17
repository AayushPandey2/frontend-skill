# Split-View Application

Master-detail or dual-pane interactive application shell with independent scrolling and contextual inspector.

## Problem Solved
Lets users browse, filter, and inspect records or edit code/content side by side without losing list context on every click.

## When Appropriate
- Inbox clients, issue trackers, CMS editors, code/preview workbenches, and record triage interfaces.
- Desktop and tablet applications where rapid switching between items in a list is the core loop.

## When Inappropriate
- Marketing landing pages or linear storytelling sites.
- Simple single-task forms where a second pane adds noise.

## Surface Registers
`operational`, `product-led`

## Adaptation Guidance
- Give the list pane a stable min/max width (e.g., 280px-380px) and let the detail pane take remaining space.
- Highlight the active selection clearly with both surface tint and a structural indicator bar.
- On narrow viewports (< 768px), convert the split view into a navigable list-to-detail stack with a clear back control.
