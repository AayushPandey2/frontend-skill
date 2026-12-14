# Formforge V4 candidate

Formforge helps coding agents choose a design direction, inspect local references, generate tokens and verify a rendered frontend. This branch is a development candidate. Release status is **BLOCKED**.

## Installation

Use Node.js 22 or later, npm, Python 3.10 or later and the Chromium build for the locked Playwright version. Run these commands from the checkout.

```sh
npm ci
npx playwright install chromium
npm run doctor
node scripts/install.mjs /path/to/new/formforge generic
```

Choose an existing parent directory and a new destination. The installer copies the skill and a runnable bundle, installs dependencies and runs the doctor. It leaves provider settings untouched. Use the destination's bundle directory as the runtime root after installation. Copying only the instruction directory omits the executable tools.

The installer accepts generic, codex, claude, gemini and copilot. The [capability record](adapters/providers.json) lists the integration level. The optional [Stop adapter](adapters/stop.mjs) reads an event on standard input. Configure a command hook to run `node /absolute/path/to/bundle/adapters/stop.mjs /absolute/project` for an active project. It requests one continuation on an unresolved gate. Host enforcement has not been tested. Use the CLI exit status in CI.

## Planning and verification

```sh
node scripts/formforge.mjs plan "Architecture portfolio for a housing studio" .formforge/plan
python3 scripts/resolve-references --brief "Contact inquiry" --families forms --top 3
node scripts/proof.mjs
```

The proof command builds two examples in .formforge/proofs and checks that missing review evidence blocks acceptance. Each example contains a brief, plan, source and public dist directory. View dist/index.html or serve dist on localhost. See the [project contract](skills/formforge/runtime/v2-contract.md) for route assertions.

```sh
node scripts/formforge.mjs prepare PROJECT
node scripts/formforge.mjs audit PROJECT
node scripts/formforge.mjs gate PROJECT
```

Inspect the returned evidence directory. Audit and gate return nonzero for unresolved sites. The current audit supports local static HTML, named control references, visible text changes, target transitions and selected stylesheets. Other interactions need additional adapters. Keep generated state outside the public build.

The gate checks a reviewer-supplied Ed25519 signature against the public key file specified by FORMFORGE_REVIEW_KEY. Provision that key independently. Sign UTF-8 JSON.stringify of the review object before adding its base64 signature. Include seal, assessor, builder, mode INDEPENDENT, approved, scores by rubric key, all snapshot paths in evidence and legacyHash. Store the result as PROJECT/.formforge/review.json. The reviewer must inspect the complete evidence. A signature authenticates the supplied decision only.

Keep legacy V3 evidence in PROJECT/legacy. Its digest must match legacyHash. The gate stages these files beside a copy of dist and runs the retained generation, usage and deny validators. The legacy contract still requires its own design-use manifest, audit-workspace, verified web fonts and reports. The proof fixtures do not satisfy that contract.

## Development

```sh
python3 scripts/build-index.py
python3 scripts/validate.py --write-indexes
npm run docs
python3 scripts/validate.py --check
python3 scripts/validate.py --lint-ui catalog/laboratory/
python3 scripts/validate-catalog.py
python3 -m unittest discover -s tests -v
npm test
npm run verify:components
npm run verify:backgrounds
npm run verify:creative
```

The galleries and probe results live under .formforge/gallery. Historical component scores are excluded from selection. A successful probe establishes a limited state change. It cannot certify visual quality.

Read the [development comparison](benchmarks/v4/README.md), [limitations and checks](research/verification.md), [architecture and commands](research/architecture.md), [migration map](research/migration-plan.json), [upstream analysis](research/competitor-analysis.md), [policy](policy/INDEX.md) and [license](LICENSE).
