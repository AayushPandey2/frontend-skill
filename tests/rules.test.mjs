import { test } from "node:test";
import assert from "node:assert/strict";
import { read, limits } from "../engine/core.mjs";
import { inspectors, findings } from "../engine/inspectors/rules.mjs";
const registry = read("policy/registry.json");
const good = {
  main: 1,
  headings: ["Install"],
  bodyFont: "Arial",
  fonts: [],
  axe: [],
  surfaces: [{ min: 6 }],
  backgrounds: [["paper"]],
  background: "paper",
  controls: [{ visible: true, ref: "test" }],
  verified: ["test"],
  actions: [{ pass: true, delta: true, interrupted: true }],
  errors: [],
  reduced: 0,
  animations: 0,
  scenes: 0,
  contexts: 0,
  canvas: 0,
  images: [{ ok: true }],
  icons: 1,
  badIcons: [],
  diagrams: 1,
  badDiagrams: [],
  content: "Token rotation for a CLI",
  keyboard: true,
  overflow: 0,
  afterOverflow: 0,
  bytes: 100,
  stress: [0],
  planValid: true,
  credits: true,
  captured: true,
  width: 320,
};
const bad = {
  layout: { main: 0 },
  typography: { fonts: [["broken", "error"]] },
  colors: { axe: [{ id: "color-contrast" }] },
  geometry: { surfaces: [{ min: 0 }] },
  backgrounds: { backgrounds: [] },
  components: { controls: [{ visible: false, ref: "test" }] },
  interactions: { actions: [] },
  motion: { actions: [{ pass: true, delta: false, interrupted: true }] },
  scenes: { scenes: 1 },
  effects: { contexts: limits.max_webgl + 1 },
  media: { images: [{ ok: false }] },
  icons: { badIcons: ["svg"] },
  diagrams: { badDiagrams: ["#graph"] },
  copy: { content: "Trusted by 100,000 users" },
  accessibility: { keyboard: false },
  responsive: { overflow: 1 },
  performance: { bytes: limits.max_bytes + 1 },
  resilience: { stress: [100] },
  originality: {},
  coherence: {},
  provenance: { credits: false },
  screenshots: { captured: false },
  artifacts: { planValid: false },
  policy: { width: 333 },
};
test("registry has exactly one implementation per inspector", () =>
  assert.deepEqual(
    Object.keys(inspectors).sort(),
    Object.keys(registry).sort(),
  ));
for (const [id, mutation] of Object.entries(bad))
  test(id, () => {
    const result = (s) =>
      findings(s, registry).find((x) => x.inspector === id).result;
    const review = ["originality", "coherence"].includes(id);
    assert.equal(
      result(good),
      review
        ? "BLOCKED"
        : ["scenes", "effects"].includes(id)
          ? "NOT_APPLICABLE"
          : "PASS",
    );
    assert.equal(
      result({ ...good, ...mutation }),
      review || id === "scenes" ? "BLOCKED" : "FAIL",
    );
  });
