# Formforge (`v2.0.0` / `SKILL v3.2.0`)

A motion-first, reference-driven frontend design and engineering skill for coding agents. Combines a self-contained portable skill package (`skills/formforge/`), a verified 200-component V2 design catalog (`catalog/`), executable enforcement scripts (`scripts/`), and unit/negative enforcement tests (`tests/`).

## Repository Layout

```text
skills/formforge/     # Self-contained portable skill package (copy anywhere)
  SKILL.md            # Hard V2 design & build router
  roadmaps/           # 6 site-type design roadmaps (saas-landing, dashboard-app, ecommerce-store, editorial-portfolio, developer-docs, mobile-settings-flows)
  runtime/            # Two-agent contracts (agent-builder.md, agent-checker.md, v2-contract.md)
  commands/           # 16 slash-command playbooks + INDEX.md
  references/         # Typography, layout, motion, accessibility, color, component & QA guides + catalog-index.md
  knowledge/          # Persistent product & design-system memory templates
  scripts/            # Portable browser probe (inspect.js)
catalog/              # Verified local design & UI component catalog (not shipped inside portable skill copies)
  manifest.json       # Indexed V2 catalog manifest (200 accepted: 40 static + 160 animated)
  components/         # 20 UI primitive families × 10 verified implementations (2 static + 8 animated each)
  visual/             # design-directions, backgrounds, palettes, typography, layouts, sections, motion (70 entries)
  assets/             # 15 inline animated SVGs (FF-AST-0001..0015)
  laboratory/         # 12 interactive UI craft recipes + interactive gallery (FF-REC-0001..0012)
  licenses/           # Canonical upstream MIT license archive (uiverse-io/galaxy)
scripts/              # Catalog indexer/validator + V2 resolver & web build enforcement suite
tests/                # Portability, catalog integrity, retrieval, usage, and negative enforcement tests
```

## Install Portable Skill

Copy `skills/formforge/` into your project or global agent skills directory:

```sh
dest="${PROJECT:?Set PROJECT to your project directory}/.agents/skills"
mkdir -p "$dest" && test ! -e "$dest/formforge" && cp -R skills/formforge "$dest/formforge"
```

Standalone installations use [catalog-index.md](skills/formforge/references/catalog-index.md) and [reference-pipeline.md](skills/formforge/references/reference-pipeline.md) offline. Inside this repository checkout, use the executable V2 pipeline below.

## Verify & Enforce V2 Design Pipeline

```sh
# Repo & catalog verification
python3 scripts/validate.py --check
python3 scripts/validate.py --lint-ui catalog/laboratory/
python3 scripts/build-index.py && python3 scripts/validate-catalog.py
python3 -m unittest discover -s tests -v

# Runtime UI generation resolution & audit gates
python3 scripts/resolve-references --brief "Architectural portfolio" --families navigation-primitives,tabs-segments,cards,buttons,dialogs-drawers --motion-profile expressive --top 3
python3 scripts/audit-generation <generated-site-dir>
python3 scripts/verify-usage <generated-site-dir>
node scripts/audit-motion.mjs <generated-site-dir>
node scripts/verify-site.mjs <generated-site-dir>
```

[MIT License](LICENSE) · [Skill License](skills/formforge/LICENSE) · [Interactive Lab Gallery](catalog/laboratory/index.html)
