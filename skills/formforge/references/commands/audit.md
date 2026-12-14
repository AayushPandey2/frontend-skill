# Audit Workflow

## TRIGGER ALARM
Never edit target site source files during a read-only audit run.

## USE THIS WHEN
Use for `/formforge audit`, `/formforge verify`, `/formforge critique`, or `/formforge diagnose`.

## DO NOT USE THIS WHEN
Do not use `audit` to write target code; switch to `refine` after recording defects.

## REQUIRED INPUTS
- Validated project root, active run ID or target URL, and required route assertions.

## PROCEDURE
1. Serve the built site on a loopback address excluding `.formforge/` artifacts.
2. Run `formforge audit --project <path> --run <id> --all` to execute all applicable inspectors.
3. Capture full-page, per-section, state, and motion-frame screenshots under unique evidence paths.
4. For critique requests, run `formforge review request` to assemble blinded visual review packets.
5. Ingest signed or context-isolated review scores with `formforge review ingest` when review is required.

## VERIFICATION GATE
Run `formforge gate --project <path> --run <id> --json`.
Fail closed if any required inspector, browser binary, or mandatory evidence file is missing.
