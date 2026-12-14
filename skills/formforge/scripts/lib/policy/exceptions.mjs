import { getProfiles } from "../core/config.mjs";

const ALLOWED_EXCEPTION_TYPES = new Set([
  "approved_original_only",
  "platform_or_user_required",
  "user_requested_demo_or_style",
  "explicit_conventional_layout",
  "brief_justified_motif",
  "shared_product_design_system",
  "quiet_utility_or_user_constraint",
  "explicit_user_budget_change",
]);

export function validateException(exception, rule) {
  if (!exception || typeof exception !== "object") {
    return { valid: false, reason: "Missing exception object" };
  }
  if (!rule || rule.exceptionPolicy === "none") {
    return { valid: false, reason: `Rule ${rule?.id || "unknown"} does not allow exceptions` };
  }
  if (exception.ruleId !== rule.id) {
    return { valid: false, reason: "Exception ruleId mismatch" };
  }
  if (exception.instanceOrRegion === "*" || exception.scope === "*") {
    return { valid: false, reason: "Wildcard exceptions are prohibited" };
  }
  if (!ALLOWED_EXCEPTION_TYPES.has(exception.type)) {
    return { valid: false, reason: `Unsupported exception type: ${exception.type}` };
  }
  if (rule.exceptionPolicy !== exception.type && exception.type !== "explicit_user_budget_change") {
    return { valid: false, reason: `Exception type ${exception.type} incompatible with rule policy ${rule.exceptionPolicy}` };
  }
  if (!exception.reason || String(exception.reason).trim().length < 10) {
    return { valid: false, reason: "Exception requires specific rationale (>= 10 chars)" };
  }
  if (!Array.isArray(exception.evidencePaths) || exception.evidencePaths.length === 0) {
    return { valid: false, reason: "Exception requires evidencePaths" };
  }
  if (exception.approvalStatus !== "APPROVED") {
    return { valid: false, reason: `Exception approvalStatus is ${exception.approvalStatus}, not APPROVED` };
  }
  return { valid: true, reason: null };
}

export function isNonWaivableThreshold(key) {
  const profiles = getProfiles();
  return profiles.nonWaivableKeys.includes(key);
}
