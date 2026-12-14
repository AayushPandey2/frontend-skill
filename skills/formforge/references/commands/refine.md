# Refine Workflow

## TRIGGER ALARM
Stop if a requested refinement attempts to alter routes or logic outside the approved scope.

## USE THIS WHEN
Use for `/formforge refine` and scoped craft modes (`polish`, `bolder`, `quieter`, `colorize`, `typeset`, `shape`, `harden`, `animate`, `distill`, `optimize`).

## DO NOT USE THIS WHEN
Do not use when the whole site needs a new architecture (`build`) or complete visual replacement (`redesign`).

## REQUIRED INPUTS
- Target project root, explicit allowed file scope, refinement mode, and invariant test assertions.

## PROCEDURE
1. Capture before-state screenshots and protected behavior checks before editing.
2. Load only the craft reference matching the active refinement mode.
3. Create a rollback snapshot under the project run directory.
4. Apply the smallest effective edit within allowed files while preserving tokens and existing APIs.
5. Verify before/after deltas and run scoped functional and visual checks.

## VERIFICATION GATE
Run `formforge audit` on affected routes and `formforge gate` before finishing.
Reject changes that introduce overflow, contrast loss, sharp surfaced controls, or broken interactions.
