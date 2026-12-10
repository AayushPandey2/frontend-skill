# Design decision note

Use an existing project note location when one is established. This template is for authorized
decisions that need to survive a later session and would be hard to recover from code.

| Field | Write down |
| --- | --- |
| Scope and authority | Surface, constraint and the user decision, source file or design artifact that governs it |
| Decision and rationale | What was chosen, the product reason and a real tradeoff |
| Integration | Exact token, component, route or fixture names affected |
| Verification | Observed checks and conditions, with links or commands where useful |
| Revisit when | A concrete trigger, such as a changed token, locale, user workflow or coverage gap |

Read the applicable source before relying on a note. When a decision changes, revise its entry
and retain any useful rationale. Keep transient traces, secrets and speculative state out of shared
design memory. A missing note is fine for small work. [Project and memory](../references/project-and-memory.md)
