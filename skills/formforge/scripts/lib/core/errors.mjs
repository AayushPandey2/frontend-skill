/**
 * Canonical CLI exit codes and typed Formforge errors.
 */
export const EXIT_CODES = Object.freeze({
  OK: 0,
  CHECK_FAILED: 1,
  RULE_FAILURE: 1,
  BAD_ARGS: 2,
  BLOCKED: 3,
  INTERNAL_ERROR: 4,
  INTERNAL: 4,
});

export class FormforgeError extends Error {
  /**
   * @param {string} message
   * @param {string} code
   * @param {number} exitCode
   * @param {Record<string, unknown>} [details]
   */
  constructor(message, code = "INTERNAL_ERROR", exitCode = EXIT_CODES.INTERNAL, details = {}) {
    super(message);
    this.name = "FormforgeError";
    this.code = code;
    this.exitCode = exitCode;
    this.details = details;
  }
}

export function badArgs(message, details = {}) {
  return new FormforgeError(message, "BAD_ARGS", EXIT_CODES.BAD_ARGS, details);
}

export function validationFailure(message, details = {}) {
  return new FormforgeError(message, "VALIDATION_FAILURE", EXIT_CODES.RULE_FAILURE, details);
}

export function blockedError(message, details = {}) {
  return new FormforgeError(message, "BLOCKED", EXIT_CODES.BLOCKED, details);
}

const REDACT_URL_CREDS_RE = /(https?:\/\/)[^/\s@:]+:[^/\s@]+@/gi;
const REDACT_BEARER_RE = /(\bBearer\s+)[A-Za-z0-9._~+/-]+=*/gi;
const REDACT_KV_SECRET_RE = /((?:"|')?\b(?:api[_-]?key|access[_-]?token|secret[_-]?key|client[_-]?secret|password|passwd|token|private[_-]?key)\b(?:"|')?\s*[:=]\s*)(?:"[^"]*"|'[^']*'|[^\s,&"']+)/gi;
const REDACT_TOKEN_PREFIX_RE = /\b(?:sk_live|sk_test|pk_live|ghp_|gho_|github_pat_|AIza)[A-Za-z0-9_-]{8,}\b/g;
const REDACT_SECRET_KEY_RE = /(?:password|passwd|secret|api[_-]?key|access[_-]?token|client[_-]?secret|authorization|auth|cookie|token|credential|private[_-]?key|jwt|bearer)/i;

/**
 * Redact embedded credentials, bearer tokens, API keys, and known secret prefixes from text.
 * @param {unknown} input
 * @returns {string}
 */
export function redactSensitiveText(input) {
  const str = typeof input === "string" ? input : String(input ?? "");
  return str
    .replace(REDACT_URL_CREDS_RE, "$1[REDACTED]@")
    .replace(REDACT_BEARER_RE, "$1[REDACTED]")
    .replace(REDACT_KV_SECRET_RE, "$1[REDACTED]")
    .replace(REDACT_TOKEN_PREFIX_RE, "[REDACTED]");
}

/**
 * Recursively redact sensitive strings inside error details/objects (depth-bounded).
 * @param {unknown} value
 * @param {number} [depth]
 * @returns {unknown}
 */
export function redactSensitiveData(value, depth = 0) {
  if (typeof value === "string") return redactSensitiveText(value);
  if (depth > 8) return "[REDACTED_MAX_DEPTH]";
  if (Array.isArray(value)) return value.map((item) => redactSensitiveData(item, depth + 1));
  if (value !== null && typeof value === "object") {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (REDACT_SECRET_KEY_RE.test(k)) {
        out[k] = "[REDACTED]";
      } else {
        out[k] = redactSensitiveData(v, depth + 1);
      }
    }
    return out;
  }
  return value;
}
