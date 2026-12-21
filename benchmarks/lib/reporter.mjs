/**
 * Markdown & standalone HTML benchmark report generator with side-by-side
 * screenshot comparisons and explicit REAL_BROWSER / CONTROLLED_FIXTURE /
 * SIMULATED / ESTIMATED / UNAVAILABLE honesty badges.
 */
import fs from "node:fs";
import path from "node:path";
import { writeAtomic } from "../../skills/formforge/scripts/lib/core/io.mjs";

function escapeHtml(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function fmtScore(val) {
  return val === null || val === undefined ? "UNAVAILABLE" : `${val}/100`;
}

export function generateMarkdownReport(manifest) {
  const s = manifest.summary || {};
  const env = manifest.environment || {};
  const lines = [
    `# Formforge Benchmark Evaluation Report — \`${manifest.runId}\``,
    "",
    "## 1. Executive Summary",
    `- **Formforge Version:** \`${manifest.formforgeVersion}\` | **Evaluator:** \`${manifest.evaluatorVersion || "1.0.0"}\` | **Scoring:** \`${manifest.scoringVersion || "1.0.0"}\``,
    `- **Execution Mode:** \`${manifest.executionMode}\` | **Status:** \`${manifest.status}\``,
    `- **Tasks Planned:** ${s.totalPlanned ?? 0} | **Evaluated (Real Browser):** ${s.evaluatedRealBrowser ?? 0} | **Brief-Only (Not Generated):** ${s.briefOnlyNotGenerated ?? 0} | **Failed:** ${s.failedTasks ?? 0}`,
    `- **Mean Overall Score (available dimensions only):** ${fmtScore(s.meanOverallScore)}`,
    `- **Visual Evaluation Status:** \`${s.visualEvaluationStatus || "UNAVAILABLE"}\` (multimodal visual judgment not fabricated)`,
    `- **Total Screenshots Captured:** ${s.totalScreenshots ?? 0}`,
    `- **Critical-Failure Capped Tasks:** ${s.criticalCapCount ?? 0}`,
    "",
    "## 2. Environment & Methodology",
    `- **Timestamp:** \`${manifest.timestamp}\``,
    `- **Git Commit:** \`${manifest.gitCommit || "unknown"}\``,
    `- **Config Hash:** \`${manifest.configHash}\``,
    `- **Node.js:** \`${env.nodeVersion}\` (${env.platform}/${env.arch})`,
    `- **Browser:** \`${env.browserName || "NONE"}\` (\`${env.browserVersion || "UNAVAILABLE"}\`, \`${env.verificationTier}\`)`,
    `- **Network Conditions:** \`${env.networkConditions}\``,
    `- **Viewport Preset:** \`${manifest.viewportPreset}\` (${(manifest.viewports || []).map((v) => `${v.width}x${v.height}`).join(", ")})`,
    `- **Known Environment Limitations:** ${(env.limitations || []).join(" | ") || "None"}`,
    "",
    "## 3. Task Results by Dimension",
    "",
    "| Task ID | Category | Kind | Mode | Overall | Func | Brief | Resp | A11y | Perf | Routes | Visual | Cap? |",
    "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
  ];

  for (const t of manifest.tasks || []) {
    if (t.status !== "COMPLETED") {
      lines.push(`| \`${t.taskId}\` | ${t.category} | ${t.kind} | ${t.status} | — | — | — | — | — | — | — | — | — |`);
      continue;
    }
    const d = t.score?.dimensions || {};
    lines.push(
      `| \`${t.taskId}\` | ${t.category} | ${t.kind} | \`${t.executionMode}\` | **${fmtScore(t.score?.overallScore)}** | ${fmtScore(d.functionalCorrectness?.score)} | ${fmtScore(d.briefAdherence?.score)} | ${fmtScore(d.responsiveQuality?.score)} | ${fmtScore(d.accessibility?.score)} | ${fmtScore(d.performance?.score)} | ${fmtScore(d.routeCompleteness?.score)} | ${fmtScore(d.visualQuality?.score)} | ${t.score?.criticalFailureCapApplied ? "YES" : "NO"} |`,
    );
  }

  lines.push("", "## 4. Functional, Responsive, Accessibility & Performance Details", "");
  for (const t of (manifest.tasks || []).filter((x) => x.status === "COMPLETED")) {
    lines.push(`### \`${t.taskId}\` — ${t.title}`);
    lines.push(`- **Routes:** ${(t.routeReport?.passedRoutes || []).join(", ")} (history.back verified: ${Boolean(t.routeReport?.historyBackVerified)})`);
    lines.push(`- **Functional:** ${t.functionalReport?.passedChecks ?? 0}/${t.functionalReport?.totalChecks ?? 0} passed (${t.functionalReport?.timedOutChecks ?? 0} timeouts)`);
    lines.push(`- **Responsive:** ${t.responsiveReport?.viewportsTested ?? 0} viewports, overflow: ${t.responsiveReport?.overflowCount ?? 0}, clipped: ${t.responsiveReport?.clippedCount ?? 0}, screenshots: ${t.responsiveReport?.screenshotsCaptured ?? 0}`);
    lines.push(`- **Accessibility (Automated):** WCAG contrast failures: ${t.accessibilityReport?.wcagContrastFailures ?? 0}, BLOCKER: ${t.accessibilityReport?.blockerCount ?? 0}, manual testing: \`NOT_PERFORMED\``);
    lines.push(`- **Performance (Loopback Lab):** transferBytes: ${t.performanceReport?.transferBytes ?? "UNAVAILABLE"}, domContentLoadedMs: ${t.performanceReport?.domContentLoadedMs ?? "UNAVAILABLE"}, loadMs: ${t.performanceReport?.loadMs ?? "UNAVAILABLE"}, CLS: ${t.performanceReport?.cls ?? "UNAVAILABLE"}, resourceCount: ${t.performanceReport?.resourceCount ?? "UNAVAILABLE"}, consoleErrors: ${t.performanceReport?.consoleErrorCount ?? 0}, networkErrors: ${t.performanceReport?.networkErrorCount ?? 0}, field CWV: \`UNAVAILABLE\``);
    if (t.contactSheetPath) lines.push(`- **Contact Sheet:** \`${t.contactSheetPath}\``);
    lines.push("");
  }

  lines.push("## 5. Refinement Effectiveness Experiments", "");
  if ((manifest.refinementExperiments || []).length === 0) {
    lines.push("_No refinement experiments executed in this run._", "");
  } else {
    for (const r of manifest.refinementExperiments) {
      lines.push(`### \`${r.taskId}\` — Refinement Loop (\`${r.controllerDecision}\`)`);
      lines.push(`- **Coordination Mode:** ${r.agentCoordinationNote}`);
      lines.push(`- **Patch Committed:** ${r.patchCommitted} | **Pixel Diff MAD:** ${r.pixelDiffMad ?? "UNAVAILABLE"}`);
      lines.push(`- **Defects:** initial ${r.initialDefects.total} → refined ${r.refinedDefects.total} (resolved: ${r.defectsResolved}, introduced: ${r.defectsIntroduced})`);
      lines.push(`- **Overall Score:** ${fmtScore(r.initialOverallScore)} → ${fmtScore(r.refinedOverallScore)} (delta: ${r.overallScoreDelta ?? "UNAVAILABLE"})`);
      lines.push(`- **Converged Appropriately:** ${r.convergedAppropriately} | **Regression Halt Test:** ${r.regressionCheck ? `${r.regressionCheck.decision} (halted=${r.regressionCheck.haltedAppropriately})` : "NOT_RUN"}`);
      lines.push(`- **Resource Report:** modelInputTokens=\`${r.resourceReport?.measuredConsumption?.modelInputTokens}\`, seal=\`${r.sealSha256}\``);
      if (r.comparisonContactSheet) lines.push(`- **Side-by-Side:** \`${r.comparisonContactSheet}\``);
      lines.push("");
    }
  }

  lines.push("## 6. Competitor Comparisons", "");
  if ((manifest.competitorComparisons || []).length === 0) {
    lines.push("_No competitor comparisons executed in this run._", "");
  } else {
    for (const c of manifest.competitorComparisons) {
      lines.push(`### \`${c.taskId}\` — Track: \`${c.track}\``);
      lines.push(`- ${c.methodologyNote}`);
      if (c.sideBySideSheet) lines.push(`- **Side-by-Side:** \`${c.sideBySideSheet}\``);
      lines.push("", "| Comparator | Category | Status | Overall | Overflow | WCAG Fails |", "| --- | --- | --- | --- | --- | --- |");
      for (const item of c.comparators || []) {
        lines.push(`| ${item.name} | ${item.category} | \`${item.status}\` | ${fmtScore(item.overallScore)} | ${item.overflowCount ?? "—"} | ${item.wcagContrastFailures ?? "—"} |`);
      }
      lines.push("");
    }
  }

  lines.push(
    "## 7. Resource Measurements",
    `- Model Input Tokens: \`${manifest.resourceReport?.modelInputTokens ?? "UNAVAILABLE"}\``,
    `- Model Output Tokens: \`${manifest.resourceReport?.modelOutputTokens ?? "UNAVAILABLE"}\``,
    `- Model Calls: \`${manifest.resourceReport?.modelCalls ?? "UNAVAILABLE"}\``,
    `- Wall Clock (ms): \`${manifest.resourceReport?.wallClockMs ?? "UNAVAILABLE"}\``,
    "",
    "## 8. Failures, Warnings & Honest Limitations",
    ...(manifest.failures?.length ? manifest.failures.map((f) => `- **Failure:** ${typeof f === "string" ? f : `${f.taskId}: ${f.message}`}`) : ["- Failures: None"]),
    ...(manifest.warnings?.length ? manifest.warnings.map((w) => `- **Warning:** ${w}`) : ["- Warnings: None"]),
    "- Controlled fixture results measure runtime verification and refinement plumbing; they do **not** establish universal aesthetic superiority over external tools or human designers.",
    "- Multimodal visual quality and creative distinctiveness remain `UNAVAILABLE` unless an external visual evaluator report is supplied.",
    "",
  );

  return `${lines.join("\n")}\n`;
}

export function generateHtmlReport(manifest) {
  const taskCards = (manifest.tasks || []).map((t) => {
    const imgs = (t.screenshots || []).slice(0, 6).map((s) =>
      `<figure><img src="${escapeHtml(s.path)}" alt="${escapeHtml(`${t.taskId} ${s.route} ${s.viewport}`)}"><figcaption>${escapeHtml(s.route)} · ${escapeHtml(s.viewport)} (${escapeHtml(s.width)}×${escapeHtml(s.height)})</figcaption></figure>`,
    ).join("");
    return `<section class="card">
      <h3>${escapeHtml(t.taskId)} — ${escapeHtml(t.title)} <span class="badge">${escapeHtml(t.executionMode || t.status)}</span></h3>
      <p>Overall: <strong>${escapeHtml(fmtScore(t.score?.overallScore))}</strong> | Status: ${escapeHtml(t.status)}</p>
      ${imgs ? `<div class="grid">${imgs}</div>` : `<p class="muted">${escapeHtml(t.reason || "No screenshots captured.")}</p>`}
    </section>`;
  }).join("\n");

  const refCards = (manifest.refinementExperiments || []).map((r) => `
    <section class="card">
      <h3>Refinement: ${escapeHtml(r.taskId)} <span class="badge">${escapeHtml(r.controllerDecision)}</span></h3>
      <p>Defects: ${escapeHtml(r.initialDefects.total)} → ${escapeHtml(r.refinedDefects.total)} (resolved ${escapeHtml(r.defectsResolved)}, introduced ${escapeHtml(r.defectsIntroduced)}) | Score: ${escapeHtml(fmtScore(r.initialOverallScore))} → ${escapeHtml(fmtScore(r.refinedOverallScore))}</p>
      ${r.comparisonContactSheet ? `<img class="sheet" src="${escapeHtml(r.comparisonContactSheet)}" alt="Initial vs Refined">` : ""}
    </section>
  `).join("\n");

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Formforge Benchmark Report — ${escapeHtml(manifest.runId)}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; margin: 0; padding: 24px; background: #f6f7f8; color: #16181d; line-height: 1.5; }
    h1 { margin: 0 0 8px; }
    .meta { color: #525866; margin: 0 0 24px; font-size: 0.92rem; }
    .card { background: #fff; border: 1px solid #d4d8e0; border-radius: 6px; padding: 18px; margin-bottom: 18px; }
    .badge { display: inline-block; background: #eef2ff; color: #3730a3; padding: 2px 8px; border-radius: 4px; font-size: 0.78rem; margin-left: 8px; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 12px; margin-top: 12px; }
    figure { margin: 0; border: 1px solid #e2e6ec; border-radius: 4px; overflow: hidden; }
    figure img { width: 100%; height: auto; display: block; }
    figcaption { font-size: 0.78rem; padding: 6px 8px; color: #525866; background: #fafbfc; }
    .sheet { max-width: 100%; height: auto; border: 1px solid #d4d8e0; border-radius: 4px; }
    .muted { color: #525866; }
  </style>
</head>
<body>
  <h1>Formforge Benchmark Report — ${escapeHtml(manifest.runId)}</h1>
  <p class="meta">Version: ${escapeHtml(manifest.formforgeVersion)} | Mode: ${escapeHtml(manifest.executionMode)} | Mean Score: ${escapeHtml(fmtScore(manifest.summary?.meanOverallScore))} | Visual Evaluation: ${escapeHtml(manifest.summary?.visualEvaluationStatus || "UNAVAILABLE")}</p>
  ${refCards}
  ${taskCards}
</body>
</html>\n`;
}

export function writeBenchmarkReports(manifest, runDir) {
  fs.mkdirSync(runDir, { recursive: true });
  const mdPath = path.join(runDir, "report.md");
  const htmlPath = path.join(runDir, "report.html");
  writeAtomic(mdPath, Buffer.from(generateMarkdownReport(manifest), "utf8"));
  writeAtomic(htmlPath, Buffer.from(generateHtmlReport(manifest), "utf8"));
  return { mdPath, htmlPath };
}
