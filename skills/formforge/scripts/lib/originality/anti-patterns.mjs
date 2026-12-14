export function detectDesignAntiPatterns({ snapshot = {}, cssText = "", ir = {} } = {}) {
  const hits = [];
  const css = String(cssText || "");

  if (/#7c3aed|#9333ea|purple.*glow|linear-gradient\([^)]*(?:purple|violet|fuchsia)/i.test(css) && /#0[0-9a-f]{5}/i.test(css)) {
    hits.push({ id: "generic-purple-neon-dark-slop", severity: "warning" });
  }

  const sections = (ir.nodes || []).filter((n) => n.role === "section").map((n) => n.region);
  if (sections.length === 3 && sections.every((s) => s === "generic-card-grid")) {
    hits.push({ id: "cliche-symmetric-three-card-template", severity: "warning" });
  }

  const body = String(snapshot.bodyText || "");
  if (/ready to transform your business|the future is now/i.test(body)) {
    hits.push({ id: "generic-hero-boilerplate", severity: "blocker" });
  }

  return {
    clean: hits.length === 0,
    hits,
  };
}
