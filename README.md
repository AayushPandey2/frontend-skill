# Formforge

A portable frontend skill for coding agents. Use it to design a new interface, change an existing one, repair a flow or review a rendered page.

**Experimental build (v2.0.0 reference-driven upgrade on branch `feat/reference-driven-skill-v2`).** Includes 200 Playwright/axe-verified UI primitives across 20 families, 7 visual design catalogs, deterministic retrieval, usage traceability checks, and release reports in [reports/](reports/10-final-acceptance-and-gaps.md). For frozen Epoch 1 comparisons see [research hypotheses](research/hypotheses.md) and [blind comparisons](evals/reports/ballots.md).

## Reference Catalog & Traceability CLI (`v2.0.0`)

```sh
python3 scripts/build-index.py
python3 scripts/validate-catalog.py
python3 scripts/retrieve-references.py --brief "SaaS billing landing" --families buttons,tabs-segments,cards,forms --top 3
python3 scripts/check-reference-usage.py <generated-site-dir>
node scripts/verify-site.mjs <generated-site-dir>
```

[Compare the four pilot pages](evals/reports/comparison/README.md) · [Inspect three repairs](evals/repairs/README.md) · [Read the decision](evolution/README.md)

## Install

From this checkout, copy [skills/formforge](skills/formforge/SKILL.md) as a directory into a skill location supported by your agent. For example, run the following in a POSIX shell after setting PROJECT to an existing project directory. This example uses project-local discovery and refuses to overwrite an installation.

```sh
dest="${PROJECT:?Set PROJECT to your project directory}/.agents/skills"
mkdir -p "$dest" && test ! -e "$dest/formforge" && cp -R skills/formforge "$dest/formforge"
```

Open the target project in a fresh session. Ask the agent to identify the loaded Formforge path and version. Check for an older personal installation if the path differs. The copied directory includes the license, playbooks, references and project record templates. No runtime package install, API key or network is needed for the skill itself. See the [host test record](research/compatibility.md).

## Use

- “Use Formforge to build an exhibition index. Make the work searchable by maker and keep the current URL filters.”
- “Use Formforge to fix keyboard focus after deleting an item. Keep the current visual design.”
- “/formforge shape newsletter signup” requests a plan.
- “/formforge critique account settings” requests findings. Explicitly request fixes to authorize edits.

The [command index](skills/formforge/commands/INDEX.md) lists all sixteen playbooks. These strings work as prompt text in clients that reserve slash syntax. The skill also handles plain language. It reads relevant existing tokens, conventions and product facts. It reports missing verification as UNVERIFIED.

## Optional examples

The checkout keeps reference collections separate from the installed skill. Start with the [interactive gallery](library/laboratory/index.html), [recipes](library/laboratory/INDEX.md), [atlas](library/atlas/INDEX.md), [SVG library](library/assets/INDEX.md) or [source notes](library/observatory/INDEX.md). Give an agent the relevant path when the source checkout is elsewhere. Follow the [architecture notes](research/architecture.md) for retrieval, fallback and project memory.

## Verify and compare

Use Python 3.9+ from the checkout. Static checks inspect the package and reference library. The browser suite exercises real controls.

```sh
python3 scripts/validate.py --check
python3 scripts/validate.py --lint-ui library/laboratory/
python3 -m unittest discover -s tests -v
cd evals
npm ci --ignore-scripts
npx playwright install chromium
npm test
python3 runners/gallery.py
```

Open the printed local URL for browser captures. The viewer reads archived images and recordings without executing generated pages. See [benchmark instructions](evals/README.md), [source review](research/competitors.md), [repository audit](research/autopsy.md), [holdout results](evals/reports/holdout.md) and [resume instructions](evolution/README.md).

Run `python3 scripts/validate.py --write-indexes` from the checkout root after changing catalog entries. [CI](.github/workflows/validate.yml) also installs Chromium system dependencies on Ubuntu.

[MIT license](LICENSE) · [Skill license](skills/formforge/LICENSE)
