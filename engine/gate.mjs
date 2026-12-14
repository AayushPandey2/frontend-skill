import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { verify, randomUUID } from "node:crypto";
import { root, read, write, hash, digest, limits, policy } from "./core.mjs";
import { plan } from "./select.mjs";
import { artifacts } from "./artifacts.mjs";
import { audit, checkPlan } from "./audit.mjs";
export function binding(p) {
  return {
    brief: hash(read(p + "/brief.json")),
    source: digest(p + "/src"),
    built: digest(p + "/dist"),
    plans: digest(p + "/plan"),
    catalog: digest(root + "/catalog"),
    policy: hash([policy, digest(root + "/policy")]),
    engine: hash([
      digest(root + "/engine"),
      digest(root + "/kit"),
      hash(fs.readFileSync(root + "/scripts/evaluate-deny-policy.py")),
    ]),
  };
}
export function reviewValid(review, key, seal) {
  const { signature, ...body } = review;
  if (
    !key ||
    body.seal !== seal ||
    body.mode !== "INDEPENDENT" ||
    !body.assessor ||
    body.assessor === body.builder ||
    !body.builder ||
    !body.evidence?.length ||
    !signature
  )
    return false;
  if (
    !verify(
      null,
      Buffer.from(JSON.stringify(body)),
      key,
      Buffer.from(signature, "base64"),
    )
  )
    return false;
  const scores = Object.entries(policy.rubric).map(([k, max]) => {
    const v = body.scores?.[k];
    return Number.isFinite(v) && v >= 0 && v <= max ? v : NaN;
  });
  return (
    scores.reduce((s, x) => s + x, 0) >= limits.min_site_score &&
    body.approved === true
  );
}
export async function run(project, cmd) {
  const dir = project + "/.formforge",
    stateFile = dir + "/state.json";
  const state = fs.existsSync(stateFile)
    ? read(stateFile)
    : { round: 0, history: [] };
  function move(name, reason) {
    state.state = name;
    state.reason = reason;
    state.history.push({ name, reason, date: new Date().toISOString() });
    write(stateFile + ".tmp", state);
    fs.renameSync(stateFile + ".tmp", stateFile);
    return {
      state: name,
      reason,
      round: state.round,
      evidence: state.run,
      seal: state.seal,
    };
  }
  try {
    if (!state.state) move("NEW");
    if (cmd === "prepare") {
      const input = read(project + "/brief.json");
      const p = plan(input);
      if (state.frozen && state.frozen !== hash(input))
        return move(
          "BLOCKED",
          "Brief changed. Start a new project to preserve earlier requirements.",
        );
      state.frozen = hash(input);
      state.seal = null;
      move("PLANNED");
      for (const [file, data] of Object.entries(artifacts(p)))
        write(project + "/plan/" + file, data);
      if (p.escalation.length) return move("BLOCKED", p.escalation);
      move("SELECTED");
      return move("IMPLEMENTING");
    }
    const inputs = binding(project);
    if (state.frozen && state.frozen !== inputs.brief)
      return move("BLOCKED", "Frozen brief changed");
    if (cmd === "audit") {
      if (state.round >= limits.default_max_site_rounds)
        return move("REJECTED", "Repair limit reached");
      if (!state.frozen) return move("BLOCKED", "Prepare project before audit");
      if (
        !checkPlan(
          project + "/plan",
          artifacts(plan(read(project + "/brief.json"))),
        )
      )
        return move("REJECTED", "Plan mismatch");
      if (state.round) move("REPAIRING");
      state.round++;
      state.run = dir + "/" + randomUUID();
      state.inputs = inputs;
      state.seal = null;
      move("READY_FOR_AUDIT");
      move("AUDITING");
      await audit(project, state.run);
      state.seal = hash([inputs, digest(state.run)]);
    }
    if (
      !state.seal ||
      state.seal !== hash([binding(project), digest(state.run)])
    )
      return move("BLOCKED", "Missing or stale evidence");
    const rows = read(state.run + "/report.json");
    const expected = new Set();
    for (const route of read(project + "/brief.json").routes || [])
      for (const width of limits.viewport_widths_css_px)
        for (const rule of Object.values(read("policy/registry.json")))
          expected.add(JSON.stringify([route.path, width, rule.id]));
    if (
      !rows.length ||
      rows.length !== expected.size ||
      !rows.every(
        (r) =>
          expected.delete(JSON.stringify([r.route, r.viewport, r.rule])) &&
          policy.evaluation.result_statuses.includes(r.result) &&
          fs.existsSync(r.evidence) &&
          (r.result !== "NOT_APPLICABLE" || r.observed?.reason),
      )
    )
      return move("BLOCKED", "Invalid or incomplete report");
    const failures = rows.filter((r) => r.result === "FAIL");
    if (failures.length)
      return move("REJECTED", [...new Set(failures.map((r) => r.inspector))]);
    if (
      rows.some(
        (r) =>
          r.result === "BLOCKED" &&
          !["originality", "coherence"].includes(r.inspector),
      )
    )
      return move("BLOCKED", "Incomplete checks");
    const reviewFile = dir + "/review.json",
      key = process.env.FORMFORGE_REVIEW_KEY;
    if (!key || !fs.existsSync(reviewFile))
      return move("BLOCKED", "Independent signed review required");
    const review = read(reviewFile);
    if (
      !reviewValid(review, fs.readFileSync(key), state.seal) ||
      !rows.every((r) => review.evidence.includes(r.evidence))
    )
      return move("REJECTED", "Invalid review");
    state.review = hash(review);
    const legacy = project + "/legacy";
    if (!fs.existsSync(legacy + "/audit-workspace") || !review.legacyHash)
      return move("BLOCKED", "Legacy policy evidence required");
    const runDir = fs.mkdtempSync(dir + "/legacy-");
    fs.cpSync(project + "/dist", runDir, { recursive: true });
    for (const entry of fs.readdirSync(legacy)) {
      if (fs.existsSync(runDir + "/" + entry))
        return move("REJECTED", "Legacy files overlap built output");
      fs.cpSync(legacy + "/" + entry, runDir + "/" + entry, {
        recursive: true,
      });
    }
    if (review.legacyHash !== digest(legacy))
      return move("BLOCKED", "Legacy evidence changed");
    for (const script of [
      "audit-generation",
      "verify-usage",
      "evaluate-deny-policy.py",
    ]) {
      const validation = spawnSync(
        "python3",
        [root + "/scripts/" + script, runDir],
        { encoding: "utf8" },
      );
      write(
        runDir + "/" + script + ".log",
        String(validation.stdout) + String(validation.stderr),
      );
      if (validation.status !== 0) return move("REJECTED", script + " failed");
    }
    const legacyReport = read(runDir + "/audit-workspace/deny-results.json");
    if (
      !policy.rules.every((rule) =>
        legacyReport.results.some(
          (r) =>
            r.rule_id === rule.id &&
            ["PASS", "NOT_APPLICABLE"].includes(r.status),
        ),
      )
    )
      return move("BLOCKED", "Incomplete legacy policy report");
    return move("ACCEPTED", "Signed site review and machine evidence");
  } catch (e) {
    return move("BLOCKED", String(e));
  }
}
