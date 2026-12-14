import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { chromium } from "playwright";
import { read, root, limits } from "../engine/core.mjs";
import { catalog, invalid } from "../engine/catalog.mjs";
const provider = process.argv[2] || "generic",
  capabilities = read("adapters/providers.json")[provider];
if (!capabilities || Number(process.versions.node.split(".")[0]) < 22)
  throw Error("Unsupported provider or Node version");
const python = execFileSync(
  "python3",
  ["-c", "import sys; assert sys.version_info >= (3,10);print(sys.version)"],
  { encoding: "utf8" },
);
const test = fs.mkdtempSync(path.join(process.cwd(), ".ff-write-"));
fs.rmdirSync(test);
const items = catalog();
if (
  !items.length ||
  items.some((x) => invalid(x).length) ||
  !limits.viewport_widths_css_px.length
)
  throw Error("Check catalog and policy");
if (!fs.existsSync(path.join(root, "skills/formforge/SKILL.md")))
  throw Error("Missing skill");
const browser = await chromium.launch();
console.log({
  root,
  platform: os.platform(),
  node: process.version,
  python,
  axe: import.meta.resolve("axe-core"),
  browser: browser.version(),
  items: items.length,
  provider,
  capabilities,
});
await browser.close();
