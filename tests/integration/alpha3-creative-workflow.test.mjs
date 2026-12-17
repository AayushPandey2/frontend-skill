import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { validateEnvelope } from "../../skills/formforge/scripts/lib/core/schema.mjs";

const TEST_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(TEST_DIR, "../..");
const FF_BIN = path.join(REPO_ROOT, "skills/formforge/scripts/ff.mjs");

function runFf(args, cwd) {
  const res = spawnSync(process.execPath, [FF_BIN, ...args], {
    cwd,
    encoding: "utf8",
  });
  const lines = (res.stdout || "").trim().split("\n").filter(Boolean);
  assert.equal(lines.length, 1, `Expected 1 JSON line on stdout for [${args.join(" ")}], got ${lines.length}: ${res.stdout}\nstderr: ${res.stderr}`);
  const env = JSON.parse(lines[0]);
  const check = validateEnvelope(env);
  assert.equal(check.valid, true, `Invalid Envelope v1.1.0 for [${args.join(" ")}]: ${JSON.stringify(check.errors)}`);
  assert.equal(env.exitCode, res.status, `Exit code mismatch: child=${res.status}, envelope=${env.exitCode}`);
  return { status: res.status, env, stderr: res.stderr };
}

function resolvePayload(env, projectDir) {
  if (env.offloaded && env.artifactPath) {
    return JSON.parse(fs.readFileSync(path.resolve(projectDir, env.artifactPath), "utf8"));
  }
  return env.data;
}

function makeThreeConcepts(prefix) {
  return [
    {
      id: `${prefix}-editorial`,
      name: "Editorial Folio",
      summary: "Asymmetric editorial grid with framed imagery plates and generous negative space",
      creativeRationale: "Builds authority and clear narrative pacing.",
      structuralProfile: {
        primaryLayoutStrategy: "asymmetric editorial grid with sticky left rail",
        sectionSequencing: "manifesto hero -> narrative chapters -> proof ledger -> cta",
        informationHierarchy: "monumental serif headlines with understated captions",
        navigationStrategy: "top header navigation with minimal index drawer",
        mediaPlacement: "framed imagery plates interleaved with text",
        typographicHierarchy: "high-contrast serif display paired with neo-grotesque body",
        componentComposition: "hairline ruled bands and borderless editorial cards",
        responsiveBehavior: "collapses to single column vertical stack on mobile",
        interactionArchitecture: "direct links with hover plate reveals",
        motionPhilosophy: "subtle micro-interactions on hover and focus",
      },
    },
    {
      id: `${prefix}-workbench`,
      name: "Operational Workbench",
      summary: "Dense multi-pane shell with keyboard command palette and tabular telemetry",
      creativeRationale: "Optimizes scanning speed and high-frequency actions.",
      structuralProfile: {
        primaryLayoutStrategy: "multi-pane app shell with resizable inspector panel",
        sectionSequencing: "kpi strip -> filter bar -> live data table -> detail drawer",
        informationHierarchy: "compact tabular numerals with status pills and metrics",
        navigationStrategy: "left sidebar navigation with command palette quick switcher",
        mediaPlacement: "data visualization sparklines and compact inline charts",
        typographicHierarchy: "geometric sans headers with monospace data tables",
        componentComposition: "dense tabular rows, split toolbar, and slide-over drawers",
        responsiveBehavior: "collapsible panels and drawer on mobile with priority-plus table",
        interactionArchitecture: "keyboard shortcuts, multi-select bulk actions, inline editing",
        motionPhilosophy: "zero motion instant state changes",
      },
    },
    {
      id: `${prefix}-pavilion`,
      name: "Immersive Pavilion",
      summary: "Full-bleed visual chapters with horizontal filmstrip navigation",
      creativeRationale: "Highlights photography and brand storytelling at viewport scale.",
      structuralProfile: {
        primaryLayoutStrategy: "full-bleed horizontal scroll filmstrip with chapter markers",
        sectionSequencing: "ambient opening -> spatial chapters -> visual archive -> credits",
        informationHierarchy: "visual-first full viewport scenes with floating chapter numbers",
        navigationStrategy: "minimal floating pill nav with chapter scrubber",
        mediaPlacement: "immersive hero media and edge-to-edge photography",
        typographicHierarchy: "oversized display numerals paired with wide-tracked captions",
        componentComposition: "floating translucent HUD pills and full-viewport slides",
        responsiveBehavior: "touch swipe chapters with bottom tab bar on mobile",
        interactionArchitecture: "scroll-linked chapter scrubbing and drag gallery",
        motionPhilosophy: "scroll-driven choreographed reveals with parallax depth",
      },
    },
  ];
}

