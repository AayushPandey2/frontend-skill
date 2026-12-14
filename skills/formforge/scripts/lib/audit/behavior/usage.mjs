import fs from "node:fs";
import path from "node:path";
import { getCatalogItemById } from "../../catalog/load.mjs";
import { makeFinding } from "../evidence/report.mjs";

function fileMentionsAssetActive(filePath, assetId, isCssOrBg) {
  if (!fs.existsSync(filePath)) return false;
  const text = fs.readFileSync(filePath, "utf8");
  if (!text.trim()) return false;
  if (isCssOrBg) {
    // Must have at least one non-comment CSS declaration or valid plain marker
    const stripped = text.replace(/\/\*[\s\S]*?\*\//g, "").trim();
    return stripped.length > 0;
  }
  const strippedHtml = text.replace(/<!--[\s\S]*?-->/g, "");
  return strippedHtml.includes(assetId) || strippedHtml.includes("data-ff-trigger");
}

export function inspectBehaviorUsage(ctx) {
  const usage = ctx.usage;
  const inventoryInstances = ctx.inventory?.instances || [];
  const controls = ctx.snapshot?.controls || [];
  const reqCoverage = ctx.thresholds?.referenceCoverage ?? 1;

  if (!usage || !Array.isArray(usage.records)) {
    return makeFinding({
      ruleId: "REF-002",
      inspectorId: "behavior/usage",
      status: "FAIL",
      route: ctx.route,
      viewport: ctx.viewport,
      observed: { reason: "Missing build/usage.json proof document" },
      expected: `Exact ${(reqCoverage * 100).toFixed(0)}% reference coverage with rendered proof`,
      evidencePointer: ctx.evidenceFile,
      evidenceHash: ctx.evidenceHash,
      reproducibleConditions: ctx.conditions,
      correctionHint: "Compile project to emit build/usage.json before audit",
    });
  }

  const eligibleRecords = usage.records.filter((r) => !r.excluded);
  if (eligibleRecords.length === 0) {
    if (inventoryInstances.length === 0 && controls.length === 0) {
      return makeFinding({
        ruleId: "REF-002",
        inspectorId: "behavior/usage",
        status: "NOT_APPLICABLE",
        route: ctx.route,
        viewport: ctx.viewport,
        observed: { eligibleCount: 0, verifiedCount: 0, coverage: null, reason: "Zero eligible inventory items and zero controls" },
        expected: "Zero-denominator usage proof allowed only when inventory and DOM confirm zero items",
        evidencePointer: ctx.evidenceFile,
        evidenceHash: ctx.evidenceHash,
        reproducibleConditions: ctx.conditions,
        correctionHint: "No usage records required",
      });
    }
    return makeFinding({
      ruleId: "REF-002",
      inspectorId: "behavior/usage",
      status: "FAIL",
      route: ctx.route,
      viewport: ctx.viewport,
      observed: { eligibleCount: 0, inventoryCount: inventoryInstances.length, controlCount: controls.length },
      expected: "Non-empty usage records covering rendered controls and inventory items",
      evidencePointer: ctx.evidenceFile,
      evidenceHash: ctx.evidenceHash,
      reproducibleConditions: ctx.conditions,
      correctionHint: "Recompile usage proof to map all rendered controls and inventory assets",
    });
  }

  const probes = ctx.domUsageProbes || {};
  const failedRecords = [];
  let verifiedCount = 0;

  const updatedRecords = usage.records.map((rec) => {
    if (rec.excluded) {
      if (!rec.exclusionReason) {
        failedRecords.push({ instanceId: rec.instanceId, reason: "Excluded record missing exclusionReason" });
      }
      return { ...rec, verified: false };
    }

    const errors = [];
    const destFull = path.resolve(ctx.projectRoot, rec.destinationFile);
    const isBg = rec.behaviorTests?.includes("computed-background") || rec.instanceId === "doc-body";

    if (!fs.existsSync(destFull)) {
      errors.push(`Destination file missing: ${rec.destinationFile}`);
    } else if (!fileMentionsAssetActive(destFull, rec.assetId, isBg)) {
      errors.push(`Comment-only or dead reference in ${rec.destinationFile}`);
    }

    if (rec.acquisitionType === "catalog" || rec.acquisitionType === "adapted") {
      try {
        const item = getCatalogItemById(rec.assetId);
        if (item.contentHashes?.adaptedSha256 && item.contentHashes.adaptedSha256 !== rec.adaptedHash) {
          errors.push("adaptedHash mismatch");
        }
      } catch {
        errors.push(`Unknown catalog assetId: ${rec.assetId}`);
      }
    }

    const probe = probes[rec.instanceId];
    let observedSelector = probe?.observedSelector || null;

    if (isBg) {
      const hasBg = (ctx.snapshot?.backgrounds || []).length > 0 || ctx.backgroundPlan?.explicitPlain === true;
      if (!hasBg) errors.push("Background asset not applied to visible document");
      else if (!observedSelector) observedSelector = "body";
    } else {
      if (!probe?.visible) {
        errors.push(`Selector not visibly rendered in DOM (${rec.expectedSelector})`);
      }
      if (!Array.isArray(rec.behaviorTests) || rec.behaviorTests.length === 0) {
        errors.push("Missing behaviorTests proof declaration");
      } else if (rec.behaviorTests.includes("click-or-toggle") && ctx.interactionResults?.passed === false) {
        errors.push("Required interaction test failed");
      }
    }

    if (errors.length > 0) {
      failedRecords.push({ instanceId: rec.instanceId, assetId: rec.assetId, errors });
      return { ...rec, observedSelector, verified: false };
    }

    verifiedCount += 1;
    return { ...rec, observedSelector, verified: true };
  });

  const eligibleCount = eligibleRecords.length;
  const coverage = Number((verifiedCount / eligibleCount).toFixed(6));
  const ok = failedRecords.length === 0 && coverage >= reqCoverage;

  return {
    ...makeFinding({
      ruleId: "REF-002",
      inspectorId: "behavior/usage",
      status: ok ? "PASS" : "FAIL",
      route: ctx.route,
      viewport: ctx.viewport,
      observed: {
        eligibleCount,
        verifiedCount,
        coverage,
        requiredCoverage: reqCoverage,
        failedRecords,
      },
      expected: `Exact ${(reqCoverage * 100).toFixed(0)}% verified adapted asset usage across visible DOM`,
      evidencePointer: ctx.evidenceFile,
      evidenceHash: ctx.evidenceHash,
      reproducibleConditions: ctx.conditions,
      correctionHint: "Wire unverified assets visibly into DOM with real adapted mechanisms and matching hashes",
    }),
    _usageSummary: {
      eligibleCount,
      verifiedCount,
      coverage,
      records: updatedRecords,
    },
  };
}
