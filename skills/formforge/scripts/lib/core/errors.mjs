/**
 * Canonical CLI exit codes and typed Formforge errors.
 */
export const EXIT_CODES = Object.freeze({
  OK: 0,
  RULE_FAILURE: 1,
  BAD_ARGS: 2,
  BLOCKED: 3,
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
