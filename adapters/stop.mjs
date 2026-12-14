import fs from "node:fs";
import path from "node:path";
import { run } from "../engine/gate.mjs";
const event = JSON.parse(fs.readFileSync(0, "utf8"));
const dir = path.resolve(process.argv[2] || event.cwd || ".");
let decision = {};
if (!event.stop_hook_active && fs.existsSync(dir + "/.formforge/state.json")) {
  const result = await run(dir, "gate");
  if (result.state !== "ACCEPTED")
    decision = {
      decision: "block",
      reason:
        "Formforge has unresolved evidence. Inspect the gate report. Report blockers honestly.",
    };
}
console.log(JSON.stringify(decision));
