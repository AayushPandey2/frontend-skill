import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { limits, write, hash, read } from "../engine/core.mjs";
import { catalog, invalid } from "../engine/catalog.mjs";
import { plan } from "../engine/select.mjs";
import { media } from "../engine/media.mjs";
import { next } from "../engine/improve.mjs";
import { artifacts } from "../engine/artifacts.mjs";
import { tasks, checkPlan } from "../engine/audit.mjs";
import { run, reviewValid } from "../engine/gate.mjs";
import { session } from "../engine/browser.mjs";
import { snapshot } from "../engine/inspectors/dom.mjs";
const items = catalog(),
  brief = "Architecture portfolio for designers. View plan.";
const dir = (t) => {
  const d = mkdtempSync(tmpdir() + "/ff-test-");
  t.after(() => rmSync(d, { recursive: true, force: true }));
  return d;
};
test("schema and coverage", () => {
  assert.ok(items.length > 0);
  for (const item of items) assert.deepEqual(invalid(item), [], item.id);
  assert.ok(invalid({ ...items[0], license: null }).includes("license"));
  assert.equal(limits.eligible_verified_reference_coverage, 1);
});
test("mixed domains and structural alternatives", () => {
  const p = plan(brief, items);
  assert.deepEqual(p.brief.domains, ["architecture", "portfolio"]);
  assert.ok(new Set(p.ideas.map((x) => x.layout)).size >= 3);
  assert.equal(
    p.evaluations.buttons.length,
    items.filter((x) => x.family === "buttons").length,
  );
  assert.deepEqual(p.selected, plan(brief, [...items].reverse()).selected);
  assert.equal(Object.keys(p.evaluations.buttons[0].dims).length, 12);
});
test("hard filters precede ranking", () => {
  const p = plan({ brief, states: { buttons: ["impossible"] } }, items);
  assert.ok(p.escalation.includes("buttons"));
  assert.ok(p.evaluations.buttons.every((x) => x.fail.includes("states")));
  assert.ok(plan({ brief, framework: "unknown" }, items).selected.length === 0);
  assert.ok(
    plan(
      brief,
      items.map((x) => ({ ...x, license: "unknown" })),
    ).escalation.includes("buttons"),
  );
});
test("plan rejects missing candidates, wallpapers and forged scores", (t) => {
  const d = dir(t),
    a = artifacts(plan(brief, items));
  for (const [k, v] of Object.entries(a)) write(d + "/" + k, v);
  assert.ok(checkPlan(d, a));
  for (const file of [
    "wallpaper-plan.json",
    "candidate-evaluations.json",
    "reference-plan.json",
  ]) {
    const f = d + "/" + file;
    unlinkSync(f);
    assert.ok(!checkPlan(d, a));
    write(f, [{ fit_score: 100, hash: "fake" }]);
    assert.ok(!checkPlan(d, a));
    write(f, a[file]);
  }
});
test("empty tasks and unknown benchmark IDs", (t) => {
  assert.throws(
    () => tasks({ routes: [{ path: "/", assertions: [] }] }),
    /empty functional/,
  );
  const d = dir(t);
  write(d + "/tasks.json", { tasks: [{ id: "real", assertions: [] }] });
  for (const id of ["wrong", "real"]) {
    const r = spawnSync(
      process.execPath,
      [
        "scripts/verify-site.mjs",
        d,
        "--task-file",
        d + "/tasks.json",
        "--task-id",
        id,
      ],
      { encoding: "utf8" },
    );
    assert.notEqual(r.status, 0);
    assert.match(
      r.stderr,
      id === "wrong" ? /Invalid task ID/ : /Empty functional assertions/,
    );
  }
});
test("client media takes priority and requires evidence", (t) => {
  const d = dir(t);
  write(d + "/demo", "example");
  const x = {
    file: d + "/demo",
    alt: "detail",
    width: 300,
    height: 150,
    hash: hash("example"),
    source: "brief",
    rightsEvidence: d + "/demo",
    redistributionApproved: true,
    license: "MIT",
  };
  assert.equal(media([x, { ...x, client: true }], {}).winner.client, true);
  assert.equal(media([{ ...x, license: null }], {}).winner, undefined);
});
test("false independence and absent reports block", async (t) => {
  assert.equal(reviewValid({ mode: "INDEPENDENT" }, null, "x"), false);
  assert.equal((await run(dir(t), "gate")).state, "BLOCKED");
});
test("bounded improvement requires fresh regression evidence", () => {
  const trial = {
    cause: "audit",
    hypothesis: "observe change",
    fixture: "probe",
    beforeHash: "a",
    afterHash: "b",
    before: 0,
    after: 1,
  };
  let h = [];
  for (let i = 0; i < limits.stagnant_limit; i++) h = next(h, trial);
  assert.throws(() => next(h, trial), /Stop/);
});
test("logical corners, token inheritance, responsive override and overflow", async (t) => {
  const d = dir(t);
  write(
    d + "/index.html",
    '<style>:root{--corner:0px}article{background:red;border-radius:8px;border-start-end-radius:var(--corner)}@media(min-width:768px){article{--corner:6px}}</style><main><article>Sample</article><div style="width:600px">Wide</div></main>',
  );
  await session(d, async (browser, url) => {
    const page = await browser.newPage();
    await page.goto(url);
    for (const width of limits.viewport_widths_css_px) {
      await page.setViewportSize({ width, height: 800 });
      const s = await page.evaluate(snapshot);
      assert.equal(s.surfaces[0].min, width < 768 ? 0 : 6);
      assert.equal(s.overflow > 0, width < 600);
    }
  });
});
test("source mutation invalidates a previously sealed report", async (t) => {
  const p = dir(t);
  const { binding } = await import("../engine/gate.mjs"),
    { digest } = await import("../engine/core.mjs");
  write(p + "/brief.json", { brief });
  for (const dir of ["src", "dist", "plan", "reports"])
    write(p + "/" + dir + "/x", "v1");
  const state = {
    state: "ACCEPTED",
    round: 1,
    history: [],
    run: p + "/reports",
    seal: hash([binding(p), digest(p + "/reports")]),
  };
  write(p + "/.formforge/state.json", state);
  write(p + "/src/x", "v2");
  const result = await run(p, "gate");
  assert.equal(result.state, "BLOCKED");
  assert.match(result.reason, /stale/);
});
test("signed independent decision binds reviewer, scores and run", async () => {
  const { generateKeyPairSync, sign } = await import("node:crypto");
  const { privateKey, publicKey } = generateKeyPairSync("ed25519");
  const body = {
    mode: "INDEPENDENT",
    assessor: "reviewer",
    builder: "builder",
    approved: true,
    scores: read("skills/formforge/runtime/strict-design-deny-rules.json")
      .rubric,
    evidence: ["record"],
    seal: "run",
  };
  const review = {
    ...body,
    signature: sign(
      null,
      Buffer.from(JSON.stringify(body)),
      privateKey,
    ).toString("base64"),
  };
  assert.equal(reviewValid(review, publicKey, "run"), true);
  assert.equal(reviewValid(review, publicKey, "another"), false);
  assert.equal(
    reviewValid({ ...review, builder: "reviewer" }, publicKey, "run"),
    false,
  );
});
test("legacy motion samples the target and keeps earlier traces", async (t) => {
  const d = dir(t);
  const { auditMotionDir } = await import("../scripts/audit-motion.mjs");
  const item = {
    trigger_selector: "button",
    target_selector: "button",
    trigger_event: "hover",
    motion_class: "gesture",
  };
  write(d + "/audit-workspace/reference-usage.json", { instances: [item] });
  const markup =
    "<style>@media(prefers-reduced-motion:no-preference){i{animation:noise 1s infinite}@keyframes noise{to{opacity:0}}button{transition:transform .3s}}</style><button>Save</button><i>Noise</i>";
  write(d + "/index.html", markup);
  const failed = await auditMotionDir(d);
  assert.equal(failed.instances[0].moved, false);
  write(
    d + "/index.html",
    markup + "<style>button:hover{transform:translateY(3px)}</style>",
  );
  const passed = await auditMotionDir(d);
  assert.equal(passed.instances[0].moved, true);
  assert.notEqual(passed.tracesDir, failed.tracesDir);
  assert.ok(
    (await import("node:fs")).existsSync(
      failed.tracesDir + "/0-motion-mid.png",
    ),
  );
});
test("creative assets enter selection only on request", () => {
  const p = plan({ brief, categories: ["scenes", "moments", "svg"] }, items);
  assert.ok(p.evaluations.scenes.length > 0);
  assert.equal(p.evaluations.svg.length, 15);
  assert.ok(p.selected.some((x) => x.kind === "creative"));
});
test("preparation freezes planned inventory across repairs", async (t) => {
  const p = dir(t);
  const input = {
    brief,
    routes: [
      {
        path: "/",
        assertions: [
          {
            selector: "button",
            reference: "cmp-buttons-animated-cta",
            expect: "Detail",
          },
        ],
      },
    ],
  };
  write(p + "/brief.json", input);
  assert.equal((await run(p, "prepare")).state, "IMPLEMENTING");
  write(p + "/brief.json", { ...input, routes: [] });
  assert.equal((await run(p, "prepare")).state, "BLOCKED");
});
