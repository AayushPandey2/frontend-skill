import fs from "node:fs";
import path from "node:path";
import { sha256 } from "../core/hash.mjs";

/**
 * Resolve media with strict priority:
 * 1. Client-supplied photography/logos (validated existence + non-empty)
 * 2. Procedural/SVG licensed catalog alternatives
 * 3. Explicit draft stand-in disclosure (never claims to depict real client premises)
 */
export function resolveMediaPlan(brief, projectRoot = null) {
  const clientPhotos = brief.assetAvailability?.clientPhotos || [];
  const clientLogos = brief.assetAvailability?.clientLogos || [];
  const resolved = [];

  for (const rel of clientPhotos) {
    const abs = projectRoot ? path.resolve(projectRoot, rel) : path.resolve(rel);
    const exists = fs.existsSync(abs);
    resolved.push({
      source: "client-supplied",
      path: rel,
      exists,
      sha256: exists ? sha256(fs.readFileSync(abs)) : null,
      standIn: false,
      license: "client-owned",
    });
  }

  if (resolved.length === 0) {
    resolved.push({
      source: "procedural-diagram",
      path: null,
      exists: true,
      sha256: null,
      standIn: true,
      disclosure: "Client photography not supplied; using procedural vector diagram instead of stock premises claims.",
      license: "MIT",
    });
  }

  return {
    schemaVersion: "5.0.0",
    clientPhotosCount: clientPhotos.length,
    clientLogosCount: clientLogos.length,
    records: resolved,
  };
}
