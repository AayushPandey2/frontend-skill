import fs from "node:fs";
import path from "node:path";
import { badArgs } from "../core/errors.mjs";
import { writeAtomic } from "../core/io.mjs";
import { detectProjectAdapter } from "../compiler/adapters.mjs";

const SCAN_EXTS = new Set([".css", ".html", ".htm", ".js", ".mjs", ".jsx", ".tsx", ".vue", ".svelte", ".astro"]);
const IGNORE_DIRS = new Set(["node_modules", ".git", ".formforge", "dist", ".next", ".svelte-kit"]);

function collectSourceFiles(rootDir) {
  const files = [];
  function walk(dir) {
    for (const entry of fs.readdirSync(dir)) {
      if (IGNORE_DIRS.has(entry)) continue;
      const full = path.join(dir, entry);
      const st = fs.lstatSync(full);
      if (st.isSymbolicLink()) continue;
      if (st.isDirectory()) walk(full);
      else if (SCAN_EXTS.has(path.extname(entry).toLowerCase())) files.push(full);
    }
  }
  walk(rootDir);
  return files.sort();
}

export function extractDesignDoc({ projectRoot, outPath = null } = {}) {
  if (!projectRoot) throw badArgs("extract-design requires --project PATH");
  const absProject = path.resolve(projectRoot);
  if (!fs.existsSync(absProject)) {
    throw badArgs(`Project root does not exist: ${projectRoot}`);
  }

  const stack = detectProjectAdapter(absProject);
  const files = collectSourceFiles(absProject);
  const customProps = new Map();
  const colors = new Map();
  const fontFamilies = new Set();
  const radii = new Set();
  const components = [];

  for (const full of files) {
    const rel = path.relative(absProject, full).split(path.sep).join("/");
    const text = fs.readFileSync(full, "utf8");

    if (/(?:components?|pages?|views?|app)\//i.test(rel) || /\.(?:jsx|tsx|vue|svelte|astro)$/i.test(rel)) {
      components.push(rel);
    }

    for (const m of text.matchAll(/(--[a-zA-Z0-9_-]+)\s*:\s*([^;{}\n]+)/g)) {
      customProps.set(m[1], m[2].trim());
    }
    for (const m of text.matchAll(/#(?:[0-9a-fA-F]{3,8})\b/g)) {
      const hex = m[0].toLowerCase();
      colors.set(hex, (colors.get(hex) || 0) + 1);
    }
    for (const m of text.matchAll(/font-family\s*:\s*([^;{}\n]+)/gi)) {
      fontFamilies.add(m[1].trim());
    }
    for (const m of text.matchAll(/border-radius\s*:\s*([^;{}\n]+)/gi)) {
      radii.add(m[1].trim());
    }
  }

  const topColors = [...colors.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 16);
  const propEntries = [...customProps.entries()].sort((a, b) => a[0].localeCompare(b[0]));

  const lines = [
    `# DESIGN.md — ${path.basename(absProject)}`,
    "",
    `- **Detected Stack:** \`${stack}\``,
    `- **Scanned Source Files:** \`${files.length}\``,
    `- **Extracted CSS Custom Properties:** \`${propEntries.length}\``,
    "",
    "## Design Tokens (Custom Properties)",
    "",
    propEntries.length
      ? propEntries.slice(0, 40).map(([k, v]) => `- \`${k}\`: \`${v}\``).join("\n")
      : "- _No CSS custom properties found._",
    "",
    "## Observed Color Palette",
    "",
    topColors.length
      ? topColors.map(([hex, count]) => `- \`${hex}\` (${count} occurrence${count === 1 ? "" : "s"})`).join("\n")
      : "- _No hex color literals found._",
    "",
    "## Typography & Geometry",
    "",
    `- **Font Families:** ${fontFamilies.size ? [...fontFamilies].slice(0, 8).map((f) => `\`${f}\``).join(", ") : "_none detected_"}`,
    `- **Border Radii:** ${radii.size ? [...radii].slice(0, 10).map((r) => `\`${r}\``).join(", ") : "_none detected_"}`,
    "",
    "## Component & Page Inventory",
    "",
    components.length
      ? components.slice(0, 50).map((c) => `- \`${c}\``).join("\n")
      : "- _No component or page modules matched._",
    "",
  ];

  const dest = path.resolve(outPath || path.join(absProject, "DESIGN.md"));
  writeAtomic(dest, lines.join("\n"));

  return {
    ok: true,
    projectRoot: absProject,
    outPath: dest,
    stack,
    fileCount: files.length,
    tokenCount: propEntries.length,
    colors: topColors.map(([hex, count]) => ({ hex, count })),
    fontFamilies: [...fontFamilies],
    radii: [...radii],
    components,
  };
}
