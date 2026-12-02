<div align="center">

<sup> O P E N &nbsp; S O U R C E &nbsp; · &nbsp; A G E N T &nbsp; S K I L L </sup>

# F O R M F O R G E

### Maximum taste. Minimum waste.

**Design with intention. Engineer with restraint. Verify with evidence.**

A frontend design, engineering and quality assurance skill for AI coding agents.<br>
Build distinctive interfaces without unnecessary code, dependencies or complexity.

[![Frontend Design](https://img.shields.io/badge/Frontend_Design-6D28D9?style=for-the-badge)](SKILL.md)
[![Agent Skill](https://img.shields.io/badge/Agent_Skill-24292f?style=for-the-badge&logo=github&logoColor=white)](https://agentskills.io/)
[![MIT License](https://img.shields.io/badge/License-MIT-0F766E?style=for-the-badge)](LICENSE)

[![Stars](https://img.shields.io/github/stars/AayushPandey2/frontend-design-skill?style=flat-square&color=A78BFA)](https://github.com/AayushPandey2/frontend-design-skill/stargazers)
[![Forks](https://img.shields.io/github/forks/AayushPandey2/frontend-design-skill?style=flat-square&color=A78BFA)](https://github.com/AayushPandey2/frontend-design-skill/forks)
[![Last commit](https://img.shields.io/github/last-commit/AayushPandey2/frontend-design-skill?style=flat-square&color=A78BFA)](https://github.com/AayushPandey2/frontend-design-skill/commits/main/)

[**Get started**](#-getting-started) &nbsp;·&nbsp; [Features](#-what-you-can-do) &nbsp;·&nbsp; [Modes](#-adaptive-design-modes) &nbsp;·&nbsp; [Examples](#-try-it-yourself)

<br>

| 4 adaptive modes | 17 reference modules | 10 intelligence domains | 0 runtime dependencies |
| :---: | :---: | :---: | :---: |

</div>

---

## ✦ Beyond the generic frontend

Most AI-generated interfaces look functional at first glance. Look closer and the same problems emerge: interchangeable card grids, weak typography, decorative gradients, excessive dependencies, redundant state, incomplete interactions and claims of quality that were never tested.

**FORMFORGE** is an open-source agent skill designed to address those problems. It guides your coding agent to make product-specific design decisions, build with the existing stack, and verify the experience instead of simply producing attractive-looking code.

It is not a component library, UI kit or another frontend framework. It is a set of instructions and specialized references that helps your agent approach frontend work with the judgment of a designer and the discipline of an engineer.

> **An interface should feel designed, not assembled.**

## ✦ What you can do

<table>
<tr>
<td width="50%" valign="top">
<h3>✦ Create distinctive interfaces</h3>
Develop creative directions that reflect the product, its audience and its purpose. Avoid generic aesthetics without imposing one universal visual style.
</td>
<td width="50%" valign="top">
<h3>✦ Refine visual design</h3>
Build intentional typography, semantic color systems, coherent spacing, responsive compositions and dark themes that are more than inverted colors.
</td>
</tr>
<tr>
<td valign="top">
<h3>✦ Design complete experiences</h3>
Consider navigation, forms, user journeys, feedback, empty states, loading states and error recovery rather than designing only the happy path.
</td>
<td valign="top">
<h3>✦ Build with less code</h3>
Reuse existing components and favor semantic HTML, modern CSS and native browser APIs before adding new dependencies or abstractions.
</td>
</tr>
<tr>
<td valign="top">
<h3>✦ Make motion meaningful</h3>
Use purposeful transitions, gesture feedback and interruptible interactions while respecting reduced-motion preferences and performance constraints.
</td>
<td valign="top">
<h3>✦ Engineer for accessibility</h3>
Address keyboard navigation, focus management, accessible names, contrast and other applicable WCAG 2.2 AA requirements.
</td>
</tr>
<tr>
<td valign="top">
<h3>✦ Improve existing projects</h3>
Preserve the project's framework, design tokens and conventions. Fix responsive issues, unnecessary state, duplicated components and performance bottlenecks.
</td>
<td valign="top">
<h3>✦ Verify and critique</h3>
Review visual hierarchy, responsive behavior, functionality, accessibility and engineering quality. Distinguish actual rendered evidence from static inspection.
</td>
</tr>
</table>

## ✦ Getting started

FORMFORGE is a portable Markdown-based agent skill. It has no separate application, custom CLI or runtime package to install.

### 01 — Clone the repository

```bash
git clone https://github.com/AayushPandey2/frontend-design-skill.git
cd frontend-design-skill
```

### 02 — Install the skill

Copy `SKILL.md`, `references/` and `LICENSE` into a folder named `formforge` in your agent's supported skills directory. Keep all three together so the relative reference links resolve correctly.

<details open>
<summary><b>Project-level installation</b></summary>
<br>

For an agent that supports the `.agents/skills/` convention, run the following from the cloned FORMFORGE repository. Replace `/path/to/your-project` with your actual project path.

```bash
mkdir -p /path/to/your-project/.agents/skills/formforge
cp -r SKILL.md references LICENSE /path/to/your-project/.agents/skills/formforge/
```

Open your frontend project in the agent and confirm the `formforge` skill is discovered.

</details>

<details>
<summary><b>User-level installation</b></summary>
<br>

If your agent supports user-level skills, use its documented global skills directory instead of the project directory. For example, where `~/.agents/skills/` is supported:

```bash
mkdir -p ~/.agents/skills/formforge
cp -r SKILL.md references LICENSE ~/.agents/skills/formforge/
```

The exact discovery path is host-dependent. Check your agent's documentation and verify that it can discover the installed skill and its `references/` folder.

</details>

### 03 — Start designing

Open a project in your coding agent and describe the frontend task in natural language. No special commands or additional configuration are required once the host discovers the skill.

```text
Use FORMFORGE to redesign this dashboard.
Keep the existing components and design tokens, improve the visual
hierarchy, and verify responsive behavior and keyboard accessibility.
```

> [!NOTE]
> The skill's clean-directory packaging and relative links have been structurally checked. Live automatic discovery has not yet been verified across individual third-party coding agents.

## ✦ Adaptive design modes

A one-line CSS fix should not require the same effort as building a complete product. FORMFORGE selects a mode based on task scope, complexity, risk and intent. You can also explicitly request a mode.

| Mode | Designed for | Example |
| :--- | :--- | :--- |
| `QUICK` | Small, low-risk changes | Fix spacing, text or mobile overflow |
| `STANDARD` | Focused components, pages and fixes | Improve a form or repair keyboard navigation |
| `PREMIUM` | High-quality product interfaces | Design a landing page or analytics dashboard |
| `FLAGSHIP` | Complex, highly crafted experiences | Build a multi-view app or interactive portfolio |

All four modes retain essential functionality, accessibility, security and evidence requirements. The scope of refinement scales with the work rather than sacrificing quality to save tokens.

## ✦ Built for different kinds of products

| Product | Design priorities |
| :--- | :--- |
| **Landing pages** | Strong visual identity, clear messaging and focused calls to action |
| **Dashboards** | Data hierarchy, meaningful density, readable tables and reliable filtering |
| **E-commerce** | Product discovery, trust, clear pricing and purchase flows |
| **SaaS applications** | Consistent components, efficient workflows and complete interaction states |
| **Portfolios** | Editorial composition, expressive typography and purposeful motion |
| **Design systems** | Semantic tokens, reusable primitives and maintainable visual consistency |

These are examples, not fixed templates. FORMFORGE adapts to the needs of the product rather than forcing the same aesthetic onto every interface.

## ✦ Design principles

| | Principle | What it means |
| :---: | :--- | :--- |
| 01 | **Product before decoration** | Every important visual decision should serve the audience, task or brand. |
| 02 | **Clarity before complexity** | Establish hierarchy and usability before adding ornament or animation. |
| 03 | **Reuse before invention** | Discover existing components, tokens and dependencies before creating alternatives. |
| 04 | **Native before additional dependencies** | Prefer suitable platform capabilities and justify any new complexity. |
| 05 | **Evidence before confidence** | Do not claim that an interface works or looks correct without the appropriate checks. |
| 06 | **Quality before economy** | Reduce wasted code and context, never necessary correctness, security or accessibility. |

## ✦ Try it yourself

Copy any prompt below into your coding agent and adapt it to your project.

<details open>
<summary><b>✦ Design a premium landing page</b> &nbsp; <code>PREMIUM</code></summary>
<br>

```text
Use FORMFORGE to build a premium editorial landing page for an
architectural lighting studio. Develop a distinctive visual identity,
strong typography and an intentional layout. Keep the interface
responsive and avoid unnecessary dependencies or decorative clutter.
```

</details>

<details>
<summary><b>✦ Create a financial analytics dashboard</b> &nbsp; <code>PREMIUM</code></summary>
<br>

```text
Build a financial analytics dashboard with clear information hierarchy,
readable charts, tabular numerals, filters, loading states and empty
states. Prioritize data clarity and responsive behavior over decoration.
Reuse the project's existing components wherever possible.
```

</details>

<details>
<summary><b>✦ Redesign an existing interface</b> &nbsp; <code>STANDARD</code></summary>
<br>

```text
Improve our existing SaaS settings page without replacing the design
system or changing its behavior. Refine spacing, typography, visual
hierarchy, form feedback and accessibility. Preserve existing tokens,
components and framework conventions.
```

</details>

<details>
<summary><b>✦ Build an expressive portfolio</b> &nbsp; <code>FLAGSHIP</code></summary>
<br>

```text
Create a distinctive interactive portfolio with a strong editorial
identity, a cohesive design language and purposeful transitions.
Ensure keyboard usability, responsive layouts and reduced-motion support.
Critique rendered results and refine concrete defects where tools allow.
```

</details>

<details>
<summary><b>✦ Fix a responsive layout</b> &nbsp; <code>QUICK</code></summary>
<br>

```text
Fix horizontal overflow in the pricing grid at 320px and 375px.
Preserve the current design, make the smallest necessary change,
and verify the affected layout. Do not redesign unrelated sections.
```

</details>

<details>
<summary><b>✦ Audit a frontend without editing it</b> &nbsp; <code>REVIEW ONLY</code></summary>
<br>

```text
Audit this frontend for visual hierarchy, responsive behavior,
accessibility, interaction states, performance and engineering waste.
Prioritize findings by severity, distinguish observed evidence from
unverified assumptions, and suggest targeted fixes. Do not edit files.
```

</details>

<details>
<summary><b>✦ Simplify frontend code</b> &nbsp; <code>QUICK</code></summary>
<br>

```text
Remove redundant React state and unnecessary useEffect synchronization
from this component while preserving its behavior and public API.
Do not introduce new dependencies or speculative abstractions.
```

</details>

## ✦ Compatibility

FORMFORGE is designed around a portable `SKILL.md` and Markdown reference format rather than a particular framework or AI provider.

| Target | Status |
| :--- | :--- |
| [Agent Skills specification](https://agentskills.io/) | Structurally verified by the project |
| Claude Code · OpenAI Codex · Cursor | Intended compatibility; live discovery untested |
| Gemini CLI · GitHub Copilot | Intended compatibility; live discovery untested |
| Windsurf · OpenCode | Intended compatibility; live discovery untested |

The guidance covers native HTML/CSS and component-based frameworks such as React, Vue and Svelte. It aims to respect the existing stack, not prescribe a migration.

## ✦ Quality and current readiness

**Release status: Experimental (v0.6.0)**

FORMFORGE is being evaluated against a documented benchmark suite. The current repository reports passing structural, metadata, reference-link and clean-install checks. These results do not establish live frontend quality or performance improvements.

| Evaluation coverage | Current status |
| :--- | :--- |
| Structural and packaging checks | Passed |
| Benchmark tasks | 32 defined |
| Holdout tasks | 3 defined |
| Ablation configurations | 10 defined |
| Live-agent execution and rendered browser scoring | Not yet executed |
| Provider token/cost telemetry and ablation trials | Not yet executed |

The skill uses selective reference loading to reduce unnecessary context. Published context comparisons are estimates and simulations, not measured provider token savings.

See the [evaluation results](evals/results.json), [benchmark protocol](evals/protocol.md) and [scoring rubric](evals/rubric.json) for details.

## ✦ Explore the skill

The complete installable package consists of the [main skill](SKILL.md), [17 specialized references](references/) and the [license](LICENSE).

For more detailed guidance, explore [creative direction](references/creative-direction.md), [implementation economy](references/implementation-economy.md), [accessibility engineering](references/accessibility-engineering.md) and [verification](references/verification-and-refinement.md).

## ✦ Contributing

Contributions are welcome, especially those that improve real-world frontend quality without adding unnecessary complexity.

- ✦ Report generic design patterns, missed defects or incorrect recommendations.
- ✦ Propose better design, engineering or accessibility guidance with concrete examples.
- ✦ Share reproducible evaluation cases and evidence from live agent runs.
- ✦ Keep changes focused and preserve the skill's dependency-free installation.

[Open an issue](https://github.com/AayushPandey2/frontend-design-skill/issues) &nbsp;·&nbsp; [Submit a pull request](https://github.com/AayushPandey2/frontend-design-skill/pulls)

## ✦ License

Released under the [MIT License](LICENSE).

---

<div align="center">

<sup> D E S I G N &nbsp; · &nbsp; E N G I N E E R I N G &nbsp; · &nbsp; I N T E N T I O N </sup>

### Build with taste. Ship with discipline.

**Good design is intentional. Good engineering knows when to stop.**

[![Star FORMFORGE](https://img.shields.io/badge/Star_FORMFORGE-24292f?style=for-the-badge&logo=github&logoColor=white)](https://github.com/AayushPandey2/frontend-design-skill)

[Back to top](#f-o-r-m-f-o-r-g-e)

</div>
