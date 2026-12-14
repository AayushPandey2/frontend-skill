import path from "node:path";
import fs from "node:fs";
import { root, hash } from "./core.mjs";
export function creative(manifest) {
  return [...manifest.assets_svg, ...manifest.laboratory_recipes].map(
    (record) => {
      const text = fs.readFileSync(path.join(root, record), "utf8");
      const field = (k) =>
        text
          .match(new RegExp("^" + k + ": (.+)$", "m"))?.[1]
          .replaceAll('"', "");
      const svg = field("kind") === "asset";
      const folder = path.dirname(record),
        slug = path.basename(folder);
      const file = path.join(folder, field(svg ? "file" : "entrypoint"));
      const family = svg
        ? "svg"
        : slug.startsWith("scroll-")
          ? "scenes"
          : slug.includes("hero")
            ? "heroes"
            : slug.includes("queue")
              ? "product-ui"
              : slug.includes("spotlight") || slug.includes("blur")
                ? "effects"
                : slug.includes("surface")
                  ? "surfaces"
                  : "moments";
      const files = fs
        .readdirSync(path.join(root, folder))
        .sort()
        .filter((p) => !p.endsWith(".md"))
        .map((p) => path.join(folder, p));
      const raw = files.map((p) => fs.readFileSync(path.join(root, p), "utf8"));
      return {
        id: field("id"),
        title: field("title"),
        role: field("summary"),
        category: family,
        family,
        slug,
        path: file,
        kind: "creative",
        version: field("schema_version") || manifest.schema_version,
        source: field("source_url"),
        revision: manifest.schema_version,
        license: field("license") || (svg ? "MIT" : null),
        theme: ["light", "dark"],
        hash: hash(raw),
        files,
        motion_class: field("animation_engine") || "interactive",
        fallback: raw.some((x) => x.includes("prefers-reduced-motion"))
          ? file
          : field("compatibility"),
        responsive: "Inspect at policy widths",
        accessibility: svg ? ["decorative"] : [],
        states: [],
        cost: raw.reduce((n, x) => n + Buffer.byteLength(x), 0),
      };
    },
  );
}
