import { validationFailure } from "../core/errors.mjs";
import { renderTokenCss } from "../../../assets/kit/system.mjs";
import { buildPaletteTokens } from "./palette.mjs";
import { buildTypeTokens } from "./type.mjs";
import { buildSpacingTokens } from "./spacing.mjs";
import { buildGeometryTokens } from "./geometry.mjs";
import { buildMaterialTokens } from "./materials.mjs";

function getByPath(rootObj, dotPath) {
  let cur = rootObj;
  for (const part of dotPath.split(".")) {
    if (cur == null || typeof cur !== "object" || !Object.hasOwn(cur, part)) {
      return undefined;
    }
    cur = cur[part];
  }
  return cur;
}

/**
 * Resolve DTCG {group.token} aliases and detect circular or missing references.
 */
export function resolveDtcgAliases(dtcgRoot) {
  const flat = {};

  function resolveValue(nodePath, val, stack) {
    if (typeof val !== "string") return val;
    const m = val.match(/^\{([a-zA-Z0-9_.-]+)\}$/);
    if (!m) return val;
    const refPath = m[1];
    if (stack.includes(refPath)) {
      throw validationFailure(`Circular DTCG token alias detected: ${[...stack, refPath].join(" -> ")}`);
    }
    const target = getByPath(dtcgRoot, refPath);
    if (!target || target.$value === undefined) {
      throw validationFailure(`Unresolved DTCG token alias '${val}' referenced by '${nodePath}'`);
    }
    return resolveValue(refPath, target.$value, [...stack, refPath]);
  }

  function walk(obj, prefix) {
    for (const [k, v] of Object.entries(obj)) {
      if (k.startsWith("$") || !v || typeof v !== "object") continue;
      const p = prefix ? `${prefix}.${k}` : k;
      if (Object.hasOwn(v, "$value")) {
        flat[p] = resolveValue(p, v.$value, [p]);
      } else {
        walk(v, p);
      }
    }
  }
  walk(dtcgRoot, "");
  return flat;
}

export function buildTokenSystem(selectedItems, dna, brand = null) {
  const find = (cat, fam) => selectedItems.find((x) => x.category === cat && (!fam || x.family === fam));
  const pal = buildPaletteTokens(find("foundations", "palettes"), brand);
  const typ = buildTypeTokens(find("foundations", "typography"), dna);
  const sp = buildSpacingTokens(find("compositions", "pages"), dna);
  const geo = buildGeometryTokens(dna);
  const mat = buildMaterialTokens(dna);

  const dtcg = {
    $schema: "https://www.designtokens.org/tr/2025.10/format/",
    primitive: {
      color: pal.primitive,
      typography: {
        displayFamily: typ.displayFamily,
        bodyFamily: typ.bodyFamily,
        monoFamily: typ.monoFamily,
        h1Size: typ.h1Size,
        h2Size: typ.h2Size,
        bodySize: typ.bodySize,
        displayLeading: typ.displayLeading,
        bodyLeading: typ.bodyLeading,
        tracking: typ.tracking,
      },
      spacing: sp,
      geometry: {
        radiusControl: geo.radiusControl,
        radiusCard: geo.radiusCard,
        radiusDialog: geo.radiusDialog,
      },
      material: mat,
    },
    semantic: {
      surface: {
        canvas: { $type: "color", $value: "{primitive.color.bg}" },
        card: { $type: "color", $value: "{primitive.color.surface}" },
        raised: { $type: "color", $value: "{primitive.color.raised}" },
        border: { $type: "color", $value: "{primitive.color.border}" },
      },
      ink: {
        primary: { $type: "color", $value: "{primitive.color.text}" },
        muted: { $type: "color", $value: "{primitive.color.muted}" },
        accent: { $type: "color", $value: "{primitive.color.accent}" },
        onAccent: { $type: "color", $value: "{primitive.color.accentOn}" },
        focus: { $type: "color", $value: "{primitive.color.focus}" },
        danger: { $type: "color", $value: "{primitive.color.danger}" },
        onDanger: { $type: "color", $value: "{primitive.color.dangerOn}" },
      },
    },
    component: {
      button: {
        radius: { $type: "dimension", $value: "{primitive.geometry.radiusControl}" },
        background: { $type: "color", $value: "{semantic.ink.accent}" },
        foreground: { $type: "color", $value: "{semantic.ink.onAccent}" },
      },
      card: {
        radius: { $type: "dimension", $value: "{primitive.geometry.radiusCard}" },
        background: { $type: "color", $value: "{semantic.surface.card}" },
      },
    },
    resolverContexts: {
      default: { theme: "light", motion: dna?.motionPersonality || "precise-restrained" },
      reducedMotion: { duration: "0ms" },
    },
  };

  const resolved = resolveDtcgAliases(dtcg);
  const css = renderTokenCss({
    bg: resolved["semantic.surface.canvas"],
    surface: resolved["semantic.surface.card"],
    raised: resolved["semantic.surface.raised"],
    text: resolved["semantic.ink.primary"],
    muted: resolved["semantic.ink.muted"],
    accent: resolved["semantic.ink.accent"],
    accentOn: resolved["semantic.ink.onAccent"],
    border: resolved["semantic.surface.border"],
    focus: resolved["semantic.ink.focus"],
    danger: resolved["semantic.ink.danger"],
    dangerOn: resolved["semantic.ink.onDanger"],
    displayFamily: resolved["primitive.typography.displayFamily"],
    bodyFamily: resolved["primitive.typography.bodyFamily"],
    monoFamily: resolved["primitive.typography.monoFamily"],
    bodySize: resolved["primitive.typography.bodySize"],
    h1Size: resolved["primitive.typography.h1Size"],
    h2Size: resolved["primitive.typography.h2Size"],
    bodyLeading: resolved["primitive.typography.bodyLeading"],
    displayLeading: resolved["primitive.typography.displayLeading"],
    tracking: resolved["primitive.typography.tracking"],
    space: resolved["primitive.spacing.space"],
    maxWidth: resolved["primitive.spacing.maxWidth"],
    radiusControlPx: geo.radiusControl.numericPx,
    radiusCardPx: geo.radiusCard.numericPx,
    duration: resolved["primitive.material.motionDuration"],
    ease: resolved["primitive.material.motionEase"],
  });

  return {
    schemaVersion: "5.0.0",
    dtcg,
    resolved,
    contrastChecks: pal.contrastChecks,
    css,
  };
}
