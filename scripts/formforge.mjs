#!/usr/bin/env node
import path from "node:path";
import { parseArgs } from "node:util";
import { write, read } from "../engine/core.mjs";
import { catalog } from "../engine/catalog.mjs";
import { plan } from "../engine/select.mjs";
import { artifacts } from "../engine/artifacts.mjs";
const [cmd, arg, out] = process.argv.slice(2);
if (cmd === "resolve") {
  const { values: v } = parseArgs({
    args: process.argv.slice(3),
    options: Object.fromEntries(
      ["brief", "families", "motion-profile", "motion-class", "top"].map(
        (k) => [k, { type: "string" }],
      ),
    ),
  });
  const items = catalog(),
    families = v.families.split(","),
    p = plan(
      {
        brief: v.brief,
        families,
        motion: v["motion-profile"] || "product",
        motionClass: v["motion-class"],
      },
      items,
    );
  const candidates_by_family = Object.fromEntries(
    families.map((k) => [
      k,
      p.evaluations[k]
        .filter((x) => !x.fail.length)
        .slice(0, Number(v.top || 3))
        .map((r) => {
          const x = items.find((y) => y.id === r.id);
          return {
            ...x,
            sourcePath: x.path,
            sourceHash: x.version_hash,
            fit_score: r.fit_score,
          };
        }),
    ]),
  );
  console.log(
    JSON.stringify({
      brief: v.brief,
      motion_profile: p.brief.motion,
      candidates_by_family,
      escalate_research: !!p.escalation.length,
      escalation_reasons: p.escalation,
    }),
  );
} else if (cmd === "plan") {
  const p = plan(arg.endsWith(".json") ? read(path.resolve(arg)) : arg),
    dir = path.resolve(out);
  const files = artifacts(p);
  for (const [k, v] of Object.entries(files)) write(path.join(dir, k), v);
  if (p.escalation.length) process.exitCode = 2;
  const refs = files["reference-plan.json"];
  console.log(
    JSON.stringify({ selected: refs.map((x) => x.id), research: p.escalation }),
  );
} else if (["prepare", "audit", "gate"].includes(cmd)) {
  const { run } = await import("../engine/gate.mjs");
  const status = await run(path.resolve(arg), cmd);
  console.log(JSON.stringify(status));
  if (status.state !== (cmd === "prepare" ? "IMPLEMENTING" : "ACCEPTED"))
    process.exitCode = 1;
} else throw Error("Unknown command");