function makeFixtureProject(prefix, { withExistingCode = false } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `ff-alpha3-wf-${prefix}-`));
  if (withExistingCode) {
    fs.mkdirSync(path.join(dir, "src"), { recursive: true });
    fs.writeFileSync(
      path.join(dir, "package.json"),
      JSON.stringify({ name: `${prefix}-app`, version: "1.0.0", dependencies: { react: "^18.2.0" } }, null, 2),
      "utf8",
    );
    fs.writeFileSync(
      path.join(dir, "src/tokens.css"),
      `:root {\n  --brand-primary: #0f766e;\n  --surface-0: #f8fafc;\n  --text-main: #0f172a;\n}\n`,
      "utf8",
    );
    fs.writeFileSync(
      path.join(dir, "src/App.jsx"),
      `export function App() { return <main><h1>${prefix}</h1></main>; }\n`,
      "utf8",
    );
  }
  return dir;
}

function buildScenarioManifest({
  name,
  domain,
  productType,
  primaryRegister,
  explorationScope,
  budgetMode = "standard",
  tightBudgetReason = null,
  seedHex,
  preserveExisting = false,
  existingBrandColors = [],
  baseDimensions,
  routeOverrides,
  concepts,
  selectedConceptId,
  selectedReferences,
}) {
  const rejectedDirections = concepts
    .filter((c) => c.id !== selectedConceptId)
    .map((c) => ({ conceptId: c.id, reason: `Less aligned with ${name} primary goals.` }));

  const manifest = {
    schemaVersion: "1.0.0",
    projectIdentity: { name, domain, productType, primaryRegister },
    explorationScope,
    budgetMode,
    brandSpine: {
      identity: `${name} — Purpose-built digital experience`,
      audience: "Primary product users and decision makers",
      attributes: ["distinctive", "legible", "accessible"],
      creativeConcept: `Structured visual thesis tailored for ${name}`,
      visualPrinciples: ["Clarity through spatial hierarchy", "WCAG 2.2 AA contrast on all surfaces"],
      typography: { display: "Instrument Serif", body: "Inter", mono: "JetBrains Mono" },
      color: {
        strategy: "OKLCH neutral surface hierarchy with contrast-tuned accent",
        primary: seedHex,
        neutral: "#f8fafc",
        preserveExisting,
        existingBrandColors,
      },
      geometry: "crisp 4px corners with hairline borders",
      imagery: "authentic domain photography and crisp UI captures",
      motion: "purposeful transitions honoring prefers-reduced-motion",
    },
    baseDimensions,
    candidateConcepts: concepts,
    selectedConceptId,
    selectionRationale: `Selected ${selectedConceptId} as the strongest fit for ${name}.`,
    rejectedDirections,
    selectedReferences,
    preservationConstraints: preserveExisting ? ["preserve-visual-tokens"] : [],
    verificationIntentions: ["Verify WCAG 2.2 AA contrast across light and dark modes"],
  };
  if (tightBudgetReason) manifest.tightBudgetReason = tightBudgetReason;
  if (routeOverrides) manifest.routeOverrides = routeOverrides;
  return manifest;
}

