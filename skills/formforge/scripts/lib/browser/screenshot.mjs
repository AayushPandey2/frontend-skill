import fs from "node:fs";
import path from "node:path";
import { routeSlug, resolveInside, safeSlug } from "../core/paths.mjs";
import { sha256 } from "../core/hash.mjs";

export function evidenceScenarioDir(runRoot, routePath, viewport, state, testId) {
  const rel = path.join(
    "evidence",
    routeSlug(routePath),
    String(viewport),
    safeSlug(state, "initial"),
    safeSlug(testId, "default"),
  );
  const abs = resolveInside(runRoot, rel);
  fs.mkdirSync(abs, { recursive: true });
  return abs;
}

export async function captureScreenshot(page, filePath, fullPage = true) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  await page.screenshot({ path: filePath, fullPage });
  const buf = fs.readFileSync(filePath);
  return { path: filePath, bytes: buf.length, sha256: sha256(buf) };
}
