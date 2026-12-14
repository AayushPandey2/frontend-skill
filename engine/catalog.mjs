import { creative } from "./creative.mjs";
import fs from "node:fs";
import path from "node:path";
import { read, root, hash } from "./core.mjs";
const source = "https://github.com/AayushPandey2/frontend-skill";
export const sourceText = (p) => fs.readFileSync(path.join(root, p), "utf8");
export function catalog() {
  const m = read("catalog/manifest.json");
  const components = m.components.accepted.map((c) => {
    const meta = read(c.path + "/metadata.json");
    const { provenance: p } = meta;
    const { score, verification_status, ...rest } = c;
    return {
      ...rest,
      category: "components",
      kind: /forms|navigation|cards|dialogs/.test(c.family)
        ? "composite"
        : "primitive",
      states: meta.states,
      accessibility: c.tags.accessibility,
      responsive: meta.responsive_rules,
      dependencies: c.tags.dependencies,
      theme: c.tags.theme,
      density: c.tags.density,
      source: p.source_url || source,
      revision: p.github_commit || c.version,
      hash: hash(c.adapted_files.map(sourceText).join("")),
      fallback: c.fallback_path,
    };
  });
  const visual = Object.entries(m.visual).flatMap(([category, rows]) =>
    rows.map(({ path }) => {
      const v = read(path);
      return {
        ...v,
        path,
        hash: hash(sourceText(path)),
        family: category,
        category,
        role: v.slug,
        version: v.schema_version,
        license:
          v.license ||
          v.provenance?.license ||
          (v.provenance_type === "ORIGINAL_ADAPTATION" ? "MIT" : null),
        revision: v.provenance?.github_commit || v.schema_version,
        source: v.provenance?.github_commit
          ? "https://github.com/uiverse-io/galaxy"
          : source,
        theme: v.theme ? [v.theme] : ["light", "dark"],
        fallback: v.fallback || v.reduced_motion_fallback || "semantic HTML",
      };
    }),
  );
  return [...components, ...visual, ...creative(m)].map((x) => ({
    domains: ["*"],
    frameworks: ["html"],
    geometry: "rounded",
    density: "balanced",
    dependencies: [],
    states: [],
    accessibility: [],
    responsive: "requires viewport test",
    motion_class: "static",
    ...x,
    validation: "unreviewed",
    visual: x.title,
    purpose: x.role,
    cost:
      x.cost ??
      x.adapted_files?.reduce(
        (n, p) => n + Buffer.byteLength(sourceText(p)),
        0,
      ) ??
      Buffer.byteLength(sourceText(x.path)),
  }));
}
export function invalid(x) {
  const errors = [];
  if (x.category === "components") {
    if (x.hash !== x.version_hash) errors.push("source hash");
    if (
      !x.adapted_files?.length ||
      x.adapted_files.slice(0, 2).some(
        (p) =>
          !sourceText(p)
            .replace(/\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->/g, "")
            .trim(),
      )
    )
      errors.push("empty implementation");
  }
  return errors.concat(
    [
      "id",
      "version",
      "category",
      "family",
      "purpose",
      "geometry",
      "density",
      "visual",
      "motion_class",
      "responsive",
      "source",
      "revision",
      "license",
      "hash",
      "fallback",
      "validation",
    ]
      .filter((k) => !x[k])
      .concat(
        [
          "domains",
          "frameworks",
          "dependencies",
          "states",
          "theme",
          "accessibility",
        ].filter((k) => !Array.isArray(x[k])),
        x.cost > 0 ? [] : ["empty implementation"],
      ),
  );
}
