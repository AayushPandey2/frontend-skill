import { redactSensitiveData, redactSensitiveText } from "./errors.mjs";

export function formatOutput(data, asJson = false) {
  if (asJson) {
    return JSON.stringify(data, null, 2);
  }
  if (typeof data === "string") return data;
  return JSON.stringify(data, null, 2);
}

export function logError(err, asJson = false) {
  const payload = {
    ok: false,
    error: redactSensitiveText(err?.message || String(err)),
    code: err?.code || "INTERNAL_ERROR",
    exitCode: err?.exitCode ?? 4,
    details: redactSensitiveData(err?.details || {}),
  };
  if (asJson) {
    console.error(JSON.stringify(payload, null, 2));
  } else {
    console.error(`[formforge:${payload.code}] ${payload.error}`);
  }
}
