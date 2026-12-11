# Task Classification and Routing

Load the section that resolves a decision. The kernel controls permissions and
execution bounds. Labels are internal aids unless a plan benefits from them.

## Intent and scope

Use the expected deliverable to resolve mixed phrasing. For example, “critique and
redesign” begins with findings and ends with authorized implementation. A request
to consider a redesign can end with options. A frontend explanation can end with
an example in the reply.

| Intent | Expected outcome |
| --- | --- |
| CREATE | New frontend or surface |
| REDESIGN | Replace authorized visual direction |
| REFINE | Improve presentation within the current direction |
| EXTEND | Add frontend behavior |
| REPAIR | Correct a defect |
| REPRODUCE | Implement an authorized visual reference faithfully |
| ADAPT | Fit a different device, context or requirement |
| AUDIT | Technical findings with evidence and impact |
| CRITIQUE | Visual or experiential findings with rationale |
| EXPLORE | Distinct alternatives and tradeoffs |
| DOCUMENT | Record relevant decisions or implementation |
| OPTIMIZE | Improve performance or engineering economy |
| EXPLAIN | Teach a frontend concept |

Scope can be PROPERTY, ELEMENT, COMPONENT, SECTION, SURFACE, FLOW, SYSTEM,
APPLICATION or MULTI_SURFACE. Use the smallest boundary that covers the actual
impact. Trace shared tokens, primitives, routes, variants and data flows when the
change could reach them. Prefer a local variation over a shared override when
only one instance needs it.

Assess technical and visual complexity independently as simple, moderate or
complex. State, async boundaries, interactions, platform support and test setup
drive technical complexity. Composition, assets, directional ambiguity, motion
and responsive transformations drive visual complexity. Check what already works
before estimating effort.

## Purpose and ambition

Choose purpose by the visitor's task on each surface. Combine purposes only
when distinct needs matter to its design. A catalog can support discovery while
its checkout supports operation.

| Purpose | Design priority |
| --- | --- |
| PERSUADE | Explain the offer, establish credible trust and make action clear |
| OPERATE | Support efficient tasks with predictable controls, useful density and recovery |
| INFORM | Support comprehension with structure, readable type and navigation |
| EXPERIENCE | Express a distinctive concept with pacing, interaction and accessible fallbacks |
| EXPLORE | Make discovery, filtering, comparison and orientation easy |
| LEARN | Sequence concepts and give accessible feedback and practice |

Ambition is independent. PRESERVE keeps the incumbent identity and allows local
improvement. RESTRAINED favors clarity and precision. EXPRESSIVE uses a distinct
visual concept and selective effects. EXPERIMENTAL tests unusual visual or
interaction approaches with feasibility and fallback checks. Apply explicit
direction before inferring ambition from purpose. A complex operational product
can be restrained, and a small visual proof of concept can be experimental.

## Authority and uncertainty

For refinements, repairs and extensions, start with approved tokens and shipped
patterns. For an explicit redesign, identify which visual constraints remain
approved and which may change. For reproduction, use the supplied reference
within fidelity, accessibility and platform constraints. For new work with open
direction, establish a product-specific concept. General examples can inform
any of these decisions. They carry no project authority.

Inspect source and samples for a reversible default. Clarify when an unresolved
choice affects permission, product behavior, privacy, irreversible actions,
essential compatibility or binding visual fidelity. Continue independent
work where possible. When an expressive navigation idea would break access,
retain an operable path and disclose any material departure from the brief.

## Effort and risk

- **QUICK**: Known local path. A one-property fix or reuse of an existing primitive can need only source inspection and targeted verification.
- **STANDARD**: Several interdependent decisions or states. Inspect conventions, plan behavior and verify affected states and widths.
- **PREMIUM**: Substantial visual work or difficult engineering. Establish constraints and important states, explore only when direction is open, and verify across relevant variants.
- **FLAGSHIP**: Exceptional breadth, integration, or creative depth. Test feasibility early, coordinate surface purposes and constraints, and consider independent critique if permitted and useful.

Risk is LOW for isolated reversible impact, MODERATE for credible user or shared
regressions, HIGH for serious harm to a primary path, privacy, security, finance,
data or access, and CRITICAL for immediate or severe consequences such as data loss
or unsafe financial actions. Deepen checks first. A known small payment UI repair
can remain targeted with safe regression tests. Raise effort if the transaction
contract or needed evidence is complex. A large repetitive migration needs
regression coverage with little creative exploration. Descend when scope or
an existing native/project primitive eliminates decisions. Keep scope authority
during either transition. Plan explicitly when sequencing prevents rework. Use
permitted delegation only when independent critique, specialized review or genuinely
parallel work would materially help.

## Loading and host checks

Use the [specialized workflows](../knowledge/workflows.md) when an established task sequence helps choose the next decision or verify a risky state.

Start with the kernel and project evidence. Read this routing guide for unresolved
decisions. Select domain guidance for the immediate gap, then add only what
inspection or verification warrants. Local typography rarely needs creative
direction. Form repairs may need component behavior and accessibility. Visual
critique begins with critique guidance and evidence about the affected design.
Removing a hover transition does not require motion physics.

Advisory kernel-plus-reference estimates are QUICK 1.6–2.6k, STANDARD 2.6–5.2k,
PREMIUM 5.2–9k, FLAGSHIP 8–14k. They exclude repository reads, tool outputs, provider
input/output and caching. Use scope and evidence needs to decide when to stop.
After compaction, recover the authorized scope, current state and lost decisions
from the smallest reliable sources. Avoid recursive loads through cross-links.

Check only relevant capabilities from host instructions and actual tools. Confirm
permission and availability separately. Use existing commands and assets. When
writes are unavailable, provide a scoped proposed change. With no terminal or
runnable tests, inspect source and suggest relevant commands. Without a browser,
use static/build evidence and supplied captures with provenance. Use browser
checks and specialized rendering or profiling when justified. With research or
image tools absent, use available knowledge and assets, and disclose material
gaps. Memory is optional. If independent critique is unavailable, self-review
and describe it accurately. A tool's presence never establishes a verified result.
