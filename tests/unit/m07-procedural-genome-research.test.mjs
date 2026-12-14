import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";

import { SKILL_ROOT } from "../../skills/formforge/scripts/lib/core/paths.mjs";
import { generateContourSvg, sanitizeSvg } from "../../skills/formforge/scripts/lib/procedural/svg.mjs";
import { generateGeometricPattern } from "../../skills/formforge/scripts/lib/procedural/patterns.mjs";
import { generateGrainTexture } from "../../skills/formforge/scripts/lib/procedural/textures.mjs";
import { generateMotifObject } from "../../skills/formforge/scripts/lib/procedural/objects.mjs";
import { generateDataArtwork } from "../../skills/formforge/scripts/lib/procedural/artwork.mjs";
import { createGenome } from "../../skills/formforge/scripts/lib/evolution/genome.mjs";
import { mutateGenome } from "../../skills/formforge/scripts/lib/evolution/mutate.mjs";
import { crossoverGenomes } from "../../skills/formforge/scripts/lib/evolution/crossover.mjs";
import { runGenomeTournament } from "../../skills/formforge/scripts/lib/evolution/tournament.mjs";
import { evaluateGenomePromotion } from "../../skills/formforge/scripts/lib/evolution/promote.mjs";
import { validateSourceRecord } from "../../skills/formforge/scripts/lib/research/sources.mjs";
import { decomposeReference } from "../../skills/formforge/scripts/lib/research/decompose.mjs";
import { buildReferenceInfluenceMap } from "../../skills/formforge/scripts/lib/research/synthesize.mjs";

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

  assert.ok(generateGeometricPattern({ seed: "p1", variant: "cross" }).svg.includes("<pattern"));
  assert.ok(generateGrainTexture({ seed: "g1" }).svg.includes("feTurbulence"));
  assert.ok(generateMotifObject({ seed: "o1", kind: "waveform" }).svg.includes("<rect"));
  const chart = generateDataArtwork({ series: [{ label: "A", value: 10 }, { label: "B", value: 25 }], syntheticFixture: true });
  assert.equal(chart.syntheticFixture, true);
  assert.equal(chart.dataPointCount, 2);
});

test("component genome evolution preserves semantics, tracks genealogy, and gates promotion", () => {
  assert.throws(() => createGenome({ id: "bad", semanticTag: "div" }), /preserve native semantic tag/);
  const p1 = createGenome({ id: "btn-a", interaction: "spring-press", radiusPx: 8 });
  const p2 = createGenome({ id: "btn-b", surface: "soft-filled", interaction: "underline-sweep", radiusPx: 10 });
  const m1 = mutateGenome(p1, "interaction", "seed-x");
  assert.equal(m1.semanticTag, "button");
  assert.deepEqual(m1.genealogy.parents, ["btn-a"]);

  const cross = crossoverGenomes(p1, p2);
  assert.deepEqual(cross.genealogy.parents, ["btn-a", "btn-b"]);

  const tour = runGenomeTournament([p1, p2, m1, cross, { ...p1, id: "dup-p1" }]);
  assert.ok(tour.winner);
  assert.ok(tour.rejected.some((r) => r.reason.includes("Cosmetic duplicate")));

  const blocked = evaluateGenomePromotion(p1, { license: "MIT", testsPassed: true, browserVerified: true, distinctBriefCount: 1 });
  assert.equal(blocked.eligibleForPromotion, false);
  const ok = evaluateGenomePromotion(p1, { license: "MIT", testsPassed: true, browserVerified: true, distinctBriefCount: 2 });
  assert.equal(ok.eligibleForPromotion, true);
});

test("research sources quarantine unknown licenses and synthesize influence maps", () => {
  const q = validateSourceRecord({ id: "s1", url: "https://example.com", accessDate: "2026-12-14", license: "Proprietary", transferredMechanism: "none" });
  assert.equal(q.validationStatus, "quarantined");

  const d1 = decomposeReference({ sourceId: "ref-1", url: "https://a.example", hierarchy: "asymmetric grid", motif: "orbital", stateBehavior: "tabs", doNotCopy: ["brand-logo"] });
  const d2 = decomposeReference({ sourceId: "ref-2", url: "https://b.example", hierarchy: "dense table", motif: "hairline", stateBehavior: "filter", doNotCopy: ["copy"] });
  const synth = buildReferenceInfluenceMap([d1, d2], ["hero", "workspace", "footer"]);
  assert.equal(synth.sourceCount, 2);
  assert.equal(synth.singleSourceTraceRisk, false);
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
