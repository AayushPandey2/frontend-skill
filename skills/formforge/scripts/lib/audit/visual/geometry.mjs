import fs from "node:fs";
import path from "node:path";
import postcss from "postcss";
import { makeFinding } from "../evidence/report.mjs";

const RADIUS_PROP_RE = /^border(?:-(?:top|bottom|start|end)-(?:left|right|start|end))?-radius$/i;
const EXEMPT_SELECTOR_RE = /(?:^|[\s,>])(?:html|body|hr|br|img|video|canvas|svg|path|\[role=["']?separator["']?\]|\[data-ff-joined-item\])(?:$|[\s,.:#[>+~])/i;

function parseCssRadiusRules(serveDir) {
  const rules = [];
  if (!serveDir || !fs.existsSync(serveDir)) return rules;

  const inspectRoot = (cssText, fileLabel) => {
    let ast;
    try {
      ast = postcss.parse(cssText, { from: fileLabel });
    } catch {
      return;
    }
    ast.walkDecls((decl) => {
      if (!RADIUS_PROP_RE.test(decl.prop)) return;
      const parentRule = decl.parent?.type === "rule" ? decl.parent : null;
      const selector = parentRule?.selector || ":unknown";
      const mediaParent = parentRule?.parent?.type === "atrule" && parentRule.parent.name === "media"
        ? parentRule.parent.params
        : null;
      rules.push({
        file: fileLabel,
        selector,
        media: mediaParent,
        prop: decl.prop,
        value: decl.value,
        exemptSelector: EXEMPT_SELECTOR_RE.test(selector),
      });
    });
  };

  for (const rel of fs.readdirSync(serveDir, { recursive: true })) {
    const relStr = String(rel);
    const full = path.join(serveDir, relStr);
    if (!fs.statSync(full).isFile()) continue;
    if (relStr.endsWith(".css")) {
      inspectRoot(fs.readFileSync(full, "utf8"), relStr);
    } else if (relStr.endsWith(".html")) {
      const html = fs.readFileSync(full, "utf8");
      const matches = html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi);
      let idx = 0;
      for (const m of matches) {
        idx += 1;
        inspectRoot(m[1], `${relStr}#style-${idx}`);
      }
    }
  }
  return rules;
}

export function inspectVisualGeometry(ctx) {
  const minRadiusPx = ctx.thresholds?.minimumApplicableRadiusPx;
  const surfaces = ctx.snapshot?.surfaces || [];
  const controls = ctx.snapshot?.controls || [];
  const cssAstRules = parseCssRadiusRules(ctx.serveDir);

  if (surfaces.length === 0 && controls.length === 0) {
    return makeFinding({
      ruleId: "UI-002",
      inspectorId: "visual/geometry",
      status: "NOT_APPLICABLE",
      route: ctx.route,
      viewport: ctx.viewport,
      observed: { reason: "No applicable surfaced controls or bounded UI containers rendered", cssAstRulesCount: cssAstRules.length },
      expected: `All applicable surfaced controls and containers have effective radius >= ${minRadiusPx}px`,
      evidencePointer: ctx.evidenceFile,
      evidenceHash: ctx.evidenceHash,
      reproducibleConditions: ctx.conditions,
      correctionHint: "No applicable UI surfaces found",
    });
  }

  const failingSurfaces = surfaces
    .filter((s) => typeof s.minRadiusPx !== "number" || s.minRadiusPx < minRadiusPx)
    .map((s) => ({
      selector: s.selector,
      kind: s.kind,
      minRadiusPx: s.minRadiusPx,
      radii: s.radii,
    }));

  const ok = failingSurfaces.length === 0;
  return makeFinding({
    ruleId: "UI-002",
    inspectorId: "visual/geometry",
    status: ok ? "PASS" : "FAIL",
    route: ctx.route,
    viewport: ctx.viewport,
    observed: {
      minimumApplicableRadiusPx: minRadiusPx,
      applicableSurfaceCount: surfaces.length,
      failingSurfaces,
      cssAstRadiusRulesCount: cssAstRules.length,
      cssAstRadiusRules: cssAstRules.slice(0, 25),
    },
    expected: `All applicable surfaced controls and bounded containers maintain computed corner radius >= ${minRadiusPx}px`,
    evidencePointer: ctx.evidenceFile,
    evidenceHash: ctx.evidenceHash,
    reproducibleConditions: ctx.conditions,
    correctionHint: `Set effective border-radius >= ${minRadiusPx}px on applicable controls and surfaced containers`,
  });
}
