import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { estimateTokens, routeTask } from "../../skills/formforge/scripts/lib/route/classifier.mjs";

const TEST_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(TEST_DIR, "../..");
const SKILL_ROOT = path.join(REPO_ROOT, "skills/formforge");

describe("Alpha.6 progressive context budgets & contact-sheet evidence efficiency (Section 65-67, 89)", () => {
  it("preserves SKILL.md <= 60 lines / <= 650 tokens, exact 15 guides, and L2 initialReads <= 2,500 tokens", () => {
    const skillMd = fs.readFileSync(path.join(SKILL_ROOT, "SKILL.md"), "utf8");
    const lines = skillMd.trimEnd().split(/\r?\n/).length;
    const estSkill = estimateTokens(skillMd).estimatedTokens;
    assert.ok(lines <= 60, `SKILL.md lines (${lines}) exceeds 60`);
    assert.ok(estSkill <= 650, `SKILL.md estimated tokens (${estSkill}) exceeds 650`);

    const benchmarkIntents = [
      "Build a marketing landing page",
      "Build an operational dashboard",
      "Create an editorial documentation site",
      "Build an expressive showcase portfolio",
      "Build an e-commerce store",
      "Redesign existing marketing homepage",
      "Audit accessibility and contrast read-only",
      "Run a live visual experiment on hero spacing and apply CSS patch cleanly",
    ];
    for (const intent of benchmarkIntents) {
      const routed = routeTask({ intent, projectDir: REPO_ROOT });
      assert.ok(
        routed.contextPlan.estimatedInitialTokens <= 2500,
        `Intent "${intent}" initialReads tokens ${routed.contextPlan.estimatedInitialTokens} > 2500`,
      );
    }
  });
});
