import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";

import { SKILL_ROOT } from "../../skills/formforge/scripts/lib/core/paths.mjs";
import { generateContourSvg, sanitizeSvg } from "../../skills/formforge/scripts/lib/procedural/svg.mjs";
import { generateDataArtwork } from "../../skills/formforge/scripts/lib/procedural/artwork.mjs";
import { validateSourceRecord } from "../../skills/formforge/scripts/lib/research/sources.mjs";

const CLI = path.join(SKILL_ROOT, "scripts/formforge.mjs");

test("procedural generators are deterministic by seed and sanitize dangerous SVG", () => {
  const c1 = generateContourSvg({ seed: "alpha-1", title: "Contours" });
  const c2 = generateContourSvg({ seed: "alpha-1", title: "Contours" });
  const c3 = generateContourSvg({ seed: "beta-2", title: "Contours" });
  assert.equal(c1.svg, c2.svg);
  assert.notEqual(c1.svg, c3.svg);
  assert.ok(c1.svg.includes("<title>Contours</title>"));

  const clean = sanitizeSvg('<svg onload="alert(1)"><script>evil()</script><a href="javascript:x()"><path d="M0 0"/></a></svg>');
  assert.ok(!clean.includes("<script>") && !clean.includes("onload") && !clean.includes("javascript:"));

  const chart = generateDataArtwork({ series: [{ label: "A", value: 10 }, { label: "B", value: 25 }], syntheticFixture: true });
  assert.equal(chart.syntheticFixture, true);
  assert.equal(chart.dataPointCount, 2);
});

test("research sources quarantine unknown licenses", () => {
  const q = validateSourceRecord({ id: "s1", url: "https://example.com", accessDate: "2026-12-14", license: "Proprietary", transferredMechanism: "none" });
  assert.equal(q.validationStatus, "quarantined");
});

test("CLI research ingest validates source record cleanly", (t) => {
  const d = mkdtempSync(path.join(tmpdir(), "ff-m07-"));
  t.after(() => rmSync(d, { recursive: true, force: true }));
  const rec = path.join(d, "src.json");
  fs.writeFileSync(rec, JSON.stringify({ id: "lucide-test", url: "https://lucide.dev", accessDate: "2026-12-14", license: "ISC", transferredMechanism: "24x24 icons" }));
  const r = spawnSync(process.execPath, [CLI, "research", "ingest", "--source-record", rec, "--json"], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(JSON.parse(r.stdout).validationStatus, "accepted");
});