describe("Formforge v6.0.0-alpha.3 end-to-end creative workflow across 5 scenarios", () => {
  it("Scenario 1: Greenfield marketing website (route -> discover -> diverge -> compose -> tokens generate/verify -> direction validate)", (t) => {
    const dir = makeFixtureProject("s1-marketing");
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

    // 1. Route
    const routed = runFf(["route", "--intent", "Build a brand new SaaS product landing page with pricing", "--project", dir], dir);
    assert.equal(routed.status, 0);
    const routeData = resolvePayload(routed.env, dir);
    assert.equal(routeData.primaryIntent, "build");
    assert.ok(routeData.recommendedCommands.includes("ff direction compose"));

    // 2. Discover
    const disc = runFf(["discover", "search", "--query", "editorial hero composition", "--project", dir], dir);
    assert.equal(disc.status, 0);
    const discData = resolvePayload(disc.env, dir);
    assert.ok(discData.results.length > 0);

    // 3. Direction diverge + compose
    const concepts = makeThreeConcepts("mkt");
    const manifest = buildScenarioManifest({
      name: "Helios Cloud",
      domain: "b2b-saas",
      productType: "Marketing Website",
      primaryRegister: "product-led",
      explorationScope: "greenfield",
      seedHex: "#1d4ed8",
      baseDimensions: {
        density: "balanced",
        editorialCharacter: "high",
        immersion: "functional",
        expressiveness: "editorial",
        operationalEfficiency: "standard",
        geometryRegime: "crisp",
        mediaProminence: "balanced",
        motionIntensity: "tier-1",
      },
      concepts,
      selectedConceptId: "mkt-editorial",
      selectedReferences: [
        { id: discData.results[0].id, title: discData.results[0].title, purpose: "DESIGN_PRINCIPLE", status: "ADAPTATION_PLANNED" },
      ],
    });
    const inputPath = path.join(dir, "direction-input.json");
    fs.writeFileSync(inputPath, JSON.stringify(manifest, null, 2), "utf8");

    const div = runFf(["direction", "diverge", "--input", inputPath, "--project", dir], dir);
    assert.equal(div.status, 0);
    assert.equal(div.env.data.status, "PASS");

    const comp = runFf(["direction", "compose", "--input", inputPath, "--project", dir], dir);
    assert.equal(comp.status, 0);
    const manifestPath = path.join(dir, ".formforge/design-direction.json");
    assert.equal(fs.existsSync(manifestPath), true);

    // 4. Tokens generate + verify
    const gen = runFf(["tokens", "generate", "--seed", "#1d4ed8", "--direction", manifestPath, "--project", dir], dir);
    assert.equal(gen.status, 0);
    const dtcgPath = path.join(dir, ".formforge/generated-tokens/tokens.dtcg.json");
    assert.equal(fs.existsSync(dtcgPath), true);

    const ver = runFf(["tokens", "verify", "--input", dtcgPath, "--project", dir], dir);
    assert.equal(ver.status, 0);
    assert.equal(resolvePayload(ver.env, dir).ok, true);

    // 5. Validate composed manifest
    const val = runFf(["direction", "validate", "--input", manifestPath, "--project", dir], dir);
    assert.equal(val.status, 0);
    assert.equal(val.env.data.valid, true);
  });

  it("Scenario 2: Existing dashboard redesign with brand color preservation (route -> extract -> discover -> diverge -> compose -> tokens --preserve-brand -> verify)", (t) => {
    const dir = makeFixtureProject("s2-dashboard", { withExistingCode: true });
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

    const routed = runFf(["route", "--intent", "Full visual overhaul of our existing operations dashboard while preserving brand colors", "--project", dir], dir);
    assert.equal(routed.status, 0);
    const routeData = resolvePayload(routed.env, dir);
    assert.equal(routeData.primaryIntent, "redesign");
    assert.ok(routeData.recommendedCommands.includes("ff extract"));

    const ext = runFf(["extract", "--project", dir], dir);
    assert.equal(ext.status, 0);
    assert.equal(fs.existsSync(path.join(dir, ".formforge/extracted-design/DESIGN.md")), true);

    const disc = runFf(["discover", "search", "--query", "dense operational workspace", "--project", dir], dir);
    assert.equal(disc.status, 0);

    const concepts = makeThreeConcepts("ops");
    const manifest = buildScenarioManifest({
      name: "PulseOps Console",
      domain: "observability",
      productType: "Operations Dashboard",
      primaryRegister: "operational",
      explorationScope: "major-redesign",
      seedHex: "#0f766e",
      preserveExisting: true,
      existingBrandColors: ["#0f766e"],
      baseDimensions: {
        density: "dense",
        editorialCharacter: "low",
        immersion: "functional",
        expressiveness: "restrained",
        operationalEfficiency: "mission-critical",
        geometryRegime: "sharp",
        mediaProminence: "text-first",
        motionIntensity: "tier-0",
      },
      concepts,
      selectedConceptId: "ops-workbench",
      selectedReferences: [],
    });
    const inputPath = path.join(dir, "direction-input.json");
    fs.writeFileSync(inputPath, JSON.stringify(manifest, null, 2), "utf8");

    assert.equal(runFf(["direction", "diverge", "--input", inputPath, "--project", dir], dir).status, 0);
    assert.equal(runFf(["direction", "compose", "--input", inputPath, "--project", dir], dir).status, 0);

    const gen = runFf(["tokens", "generate", "--seed", "#0f766e", "--preserve-brand", "--theme", "light", "--project", dir], dir);
    assert.equal(gen.status, 0);
    const dtcgPath = path.join(dir, ".formforge/generated-tokens/tokens.dtcg.json");
    assert.equal(runFf(["tokens", "verify", "--input", dtcgPath, "--project", dir], dir).status, 0);
    assert.equal(runFf(["direction", "validate", "--input", path.join(dir, ".formforge/design-direction.json"), "--project", dir], dir).status, 0);
  });

  it("Scenario 3: Hybrid ecommerce + editorial website with routeOverrides", (t) => {
    const dir = makeFixtureProject("s3-hybrid");
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

    const routed = runFf(["route", "--intent", "Build a storefront with editorial lookbook stories and product checkout", "--project", dir], dir);
    assert.equal(routed.status, 0);

    const concepts = makeThreeConcepts("hyb");
    const manifest = buildScenarioManifest({
      name: "Atelier Goods",
      domain: "commerce-editorial",
      productType: "Hybrid Storefront",
      primaryRegister: "editorial",
      explorationScope: "greenfield",
      seedHex: "#9a3412",
      baseDimensions: {
        density: "balanced",
        editorialCharacter: "high",
        immersion: "atmospheric",
        expressiveness: "editorial",
        operationalEfficiency: "standard",
        geometryRegime: "soft",
        mediaProminence: "media-first",
        motionIntensity: "tier-2",
      },
      routeOverrides: {
        "/checkout": {
          density: "dense",
          editorialCharacter: "low",
          immersion: "functional",
          operationalEfficiency: "mission-critical",
          motionIntensity: "tier-0",
        },
      },
      concepts,
      selectedConceptId: "hyb-editorial",
      selectedReferences: [],
    });
    const inputPath = path.join(dir, "direction-input.json");
    fs.writeFileSync(inputPath, JSON.stringify(manifest, null, 2), "utf8");

    const comp = runFf(["direction", "compose", "--input", inputPath, "--project", dir], dir);
    assert.equal(comp.status, 0);

    const val = runFf(["direction", "validate", "--input", path.join(dir, ".formforge/design-direction.json"), "--project", dir], dir);
    assert.equal(val.status, 0);
    assert.ok(val.env.data.surfacesResolved.includes("/checkout"));

    const gen = runFf(["tokens", "generate", "--seed", "#9a3412", "--project", dir], dir);
    assert.equal(gen.status, 0);
    assert.equal(runFf(["tokens", "verify", "--input", path.join(dir, ".formforge/generated-tokens/tokens.dtcg.json"), "--project", dir], dir).status, 0);
  });

  it("Scenario 4: Photography portfolio (expressive showcase with media-first direction)", (t) => {
    const dir = makeFixtureProject("s4-portfolio");
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

    const routed = runFf(["route", "--intent", "Design and build an art-directed photography portfolio showcase", "--project", dir], dir);
    assert.equal(routed.status, 0);
    const routeData = resolvePayload(routed.env, dir);
    assert.equal(routeData.registers.primary, "expressive-showcase");

    const disc = runFf(["discover", "search", "--query", "media led storytelling layered imagery", "--project", dir], dir);
    assert.equal(disc.status, 0);

    const concepts = makeThreeConcepts("photo");
    const manifest = buildScenarioManifest({
      name: "Lumen Archive",
      domain: "photography",
      productType: "Portfolio Showcase",
      primaryRegister: "immersive",
      explorationScope: "greenfield",
      seedHex: "#334155",
      baseDimensions: {
        density: "airy",
        editorialCharacter: "high",
        immersion: "cinematic",
        expressiveness: "experimental",
        operationalEfficiency: "low",
        geometryRegime: "sharp",
        mediaProminence: "media-first",
        motionIntensity: "tier-3",
      },
      concepts,
      selectedConceptId: "photo-pavilion",
      selectedReferences: [],
    });
    const inputPath = path.join(dir, "direction-input.json");
    fs.writeFileSync(inputPath, JSON.stringify(manifest, null, 2), "utf8");

    assert.equal(runFf(["direction", "diverge", "--input", inputPath, "--project", dir], dir).status, 0);
    assert.equal(runFf(["direction", "compose", "--input", inputPath, "--project", dir], dir).status, 0);
    assert.equal(runFf(["tokens", "generate", "--seed", "#334155", "--project", dir], dir).status, 0);
    assert.equal(runFf(["tokens", "verify", "--input", path.join(dir, ".formforge/generated-tokens/tokens.dtcg.json"), "--project", dir], dir).status, 0);
    assert.equal(runFf(["direction", "validate", "--input", path.join(dir, ".formforge/design-direction.json"), "--project", dir], dir).status, 0);
  });

  it("Scenario 5: Existing component refinement (incremental scope bypasses 3-concept requirement cleanly)", (t) => {
    const dir = makeFixtureProject("s5-refine", { withExistingCode: true });
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

    const routed = runFf(["route", "--intent", "Fix the broken mobile navbar overflow without redesigning", "--project", dir], dir);
    assert.equal(routed.status, 0);
    const routeData = resolvePayload(routed.env, dir);
    assert.equal(routeData.primaryIntent, "refine");
    assert.equal(routeData.scope.id, "bugfix");
    assert.deepEqual(routeData.recommendedCommands, ["ff extract"]);

    const ext = runFf(["extract", "--project", dir], dir);
    assert.equal(ext.status, 0);

    // Verify bugfix scope bypasses divergence requirement when invoked
    const minimalInput = path.join(dir, "bugfix-diverge.json");
    fs.writeFileSync(minimalInput, JSON.stringify({ scope: "bugfix", candidates: [] }), "utf8");
    const div = runFf(["direction", "diverge", "--input", minimalInput, "--scope", "bugfix", "--project", dir], dir);
    assert.equal(div.status, 0);
    assert.equal(div.env.data.status, "BYPASSED");
  });
});
