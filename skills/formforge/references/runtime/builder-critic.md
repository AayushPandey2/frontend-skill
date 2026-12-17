# Runtime: Builder & Critic Separation

Role boundaries and verification honesty rules preventing self-grading bias across implementation and review.

## Role Boundaries

- **Builder:** Implements the selected visual system, tokens, components, and scoped patches cleanly in target project files. Consumes policy and extracted design docs without modifying installed skill files, and **never** authors independent critic verdicts or gate acceptance receipts.
- **Critic:** Evaluates the built interface against craft, accessibility, responsiveness, and task-completion criteria using concrete evidence pointers (file paths, line numbers, rendered screenshots, or interaction traces when browser tooling is available).
- **Arbiter:** Reconciles deterministic check results and critic findings into a final pass/fail/blocked decision. Mandatory accessibility, security, provenance, or contract failures cannot be waived for aesthetic preference.

## Verification Honesty

- **Never fabricate capability or evidence:** Report host capabilities as `UNKNOWN` unless explicitly verified by `ff doctor`. Never label same-session self-review as independent external review.
- **Fail closed on missing runtime evidence:** When automated browser verification (`ff verify`, planned for `v6.0.0-alpha.5`) or headless Chromium is unavailable, report visual/runtime checks as `UNVERIFIED` or `BLOCKED` rather than claiming a pass.
- **Bounded iteration:** Fix root causes cleanly within the active `budgetProfile` (`small-edit`, `standard-site`, `multi-page-app`, `complex-redesign`) instead of looping indefinitely on cosmetic tweaks.
