# Redesign Workflow

## TRIGGER ALARM
Stop before deleting working application logic, data bindings, or existing user brand pins.

## USE THIS WHEN
Use for `/formforge redesign` or `/formforge reskin` on an existing web application or website.

## DO NOT USE THIS WHEN
Do not use for greenfield sites (`build`) or small isolated tweaks (`refine`).

## REQUIRED INPUTS
- Existing project root, target routes, functional invariants, and brand preservation rules.

## PROCEDURE
1. Inspect existing source files, framework stack, active routes, and working interactive flows first.
2. Capture baseline screenshots and functional assertions before changing any visual files.
3. Generate a replacement Design DNA and token system while preserving non-visual functionality.
4. Apply scoped structural and visual updates through the project adapter or patch plan.
5. Compare before and after screenshots and re-run every protected functional assertion.

## VERIFICATION GATE
Run `formforge audit --all` and `formforge gate` against the redesigned project.
Reject any visual change that breaks existing navigation, forms, accessibility, or data flows.
