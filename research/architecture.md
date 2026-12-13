# Runtime architecture

The unit of installation is the complete formforge directory. The stable entry point is SKILL.md. A host can inject its description for discovery and load the body only on selection. A plain prompt follows the user’s outcome. An explicit command selects one exact verb from the generated index, then that playbook’s required context. An unknown verb stops at the index. The prompt defines the task boundary.

|Decision|Read first|Evidence before finishing|
|---|---|---|
|Existing application|Affected route, callers, actual project tokens and tests. Resolve discrepancies with PRODUCT.md or DESIGN.md.|Repeat a previous flow and the changed one. Identify altered shared behavior.|
|New visual identity|[Direction](../skills/formforge/references/creative-direction.md) if needed. Preserve the same content between arrangements.|Compare first scan, legibility, crop, reading order and access to the primary decision across sizes.|
|Workflow or repair|[Component behavior](../skills/formforge/references/components-and-buttons.md) for state ownership, [accessibility](../skills/formforge/references/accessibility-engineering.md) for keyboard contracts.|Reproduce failure, test pointer and keyboard, check recovery and focus after removed content.|
|Audit or risky change|[Verification](../skills/formforge/references/verification-and-critique.md) and the affected project’s own checks.|Report scope, state, viewport, observed result and gaps. Preserve critical failures even if the page looks polished.|
|Persistent project facts|[Record templates](../skills/formforge/knowledge/INDEX.md) when recording decisions is in scope.|Distinguish confirmed facts from proposals. Preserve existing project-specific fields.|

The repository-only library is optional. Use a recipe for a working interaction, a technique for a concrete implementation decision, an asset for original reusable SVG or the observatory for provenance. None is an installation dependency. The complete library remains available from the checkout. A retrieval trace proves a file was opened, never that its advice was applied.

## Missing tools

Use provided screenshots and files when a shell or browser is absent. Give a reproducible check with the expected outcome and mark execution UNVERIFIED. Without image generation or network access use cleared local media, original geometry or an honest placeholder if necessary. Preserve meaningful alternatives and the settled state. Record self-review when no independent reviewer is available. Keep the user’s permissions and host capabilities separate from project expectations.

## Maintainers

The source of command outcomes is each playbook heading. The validator builds the index and checks local links, frontmatter conventions, asset metadata, example structure, IDs and selected CSS heuristics. It does not validate arbitrary YAML, guarantee WCAG conformance or establish license ownership. The browser suite is a separate CI job. Evaluation scripts and private holdouts are never loaded into generation contexts.
