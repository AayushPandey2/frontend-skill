# Agent 1 — The Builder (`runtime/agent-builder.md`)

**DIRECT CODE GENERATION IS FORBIDDEN.** You MUST NOT write HTML, CSS, or JSX for the target site until Steps 1–3 below are completed on disk.

## Locked Execution Sequence

### Step 1: Route & Read the Site Roadmap
1. Classify the user's request into exactly one site type in `guides/roadmaps/`:
   - `saas-landing` -> `guides/roadmaps/saas-landing.md`
   - `dashboard-app` -> `guides/roadmaps/dashboard-app.md`
   - `ecommerce-store` -> `guides/roadmaps/ecommerce-store.md`
   - `editorial-portfolio` -> `guides/roadmaps/editorial-portfolio.md`
   - `developer-docs` -> `guides/roadmaps/developer-docs.md`
   - `mobile-settings-flows` -> `guides/roadmaps/mobile-settings-flows.md`
2. Read the entire matched roadmap file before touching tokens or markup. Record its `min_components` quota and `required_families`.

### Step 2: Lock Aesthetic, Surface & Typography FIRST (`design-tokens.css`)
1. Select a coherent non-generic palette and textured background from `references/visual/palettes/` and `references/visual/backgrounds/` (never raw `#FFFFFF`/`#000000`, never a plain solid canvas).
2. Select an explicit Display + Body (+ Mono) pairing required by the roadmap's **Typography Pairing Mandate**.
3. Write `design-tokens.css` (and import it in the page) BEFORE authoring markup:
   - Include a real `@import url('https://fonts.googleapis.com/...')` (or local `@font-face`) loading the expressive Display, Body, and Mono webfonts.
   - Define `--ff-disp`, `--ff-body`, `--ff-mono`, fluid `clamp()` heading scale, palette tokens (`--ff-bg`, `--ff-surface`, `--ff-raised`, `--ff-text`, `--ff-muted`, `--ff-accent`, `--ff-accent-on`, `--ff-border`, `--ff-focus`, `--ff-error`, `--ff-success`), and the background texture rule.
   - Generic unconfigured `Inter`, `Roboto`, `Arial`, or `system-ui` alone is an automatic rejection.

### Step 3: Mandatory Component Retrieval (Open Before Coding)
1. Query `references/manifest.json` (or run `python3 scripts/retrieve-references.py`) for every required family in the selected roadmap, meeting or exceeding `min_components` (minimum `>= 5`).
2. For each selected component ID (`references/components/<family>/<id>/`), open and read its `README.md` and `adapted/component.*` files BEFORE writing application markup.
3. Preserve upstream MIT notices (`/* Uiverse MIT adapted ... */`) for all adapted `UPSTREAM_MIT_ADAPTED` components.

### Step 4: Assemble & Adapt Cohesively
1. Integrate the retrieved `adapted/` HTML/CSS/JS structures and signature `.ff-*` classes into the build, styling every control with `design-tokens.css` variables.
2. Wire all interactive states (validation, empty/loading/error recovery, keyboard navigation, `Escape` dismissal, focus return, and `@media (prefers-reduced-motion: reduce)`). Zero dead buttons or placeholder alerts.
3. Enforce asymmetric/intentional layout rhythm from the roadmap at `360px`, `768px`, `1280px`, and `1440px`.

### Step 5: Emit Traceability Proof (`design-use-manifest.json`)
Write `design-use-manifest.json` in the output directory with:
- `roadmap`: matched roadmap slug (e.g. `"saas-landing"`)
- `roadmap_path`: `"guides/roadmaps/<type>.md"`
- `design_tokens_path`: `"design-tokens.css"`
- `fonts`: `{ "display": "...", "body": "...", "mono": "...", "source": "google-fonts|local" }`
- `visual_system`: `{ "direction", "palette", "typography", "background", "layout", "motion" }`
- `components_used`: list of all integrated components, each with `requirement`, `reference_id`, `source_path` (`"references/components/<family>/<id>"`), `opened_before_coding: true`, `implementation_path`, `adaptation_notes`, `license_notice_preserved: true`, and `verification_status`.

Hand off the output directory to `scripts/audit-generation` and then **Agent 2 (`runtime/agent-checker.md`)**.
