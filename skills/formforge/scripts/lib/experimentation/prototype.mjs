import fs from "node:fs";
import path from "node:path";
import { badArgs } from "../core/errors.mjs";
import { sha256 } from "../core/hash.mjs";
import { ensureDir, readJson, writeJsonAtomic } from "../core/io.mjs";
import { runDir, safeSlug } from "../core/paths.mjs";
import { solveJointSelection } from "../selection/solve.mjs";
import { buildTokenSystem } from "../tokens/export.mjs";
import { buildCompositionPlan } from "../composition/plan.mjs";
import { buildDesignIr } from "../compiler/ir.mjs";
import { resolveIrDependencies } from "../compiler/dependencies.mjs";
import { getAdapter } from "../compiler/adapters.mjs";
import { withBrowserSession } from "../browser/session.mjs";
import { measureDomSnapshot, trackBrowserSignalsInit } from "../browser/measure.mjs";
import { captureScreenshot } from "../browser/screenshot.mjs";
import { writeProjectState } from "../lifecycle/state.mjs";

export async function renderConceptPrototype({
  projectRoot,
  runId,
  conceptId = "all",
  browser = "chromium",
} = {}) {
  if (!projectRoot) throw badArgs("prototype requires --project PATH");
  const absProject = path.resolve(projectRoot);
  const rDir = runDir(absProject, runId);

  const brief = readJson(path.join(rDir, "plan/brief.json"));
  const brand = readJson(path.join(rDir, "plan/brand.json"));
  const content = readJson(path.join(rDir, "plan/content.json"));
  const dna = readJson(path.join(rDir, "plan/design-dna.json"));
  const inventory = readJson(path.join(rDir, "plan/inventory.json"));
  const conceptsDoc = readJson(path.join(rDir, "plan/concepts.json"));

  const targets = conceptId === "all"
    ? conceptsDoc.concepts
    : conceptsDoc.concepts.filter((c) => c.id === conceptId);

  if (targets.length === 0) {
    throw badArgs(`Unknown conceptId '${conceptId}' in run '${runId}'`, {
      available: conceptsDoc.concepts.map((c) => c.id),
    });
  }

  const results = [];
  for (const concept of targets) {
    const slug = safeSlug(concept.id, "concept");
    const protoRoot = path.join(rDir, "prototypes", slug);
    ensureDir(protoRoot);

    const biasedConcepts = {
      ...conceptsDoc,
      selectedConceptId: concept.id,
    };
    const solved = solveJointSelection(brief, dna, {
      inventory,
      concepts: biasedConcepts,
      projectRoot: absProject,
      seed: sha256(`${runId}:${concept.id}`),
    });
    const tokens = buildTokenSystem(solved.chosenItems, dna, brand);
    const composition = buildCompositionPlan(brief, dna, solved.chosenItems);
    const ir = buildDesignIr({
      brief,
      dna,
      content,
      inventory,
      composition,
      selectedItems: solved.chosenItems,
    });
    const depsClosure = resolveIrDependencies(ir, solved.selection.chosenCombination.items);
    const adapter = getAdapter(ir.adapter);
    const writePlan = adapter.planWrites(
      { ir, tokens, brief, content, depsClosure, backgroundPlan: solved.backgroundPlan },
      protoRoot,
    );
    const emitted = adapter.emit(
      { ir, tokens, brief, content, depsClosure, backgroundPlan: solved.backgroundPlan },
      writePlan,
      protoRoot,
    );

    const serveDir = path.join(protoRoot, emitted.serveDir || "dist");
    const viewportObs = {};
    const pageErrors = [];
    const screenshots = [];

    await withBrowserSession(serveDir, async ({ browser: bw, baseUrl }) => {
      for (const vp of [1440, 390]) {
        const context = await bw.newContext({ viewport: { width: vp, height: 900 } });
        await context.addInitScript(trackBrowserSignalsInit);
        const page = await context.newPage();
        page.on("pageerror", (err) => pageErrors.push(err.message || String(err)));
        try {
          await page.goto(baseUrl, { waitUntil: "networkidle" });
          const snap = await page.evaluate(measureDomSnapshot);
          const shot = await captureScreenshot(page, path.join(protoRoot, "screenshots", `${vp}.png`), true);
          screenshots.push({ viewport: vp, ...shot });
          viewportObs[vp] = {
            overflow: snap.overflow,
            mainCount: snap.mainCount,
            headingsCount: snap.headings.length,
            backgroundsCount: snap.backgrounds.length,
            surfaceFails: snap.surfaces.filter((s) => s.minRadiusPx < 4).length,
          };
        } finally {
          await context.close().catch(() => {});
        }
      }
    }, { browser });

    const meta = {
      schemaVersion: "5.0.0",
      conceptId: concept.id,
      styleId: concept.styleId,
      layoutSkeleton: concept.layoutSkeleton,
      selectionScore: solved.selection.chosenCombination.totalScore,
      selectedItems: solved.selection.chosenCombination.items.map((i) => i.id),
      viewportObs,
      pageErrors,
      screenshots,
    };
    writeJsonAtomic(path.join(protoRoot, "prototype-meta.json"), meta);
    concept.prototypePath = path.relative(rDir, protoRoot).split(path.sep).join("/");
    results.push(meta);
  }

  writeJsonAtomic(path.join(rDir, "plan/concepts.json"), conceptsDoc);
  writeProjectState(absProject, { activeRunId: runId, state: "PROTOTYPED" }, { skipTransitionCheck: true });

  return {
    ok: true,
    runId,
    renderedCount: results.length,
    prototypes: results,
  };
}
