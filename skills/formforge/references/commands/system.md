# System Workflow

## TRIGGER ALARM
Never overwrite user-approved brand pins without explicit confirmation.

## USE THIS WHEN
Use for `/formforge system` or `/formforge extract` to inspect, extract, or export DTCG design tokens and shared primitives.

## DO NOT USE THIS WHEN
Do not use to build full application pages; route full builds through `build`.

## REQUIRED INPUTS
- Project root, existing stylesheets or active run ID, and optional export output path.

## PROCEDURE
1. Inspect existing CSS variables, fonts, palettes, and component tokens in the target project.
2. Normalize tokens into primitive, semantic, and component layers with alias-cycle validation.
3. Verify WCAG contrast ratios on foreground/background semantic pairs.
4. Export DTCG 2025.10-compatible JSON via `formforge export tokens --project <path> --run <id> --out <path>`.

## VERIFICATION GATE
Verify zero circular aliases, valid token schema compliance, and active stylesheet consumption.
