import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { spawnSync } from "node:child_process";

import { SKILL_ROOT } from "../../skills/formforge/scripts/lib/core/paths.mjs";
import { EXIT_CODES } from "../../skills/formforge/scripts/lib/core/errors.mjs";
import { loadValidatedRouting, listAllAliases } from "../../skills/formforge/scripts/lib/routing/registry.mjs";
import { resolveRoute } from "../../skills/formforge/scripts/lib/routing/resolve.mjs";

test("every alias in routing.json resolves cleanly and uniquely", () => {
  const { routing, aliasToCommand } = loadValidatedRouting();
  const aliases = listAllAliases();
  assert.ok(aliases.length >= 25);

  for (const alias of aliases) {
    const cmd = aliasToCommand.get(alias);
    const res = resolveRoute(`/formforge ${alias} architectural portfolio`);
    assert.equal(res.commandId, cmd.id);
    assert.equal(res.workflow, cmd.workflow);
    assert.equal(res.explicitVerb, true);
    assert.ok(res.contextLoad.withinBudget, `${alias} exceeded context budget: ${res.contextLoad.estimatedTokens}`);
  }
  assert.equal(Object.keys(routing.roadmaps).length, 7);
});

test("natural-language intent separates domain from experience archetype", () => {
  const res = resolveRoute("Build a telemetry dashboard for distributed AI infrastructure");
  assert.equal(res.commandId, "build");
  assert.equal(res.roadmap, "application");
  assert.ok(res.domains.includes("ai"));
  assert.ok(res.domains.includes("operations"));

  const doc = resolveRoute("Create developer API documentation for an SDK");
  assert.equal(doc.roadmap, "documentation");
  assert.ok(doc.domains.includes("devtools") || doc.domains.includes("documentation"));

  const audit = resolveRoute("/formforge audit my site");
  assert.equal(audit.commandId, "audit");
  assert.equal(audit.roadmap, null);
  assert.deepEqual(audit.allowedWrites, ["project-formforge-workspace"]);
});

test("unknown /formforge verbs fail safely with typed exit code 2", () => {
  assert.throws(() => resolveRoute("/formforge nonexistent-verb"), /Unknown \/formforge command/);

  const r = spawnSync(
    process.execPath,
    [path.join(SKILL_ROOT, "scripts/formforge.mjs"), "route", "--intent", "/formforge bogus", "--json"],
    { encoding: "utf8" },
  );
  assert.equal(r.status, EXIT_CODES.BAD_ARGS);
  const errPayload = JSON.parse(r.stderr);
  assert.equal(errPayload.ok, false);
  assert.equal(errPayload.code, "BAD_ARGS");
});
