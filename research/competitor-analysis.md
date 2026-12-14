# Comparative Architecture Analysis (M01)

- **Taste Skill** (`https://github.com/Leonxlnx/taste-skill`, commit `952435f63acece7d2fcb4b4d3c1786c1c43603e0`, MIT):
  - **Strengths**: Executable CLI scripts (`start.mjs`, `gate.mjs`, `consistency.mjs`, `copy-lint.mjs`, `perf.mjs`, `shoot.mjs`, `effects.mjs`, `moments.mjs`), OKLab gamut-safe color helpers (`fx.js`), WebGL context lifecycle & no-GPU CSS fallbacks, section-tile screenshot capture, and material-aware layout dealing (`deal.mjs`).
  - **Limitations**: 381-line `SKILL.md` with rigid house style rules (disallows dark/effects/scenes on place/service/non-tech sites, forces 1-screen-per-section), random independent category draws instead of joint optimization, monolithic `consistency.mjs` (11k+ lines), and `--done` manual override on `gate.mjs`.
  - **V5 Synthesis**: Extract modular inspectors, tile capture, OKLab/DTCG token math, and lifecycle-managed effects into `skills/formforge/scripts/lib/`, while replacing random draws with deterministic joint beam search and replacing manual gate overrides with cryptographic seals.

- **Impeccable** (`https://github.com/pbakaus/impeccable`, commit `f62fb69834780a3794a15656a1121ed51e915c05`, Apache-2.0):
  - **Strengths**: Clean separation of `init` / `new-work` / scoped refinement commands (`polish`, `harden`, `bolder`, `quieter`, `distill`, `clarify`, `animate`, `colorize`, `typeset`, `layout`, `optimize`), explicit surface modes (`Persuade`, `Operate`, `Read`, `Experience`), `refinement preserves vs redesign replaces` rule, and live DOM inspection overlays (`browser-bundle/40-overlay.js`).
  - **Limitations**: Heavy multi-language toolchain (Rust + Bun + browser extension) for host integration; no joint component/reference provenance solver with 100% DOM coverage proof.
  - **V5 Synthesis**: Consolidate all refinement verbs into one `refine` workflow with scoped modes in `routing.json`, enforce `surgery/` protection boundaries, and adapt overlay presentation cleanly in `perception/` with Apache-2.0 attribution.

- **Anthropic frontend-design** (`https://github.com/anthropics/skills/tree/main/skills/frontend-design`, commit `c82f95bc9d46711013adb11f692bcd915f559ce0`, Apache-2.0):
  - **Strengths**: Crisp art-direction discipline (subject-grounded choices, two-pass plan-and-revise before coding, explicit AI-tell calibration list including Anthropic-warm-terracotta/SaaS-card-kit/eyebrow tells, and active-voice copy guidelines).
  - **Limitations**: Pure instructional guidance with no executable catalog, token resolver, or browser verification.
  - **V5 Synthesis**: Distill two-pass art-direction principles and active-voice microcopy rules into `references/craft/{art-direction,copy-and-content}.md` with Apache-2.0 notice preservation.
