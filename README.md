# Formforge (`v2.0.0`)

A portable, reference-driven frontend design and engineering skill for coding agents. Combines a self-contained portable skill package (`skills/formforge/`) with a verified local reference catalog (`references/`), deterministic retrieval and usage-traceability tooling (`scripts/`), multi-viewport benchmark evidence (`benchmarks/`), and audit reports (`reports/`).

## Repository Layout

```text
skills/formforge/     # Self-contained portable skill package (copy anywhere)
references/
  manifest.json       # Aggregated machine-readable catalog index
  components/         # 20 UI primitive families × 10 verified implementations (200 total)
  visual/             # design-directions, backgrounds, palettes, typography, layouts, sections, motion (70 entries)
  assets/             # 15 inline animated SVGs (FF-AST-0001..0015)
  laboratory/         # 12 interactive UI demos + interactive gallery (FF-REC-0001..0012)
  sources/            # Honest audit logs across 10 inspected design/component platforms
  licenses/           # Canonical upstream MIT license archive (uiverse-io/galaxy)
scripts/              # Catalog indexers, validators, deterministic retrieval, Playwright/axe verifiers
benchmarks/           # Frozen tasks, unseen holdout (H1), baseline fixtures, verified v2.0.0 runs & scores
reports/              # Release evidence reports (00..10)
tests/                # Portability, integrity, retrieval, and usage-traceability unit tests
```

Legacy Epoch 1 experiment logs and raw capture archives remain preserved on Git branch `evolution/epoch1-evidence`.

## Install Portable Skill

Copy `skills/formforge/` into your project or global agent skills directory:

```sh
dest="${PROJECT:?Set PROJECT to your project directory}/.agents/skills"
mkdir -p "$dest" && test ! -e "$dest/formforge" && cp -R skills/formforge "$dest/formforge"
```

Standalone installations use [catalog-index.md](skills/formforge/references/catalog-index.md) and [reference-pipeline.md](skills/formforge/references/reference-pipeline.md) offline. When running inside this checkout, agents use the full catalog CLI below.

## Verify & Retrieve

```sh
python3 scripts/validate.py --check
python3 scripts/validate.py --lint-ui references/laboratory/
python3 scripts/build-index.py && python3 scripts/validate-catalog.py
python3 -m unittest discover -s tests -v

# Deterministic retrieval & generated-site traceability checks
python3 scripts/retrieve-references.py --brief "SaaS billing landing" --families buttons,tabs-segments,cards,forms --top 3
python3 scripts/check-reference-usage.py <generated-site-dir>
node scripts/verify-site.mjs <generated-site-dir>
```

## Key Reports

- [Source Research (`01`)](reports/01-source-research.md)
- [Component Catalog (`02`)](reports/02-component-catalog.md)
- [Benchmark & Iteration Log (`09`)](reports/09-benchmark-iteration-log.md)
- [Final Acceptance & Remaining Gaps (`10`)](reports/10-final-acceptance-and-gaps.md)

[MIT License](LICENSE) · [Skill License](skills/formforge/LICENSE) · [Interactive Lab Gallery](references/laboratory/index.html)
