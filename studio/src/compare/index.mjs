import { rankPrototypes } from "../../../skills/formforge/scripts/lib/experimentation/rank.mjs";
import { extractSiteFingerprint } from "../../../skills/formforge/scripts/lib/originality/fingerprint.mjs";

export function buildComparisonPacket(prototypes = []) {
  return rankPrototypes(prototypes);
}

export function buildFingerprintSummary(ctx) {
  return extractSiteFingerprint(ctx);
}
