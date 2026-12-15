import { getThresholds } from "../core/config.mjs";
import { APPLICABILITY_PREDICATES, loadRuleRegistry } from "./registry.mjs";
import { validateException } from "./exceptions.mjs";

/**
 * Evaluate all rules deterministically against inspector findings and run context.
 * Unknown or missing mandatory evidence fails closed as BLOCKED.
 * @param {object} context
 * @param {Array<object>} inspectorFindings
 * @param {Array<object>} [exceptions]
 */
export function evaluatePolicy(context, inspectorFindings = [], exceptions = []) {
  const thresholds = getThresholds();
  const { bundle } = loadRuleRegistry();
  const findingsByInspector = new Map();
  const findingsByRule = new Map();

  for (const f of inspectorFindings) {
    const key = f.inspectorId;
    if (!findingsByInspector.has(key)) findingsByInspector.set(key, []);
    findingsByInspector.get(key).push(f);
    if (f.ruleId) {
      if (!findingsByRule.has(f.ruleId)) findingsByRule.set(f.ruleId, []);
      findingsByRule.get(f.ruleId).push(f);
    }
  }

  const results = [];
  const counts = { PASS: 0, FAIL: 0, BLOCKED: 0, NOT_APPLICABLE: 0 };

  for (const rule of bundle.rules) {
    const pred = APPLICABILITY_PREDICATES[rule.applicabilityPredicate];
    const applicable = pred(context);

    if (!applicable) {
      counts.NOT_APPLICABLE += 1;
      results.push({
        ruleId: rule.id,
        legacyIds: rule.legacyIds,
        status: "NOT_APPLICABLE",
        severity: rule.severity,
        inspector: rule.inspector,
        reason: `Predicate '${rule.applicabilityPredicate}' evaluated false for current scope`,
        findings: [],
      });
      continue;
    }

    const byRule = findingsByRule.get(rule.id) || [];
    const matched = byRule.length > 0 ? byRule : (findingsByInspector.get(rule.inspector) || []);
    const ruleSpecific = matched.filter((f) => !f.ruleId || f.ruleId === rule.id);

    if (ruleSpecific.length === 0) {
      counts.BLOCKED += 1;
      results.push({
        ruleId: rule.id,
        legacyIds: rule.legacyIds,
        status: "BLOCKED",
        severity: rule.severity,
        inspector: rule.inspector,
        reason: `Missing inspector evidence from '${rule.inspector}'`,
        findings: [],
      });
      continue;
    }

    const hasFail = ruleSpecific.some((f) => f.status === "FAIL");
    const hasBlocked = ruleSpecific.some((f) => f.status === "BLOCKED");
    const allNA = ruleSpecific.every((f) => f.status === "NOT_APPLICABLE");

    let status = "PASS";
    let reason = "All checks passed";
    if (hasFail) {
      const exc = exceptions.find((e) => e.ruleId === rule.id);
      if (exc && validateException(exc, rule).valid) {
        status = "NOT_APPLICABLE";
        reason = `Approved exception ${exc.exceptionId}: ${exc.reason}`;
      } else {
        status = "FAIL";
        reason = ruleSpecific.filter((f) => f.status === "FAIL").map((f) => f.correctionHint || f.expected).join("; ");
      }
    } else if (hasBlocked) {
      status = "BLOCKED";
      reason = ruleSpecific.filter((f) => f.status === "BLOCKED").map((f) => f.expected).join("; ");
    } else if (allNA) {
      const missingReason = ruleSpecific.some((f) => !f.observed?.reason);
      if (missingReason) {
        status = "BLOCKED";
        reason = "NOT_APPLICABLE finding lacked explicit reason";
      } else {
        status = "NOT_APPLICABLE";
        reason = ruleSpecific.map((f) => f.observed.reason).join("; ");
      }
    }

    counts[status] += 1;
    results.push({
      ruleId: rule.id,
      legacyIds: rule.legacyIds,
      status,
      severity: rule.severity,
      inspector: rule.inspector,
      reason,
      findings: ruleSpecific,
    });
  }

  const mandatoryFailures = results.filter((r) => r.severity === "blocker" && r.status === "FAIL").length;
  const mandatoryBlocked = results.filter((r) => r.severity === "blocker" && r.status === "BLOCKED").length;

  let decision = "ACCEPTED";
  if (mandatoryFailures > thresholds.mandatoryFailuresAllowed) {
    decision = "REJECTED";
  } else if (mandatoryBlocked > thresholds.mandatoryBlockedAllowed) {
    decision = "BLOCKED";
  }

  return {
    schemaVersion: "5.0.0",
    policyId: bundle.policyId,
    decision,
    counts,
    mandatoryFailures,
    mandatoryBlocked,
    results,
  };
}
