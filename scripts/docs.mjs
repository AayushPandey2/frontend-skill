import fs from "node:fs";
import path from "node:path";
import { read, write, root, policy } from "../engine/core.mjs";
import { catalog } from "../engine/catalog.mjs";
const skill = root + "/skills/formforge";
const guides = [
  "SKILL.md",
  "runtime/v2-contract.md",
  "runtime/agent-builder.md",
  "runtime/agent-checker.md",
];
for (const file of guides) {
  const md = fs.readFileSync(path.join(skill, file), "utf8");
  if (file === "SKILL.md" && md.trim().split("\n").length > 60)
    throw Error("Router exceeds budget");
  for (const title of [
    "TRIGGER ALARM",
    "USE THIS WHEN",
    "DO NOT USE THIS WHEN",
    "REQUIRED INPUTS",
    "PROCEDURE",
    "VERIFICATION GATE",
  ]) {
    if (!md.includes("## " + title + "\n"))
      throw Error(file + " missing " + title);
  }
  const text = md
    .replace(/^---[\s\S]*?---/, "")
    .replace(/```[\s\S]*?```/g, "")
    .replace(/\]\([^)]+\)/g, "]");
  if (/FormForge|Form Forge|\bship it\b/.test(text))
    throw Error(file + " terminology");
  for (const line of text.split("\n"))
    if (!line.startsWith("#") && line.trim().split(/\s+/).length > 20)
      throw Error("Long instruction " + line);
  for (const [, url] of md.matchAll(/\]\(([^)]+)\)/g))
    if (
      !url.startsWith("https:") &&
      !fs.existsSync(path.resolve(skill, path.dirname(file), url))
    )
      throw Error("Broken link " + url);
}
const registry = read("policy/registry.json");
const table = (title, rows) =>
  "# " +
  title +
  "\n\n" +
  rows.map((row) => "- " + row.join(" · ")).join("\n") +
  "\n";
write(
  root + "/policy/INDEX.md",
  table("Policy index", [
    ...Object.values(registry).map((x) => [
      x.id,
      x.inspector,
      x.enforcement,
      x.description,
      x.threshold || "Evidence required",
    ]),
    ...policy.rules.map((x) => [
      x.id,
      "Legacy evaluator",
      x.evaluation_mode,
      x.prohibited,
    ]),
  ]),
);
write(
  root + "/research/architecture.md",
  table("Runtime ownership", Object.entries(read("policy/architecture.json"))) +
    "\n" +
    table("Package commands", Object.entries(read("package.json").scripts)) +
    "\n" +
    table(
      "Catalog families",
      Object.entries(Object.groupBy(catalog(), (x) => x.family)).map(
        ([k, v]) => [k, v.length],
      ),
    ) +
    "\n" +
    table(
      "Baseline migration actions",
      Object.entries(
        Object.groupBy(read("research/migration-plan.json"), (x) => x.action),
      ).map(([k, v]) => [k, v.length]),
    ),
);
console.log(
  "Checked " +
    guides.length +
    " V4 guides. Generated architecture and policy indexes.",
);
