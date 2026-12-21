import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

import {
  PATCHABILITY_CLASSES,
  exportPatchProposal,
  validatePatchProposal,
} from "../../skills/formforge/scripts/lib/handoff/protect.mjs";
import { SKILL_ROOT } from "../../skills/formforge/scripts/lib/core/paths.mjs";

function makeTempProject(t, prefix = "ff-proposal-") {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.mkdirSync(path.join(dir, "src"), { recursive: true });
  fs.writeFileSync(
    path.join(dir, "src", "tokens.css"),
    ":root {\n  --brand-primary: #2563eb;\n}\n",
  );
  fs.writeFileSync(
    path.join(dir, "src", "layout.css"),
    ".hero {\n  padding-top: 48px;\n}\n",
  );
  return dir;
}

test("exportPatchProposal creates valid proposal with evidence and optional artifact persistence", (t) => {
  const projectDir = makeTempProject(t);

  const proposal = exportPatchProposal({
    projectDir,
    experiment: {
      experimentId: "exp-hero-01",
      siteOrigin: "http://127.0.0.1:4173",
      variants: [
        {
          id: "var-a",
          css: ":root { --brand-primary: #0f766e; }",
        },
      ],
    },
    variantId: "var-a",
    buildIdentity: { commit: "abc1234" },
    testedRevision: "rev-001",
    baselineVerification: { ok: true, issueCount: 0 },
    selectedVariantEvidence: { screenshotPath: ".formforge/evidence/variants/var-a.png" },
    selectionEvidence: { selectionStatus: "SELECTED", selectionRationale: "Improved contrast" },
    writeArtifact: true,
  });

  assert.equal(proposal.patchability, PATCHABILITY_CLASSES.DIRECT_TOKEN);
  assert.equal(proposal.eligibleForAutoApply, true);
  assert.equal(proposal.targets.length, 1);
  assert.match(proposal.targets[0].baseRevisionSha256, /^[a-f0-9]{64}$/);
  assert.deepEqual(proposal.buildIdentity, { commit: "abc1234" });
  assert.equal(proposal.testedRevision, "rev-001");
  assert.ok(proposal.artifactPath && fs.existsSync(proposal.artifactPath));

  const validation = validatePatchProposal(proposal, { projectDir });
  assert.equal(validation.valid, true, JSON.stringify(validation.errors));
});

test("validatePatchProposal enforces baseRevisionSha256, path containment, skill immutability, protection, and CSS safety", (t) => {
  const projectDir = makeTempProject(t);
  const validProposal = exportPatchProposal({
    projectDir,
    experiment: {
      experimentId: "exp-css-02",
      variants: [{ id: "var-b", css: ".hero { padding-top: 64px; }" }],
    },
    variantId: "var-b",
  });

  // 1. Missing baseRevisionSha256
  const noSha = structuredClone(validProposal);
  delete noSha.targets[0].baseRevisionSha256;
  const noShaRes = validatePatchProposal(noSha, { projectDir });
  assert.equal(noShaRes.valid, false);
  assert.ok(noShaRes.errors.some((e) => e.code === "MISSING_BASE_REVISION_SHA256"));

  // 2. Traversal outside project
  const traversal = structuredClone(validProposal);
  traversal.targets[0].path = "../escape.css";
  const travRes = validatePatchProposal(traversal, { projectDir });
  assert.equal(travRes.valid, false);
  assert.ok(travRes.errors.some((e) => e.code === "PATH_OUTSIDE_PROJECT" && e.exitCode === 3));

  // 3. Skill root immutability
  const skillTarget = structuredClone(validProposal);
  skillTarget.targets[0].path = path.join(SKILL_ROOT, "scripts/ff.mjs");
  const skillRes = validatePatchProposal(skillTarget, { projectDir });
  assert.equal(skillRes.valid, false);
  assert.ok(skillRes.errors.some((e) => e.code === "SKILL_IMMUTABILITY_VIOLATION" && e.exitCode === 3));

  // 4. Protected file via userPins / protectedFiles
  const pinRes = validatePatchProposal(validProposal, {
    projectDir,
    protectedFiles: ["src/layout.css"],
  });
  assert.equal(pinRes.valid, false);
  assert.ok(pinRes.errors.some((e) => e.code === "PROTECTED_USER_PIN_OR_RULE"));

  // 5. External hotlink in replacement
  const hotlink = structuredClone(validProposal);
  hotlink.targets[0].edits[0].replacement = "background-image: url(https://evil.example/bg.png);";
  const hotRes = validatePatchProposal(hotlink, { projectDir });
  assert.equal(hotRes.valid, false);
  assert.ok(hotRes.errors.some((e) => e.code === "EXTERNAL_HOTLINK_BLOCKED"));

  // 6. !important override in replacement
  const imp = structuredClone(validProposal);
  imp.targets[0].edits[0].replacement = "padding-top: 64px !important;";
  const impRes = validatePatchProposal(imp, { projectDir });
  assert.equal(impRes.valid, false);
  assert.ok(impRes.errors.some((e) => e.code === "IMPORTANT_OVERRIDE_UNSAFE"));

  // 7. Mixed patchability target inside DIRECT_CSS proposal
  const mixed = structuredClone(validProposal);
  mixed.targets[0].patchability = PATCHABILITY_CLASSES.FRAMEWORK_SOURCE;
  const mixedRes = validatePatchProposal(mixed, { projectDir });
  assert.equal(mixedRes.valid, false);
  assert.ok(mixedRes.errors.some((e) => e.code === "MIXED_PATCHABILITY_CLASS"));
});
