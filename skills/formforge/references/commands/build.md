# Build Workflow

## TRIGGER ALARM
Stop if the brief lacks a target project directory or primary user task.

## USE THIS WHEN
Use for `/formforge build`, `/formforge craft`, `/formforge init`, `/formforge onboard`, or greenfield frontend briefs.

## DO NOT USE THIS WHEN
Do not use for scoped edits on existing sites; route those through `redesign` or `refine`.

## REQUIRED INPUTS
- Verified brief text, routes, constraints, and explicit user brand pins.
- Target project root path outside the installed skill directory.

## PROCEDURE
1. Run `formforge init` to freeze the brief, classify domain and roadmap, and create the run workspace.
2. Run `formforge plan` to generate Design DNA, structural concept alternatives, and frozen UI inventory.
3. Run `formforge select` to score every eligible catalog candidate and resolve compatible assets and backgrounds.
4. For expressive builds in standard or deep mode, run `formforge prototype` on distinct structural concepts.
5. Run `formforge compile` to emit DTCG tokens, selected asset files, and adapter output into target directories.
6. Stop after `init` when the user only requested project initialization or onboarding context.

## VERIFICATION GATE
Run `formforge audit --all` and `formforge gate` before claiming build acceptance.
Verify zero mandatory rule failures, full eligible reference coverage, and complete state screenshots.
