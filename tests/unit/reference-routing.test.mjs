import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { estimateTokens, routeTask } from "../../skills/formforge/scripts/lib/route/classifier.mjs";

const TEST_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(TEST_DIR, "../..");
const SKILL_ROOT = path.join(REPO_ROOT, "skills/formforge");
const REFS_ROOT = path.join(SKILL_ROOT, "references");

const CANONICAL_15 = [
  "references/INDEX.md",
  "references/registers/persuasive-marketing.md",
  "references/registers/operational-dense.md",
  "references/registers/editorial-read.md",
  "references/registers/expressive-showcase.md",
  "references/registers/transactional-commerce.md",
  "references/craft/visual-system.md",
  "references/craft/interaction-motion.md",
  "references/craft/engineering-quality.md",
  "references/workflows/build.md",
  "references/workflows/redesign.md",
  "references/workflows/refine-verbs.md",
  "references/workflows/audit.md",
  "references/runtime/runtime-contract.md",
  "references/runtime/builder-critic.md",
];

function listMarkdownRelative(dir, baseDir) {
  const out = [];
  for (const name of fs.readdirSync(dir).sort()) {
    const full = path.join(dir, name);
    const st = fs.statSync(full);
    if (st.isDirectory()) {
      out.push(...listMarkdownRelative(full, baseDir));
    } else if (st.isFile() && name.endsWith(".md")) {
      out.push(path.relative(baseDir, full).split(path.sep).join("/"));
    }
  }
  return out;
}

describe("Reference consolidation & progressive routing integrity (alpha.2)", () => {
  it("contains exactly the 15 canonical Markdown guides and zero legacy directories", () => {
    const actual = listMarkdownRelative(REFS_ROOT, SKILL_ROOT);
    assert.deepEqual(actual, [...CANONICAL_15].sort());
    for (const legacyDir of ["commands", "roadmaps", "roles"]) {
      assert.equal(fs.existsSync(path.join(REFS_ROOT, legacyDir)), false, `Legacy dir still exists: ${legacyDir}`);
    }
  });

  it("enforces lightweight SKILL.md frontmatter, <= 60 lines, and <= 650 estimated tokens", () => {
    const skillText = fs.readFileSync(path.join(SKILL_ROOT, "SKILL.md"), "utf8");
    const lines = skillText.trimEnd().split(/\r?\n/);
    assert.ok(lines.length <= 60, `SKILL.md has ${lines.length} lines (max 60)`);
    assert.match(skillText, /^---\n[\s\S]*?name:\s*formforge\b/);
    assert.match(skillText, /version:\s*"6\.0\.0-alpha\.4"/);
    assert.match(skillText, /compatibility:\s*Node\.js >=18\.18\.0/);
    const est = estimateTokens(skillText).estimatedTokens;
    assert.ok(est <= 650, `SKILL.md estimated tokens ${est} exceeds 650`);
  });

  it("includes all 6 canonical refine verbs in references/workflows/refine-verbs.md", () => {
    const text = fs.readFileSync(path.join(SKILL_ROOT, "references/workflows/refine-verbs.md"), "utf8");
    for (const verb of ["bolder", "quieter", "distill", "harden", "clarify", "adapt"]) {
      assert.match(text, new RegExp(`\\b${verb}\\b`, "i"), `refine-verbs.md missing verb "${verb}"`);
    }
  });

  it("ensures all routing.json references exist and routeTask() stays within <= 2,500 L2 tokens", () => {
    const routing = JSON.parse(fs.readFileSync(path.join(SKILL_ROOT, "assets/policy/routing.json"), "utf8"));
    const canonicalSet = new Set(CANONICAL_15);
    assert.deepEqual([...routing.canonicalReferences].sort(), [...CANONICAL_15].sort());

    const sampleIntents = [
      "Build a premium SaaS landing page from scratch",
      "Build an operational telemetry dashboard with dense data tables",
      "Create an API documentation site with long-form guides",
      "Build an art-directed creative studio portfolio showcase",
      "Build an e-commerce storefront product page and checkout",
      "Redesign our existing SaaS pricing page while keeping application logic",
      "Fix the broken mobile navigation overflow and harden accessibility",
      "Build a reusable accessible combobox component",
      "Audit the existing dashboard for WCAG 2.2 AA contrast issues without modifying source files",
    ];

    for (const intent of sampleIntents) {
      const routed = routeTask({ intent, projectDir: REPO_ROOT });
      const { initialReads, conditionalReads, estimatedInitialTokens } = routed.contextPlan;
      assert.ok(initialReads.length >= 1, `Expected initialReads for "${intent}"`);
      for (const item of [...initialReads, ...conditionalReads]) {
        const ref = typeof item === "string" ? item : item?.path;
        assert.equal(canonicalSet.has(ref), true, `Non-canonical reference returned: ${ref}`);
        assert.equal(fs.existsSync(path.join(SKILL_ROOT, ref)), true, `Returned reference missing on disk: ${ref}`);
      }
      assert.ok(
        estimatedInitialTokens <= 2500,
        `L2 initialReads exceeded 2,500 tokens (${estimatedInitialTokens}) for "${intent}"`,
      );
    }
  });
});
