# Formforge

A portable, zero-dependency frontend design and browser-verification skill (`agentskills.io`-compatible) for building, redesigning, refining, and auditing responsive websites.

**Requirements:** Node.js `>=18.18.0` (no npm install required). Chrome or Chromium is optional and only needed for live browser verification.

---

## Option 1: Use as an AI Agent Skill

Copy `skills/formforge/` into your agent's skills directory:

```bash
git clone --depth 1 https://github.com/aayushpandey2/frontend-skill.git

# General agentskills directory
mkdir -p ~/.agents/skills && cp -r frontend-skill/skills/formforge ~/.agents/skills/formforge

# Or Claude Code
mkdir -p ~/.claude/skills && cp -r frontend-skill/skills/formforge ~/.claude/skills/formforge

# Or Gemini CLI
mkdir -p ~/.gemini/skills && cp -r frontend-skill/skills/formforge ~/.gemini/skills/formforge
```

*(You can also copy `skills/formforge/` into your project's own skills folder.)*

Once installed, ask your agent naturally:

- **Build:** *"Build a responsive marketing website for a specialty coffee roaster with clear typography and WCAG AA contrast."*
- **Redesign:** *"Redesign the landing page in this repo while keeping our existing brand colors and React structure."*
- **Refine:** *"Make the pricing page calmer, improve mobile spacing, and tighten hero hierarchy."*
- **Audit:** *"Audit this site for contrast, overflow, broken interactions, and font loading without modifying source files."*

The agent automatically reads [`skills/formforge/SKILL.md`](skills/formforge/SKILL.md) and runs only the reference guides and checks needed for your request.

---

## Option 2: Use the CLI Directly

Run the CLI from the repo with `node skills/formforge/scripts/ff.mjs`, or link it as `ff`:

```bash
npm link --prefix skills/formforge
```

### Step-by-Step Website Workflow

```bash
# 1. Check Node.js, skill integrity, and browser availability
ff doctor --project . --json=false

# 2. Classify the request and see which reference guides apply
ff route --intent "Build a SaaS landing page" --project . --json=false

# 3. (Existing projects) Extract current tokens, typography, and components into DESIGN.md
ff extract --project . --json=false

# 4. Compose a creative direction
ff direction compose --intent "Editorial product launch" --project . --json=false

# 5. Generate design tokens (OKLCH, DTCG, CSS variables, Tailwind v4) and check contrast
ff tokens generate --seed "#165c42" --project . --format all --json=false
ff tokens verify --input .formforge/tokens/tokens.dtcg.json --project . --json=false

# 6. Search local layout and component patterns
ff discover search --query "editorial hero" --project . --json=false

# 7. Audit local images, fonts, duplicates, sizes, and licenses
ff assets audit --manifest visual-manifest.json --project . --json=false

# 8. Verify statically (no browser needed) or live in headless Chromium
ff verify --static-only --project . --json=false
ff verify --url http://127.0.0.1:4173 --project . --full-matrix --json=false

# 9. Coordinate builder/critic review cycles and safe CSS patches
ff handoff init --intent "Improve contrast and mobile spacing" --project . --json=false
ff handoff status --project . --json=false
```

Add `--help --json=false` to any command to see all flags and examples.

---

## Command Reference

| Command | What It Does |
| --- | --- |
| `doctor` | Checks Node.js runtime, skill integrity, Chrome/Chromium path, optional peers, and media tools. |
| `route` | Inspects the project, classifies intent and scope, and picks progressive reference guides. |
| `extract` | Statically extracts framework, tokens, typography, and components into `DESIGN.md`. |
| `direction` | `compose`, `validate`, and `diverge` creative directions. |
| `tokens` | `generate` (OKLCH/DTCG/CSS/Tailwind v4) and `verify` (WCAG 2.2 contrast + advisory APCA). |
| `discover` | Offline-first BM25 search (`list`, `get`, `search`) plus opt-in `--live` approved sources. |
| `assets` | `audit` media formats, magic bytes, sizes, duplicates, responsive variants, and licenses. |
| `verify` | Static or live Chromium checks (`--url`, `--dir`, `--static-only`), `--inspect`, `--experiment`, `--contact-sheet`, `--export-patch`, `--sarif`. |
| `handoff` | `init`, `status`, `checkpoint`, `resume`, `enqueue`, `resolve`, `evaluate`, `budget`, `stop`, `done`, `seal`, `apply-patch`, `lock`, `unlock`, `protect`, `rollback`. |

---

## Configuration & Notes

- **JSON vs. human output:** Commands output a single JSON object by default (`--json`); pass `--json=false` for readable terminal output.
- **Browser setup:** Install Chromium with `npx playwright install chromium` or point `CHROME_PATH` to an existing Chrome/Chromium binary. Without a browser, `ff verify --static-only` still works.
- **Optional peers:** `playwright-core` and `axe-core` are optional and never auto-installed.
- **Optional host capabilities:** Set `FORMFORGE_HOST_CAPABILITIES` (JSON) if your host runtime declares native subagent support for `handoff`.
- **Clean separation:** Runtime state, tokens, checkpoints, and evidence are written under `<project>/.formforge/`. `skills/formforge/` is always read-only.
- **Honest limits:** Formforge does not bundle an LLM provider or replace human visual review with numeric CSS aesthetic scores.

---

## Packaging & Local Checks

```bash
npm run validate
npm test
npm run build:distribution
npm run smoke:install
```

The portable tarball is built at `dist/formforge-skill-1.0.0.tgz` with checksums in `dist/SHA256SUMS`.

## License & References

MIT — see [LICENSE](LICENSE) and [THIRD_PARTY_NOTICES.md](skills/formforge/THIRD_PARTY_NOTICES.md).  
Skill entrypoint: [`skills/formforge/SKILL.md`](skills/formforge/SKILL.md) · References: [`skills/formforge/references/INDEX.md`](skills/formforge/references/INDEX.md)
