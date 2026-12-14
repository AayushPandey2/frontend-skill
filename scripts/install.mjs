import path from "node:path";
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { root, read } from "../engine/core.mjs";
const [dest, provider = "generic"] = process.argv.slice(2);
if (!dest || !Object.hasOwn(read("adapters/providers.json"), provider))
  throw Error("Specify a new skill directory and supported provider");
const target = path.resolve(dest);
fs.mkdirSync(target);
const copy = (src, dst) =>
  fs.cpSync(src, dst, {
    recursive: true,
    filter: (p) => !p.includes("__pycache__"),
  });
copy(root + "/skills/formforge", target);
const cwd = target + "/bundle";
for (const item of [
  "LICENSE",
  "package.json",
  "package-lock.json",
  "catalog",
  "scripts",
  "engine",
  "kit",
  "policy",
  "adapters",
  "skills/formforge",
])
  copy(root + "/" + item, cwd + "/" + item);
execFileSync("npm", ["ci", "--ignore-scripts", "--no-audit", "--no-fund"], {
  cwd,
  stdio: "inherit",
});
execFileSync(process.execPath, ["scripts/doctor.mjs", provider], {
  cwd,
  stdio: "inherit",
});
