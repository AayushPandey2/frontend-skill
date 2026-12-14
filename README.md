# Formforge (`v2.0.0` / `SKILL v3.1.0`)

A motion-first, reference-driven, evidence-enforced frontend engineering skill for coding agents. Combines a self-contained portable skill package (`skills/formforge/`), site-type architectural roadmaps (`guides/roadmaps/`), two-agent runtime contracts (`runtime/`), a verified 200-component V2 catalog (`references/`), executable enforcement gates (`scripts/`), flagship proof builds (`benchmarks/results/`), and V2 audit reports (`reports/`).

## Repository Layout

```text
skills/formforge/     # Self-contained portable skill package
guides/roadmaps/      # 6 site-type roadmaps (saas-landing, dashboard-app, ecommerce-store, editorial-portfolio, developer-docs, mobile-settings-flows)
runtime/              # V2 contract + Agent 1 (Builder) and Agent 2 (Checker) enforcement specs
references/
  manifest.json       # Aggregated V2 index (200 accepted: 40 static + 160 animated)
  components/         # 20 UI primitive families × 10 verified implementations (2 static + 8 animated each)
  visual/             # design-directions, backgrounds, palettes, typography, layouts, sections, motion (70 entries)
  assets/             # 15 inline animated SVGs
  laboratory/         # 12 interactive UI demos + gallery
  v2-research/        # V2 motion-first research specification & 200-slot matrix
  sources/            # Platform source logs
  licenses/           # Canonical upstream MIT license archive (uiverse-io/galaxy)
scripts/              # Catalog indexers, validators, V2 reference resolver, usage/motion/clone auditors
benchmarks/results/   # Verified V2 proof sites (post-fix-proof, v2-motion-proof)
reports/              # Authoritative V2 diagnosis & release evidence reports
tests/                # Portability, catalog integrity, retrieval, usage, and V2 negative enforcement tests
```

## Install Portable Skill

Copy `skills/formforge/` into your project or global agent skills directory:

```sh
dest="${PROJECT:?Set PROJECT to your project directory}/.agents/skills"
mkdir -p "$dest" && test ! -e "$dest/formforge" && cp -R skills/formforge "$dest/formforge"
```

Standalone installations use [catalog-index.md](skills/formforge/references/catalog-index.md) and [reference-pipeline.md](skills/formforge/references/reference-pipeline.md) offline. When running inside this repository checkout, use the executable V2 pipeline below.

## Verify & Enforce V2 Pipeline

```sh
python3 scripts/validate.py --check
python3 scripts/validate-catalog.py
python3 -m unittest discover -s tests -v

# Resolve components -> audit roadmap/fonts/usage -> verify motion traces -> check novelty
python3 scripts/resolve-references --brief "Architectural acoustic portfolio" --families navigation-primitives,tabs-segments,cards,buttons,dialogs-drawers --motion-profile expressive --top 3
python3 scripts/audit-generation <generated-site-dir>
python3 scripts/verify-usage <generated-site-dir>
node scripts/audit-motion.mjs <generated-site-dir>
node scripts/verify-site.mjs <generated-site-dir>
python3 scripts/compare-benchmarks.py --fail-on-clone benchmarks/results/post-fix-proof <generated-site-dir>
```

## V2 Reports

- [V2 Causal Diagnosis (`v2-causal-diagnosis.md`)](reports/v2-causal-diagnosis.md)
- [V2 Release Evidence (`v2-release-evidence.md`)](reports/v2-release-evidence.md)

[MIT License](LICENSE) · [Skill License](skills/formforge/LICENSE) · [Interactive Lab Gallery](references/laboratory/index.html)
