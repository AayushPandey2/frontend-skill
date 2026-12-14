# Evidence workflow
## TRIGGER ALARM
Start at the first project plan.
## USE THIS WHEN
Use the CLI from the repository root or the installed bundle.
## DO NOT USE THIS WHEN
Keep read-only critique separate.
## REQUIRED INPUTS
Keep brief.json, src, dist and plan inside one project directory.
Store only public output in dist.
Give each route a path and a nonempty assertions array.
Name the selector, reference and expected new text in each assertion.
Use the exact keys shown below.
```json
{
 "brief":"Architecture portfolio. View plan.",
 "families":["buttons"],
 "routes":[{"path":"/","assertions":[
   {"selector":"button","reference":"cmp-buttons-animated-cta","expect":"Atrium plan"}
 ]}]
}
```
## PROCEDURE
Run the planner before implementation.
Review every research escalation.
Set data-reference on the container of each transferred control.
Keep the verified component stylesheet under its ID.
Load design-tokens.css after component styles.
Preserve license notices in NOTICE.txt.
Keep brief and route requirements stable across repairs.
Run the following commands from the runtime root.
```sh
node scripts/formforge.mjs prepare PROJECT
node scripts/formforge.mjs audit PROJECT
node scripts/formforge.mjs gate PROJECT
```
Preserve each failed run.
Fix the smallest responsible subsystem.
Run the affected tests and repeat the full audit.
## VERIFICATION GATE
Use a separate reviewer and a trusted review key.
Require a signed review bound to the current evidence.
Apply the [legacy policy](strict-design-deny-rules.json) before promotion.
Keep legacy reports separate from planner records.
Block unsupported interactions and unavailable evidence.
