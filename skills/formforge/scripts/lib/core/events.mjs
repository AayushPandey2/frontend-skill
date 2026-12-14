import path from "node:path";
import { appendJsonl } from "./io.mjs";

export function emitEvent(runRoot, type, payload = {}) {
  const entry = {
    timestamp: new Date().toISOString(),
    type,
    ...payload,
  };
  if (runRoot) {
    appendJsonl(path.join(runRoot, "events.jsonl"), entry);
  }
  return entry;
}
