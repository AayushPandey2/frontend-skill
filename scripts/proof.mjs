import fs from "node:fs";
import path from "node:path";
import { write } from "../engine/core.mjs";
import { plan } from "../engine/select.mjs";

import { compose } from "../kit/compose.mjs";
import { run } from "../engine/gate.mjs";
const parent = path.resolve(process.argv[2] || ".formforge/proofs");
for (const [id, brief, content] of [
  [
    "atrium",
    "Architecture portfolio. Explore a courtyard plan.",
    {
      name: "Orla Architecture",
      series: "Housing studies",
      footer: "Courtyard series · schematic design",
      title: "A room of sky",
      label: "Court House / Study 01",
      action: "View plan",
      detail:
        "Four rooms wrap an open garden. A covered walk connects them through the shaded side of the court.",
      result: "Atrium plan · The east passage opens into the garden.",
      alt: "Four rooms surrounding a planted central court",
      caption: "Concept drawing · Ground floor",
      drawing:
        '<defs><pattern id="hatch" width="4" height="4" patternUnits="userSpaceOnUse"><path d="M0 4L4 0" stroke-width=".4"/></pattern></defs><path fill="url(#hatch)" d="M25 30H120V250H25ZM280 110H375V330H280Z"/><path stroke-width=".6" d="M16 10V350M384 10V350M5 20H395M5 340H395M75 110V215H45V110Z M303 221H349V240H303Z M125 287H249V300H125Z"/><path stroke-width="5" d="M25 30H375V330H25ZM280 153V110H120V250H280V199M120 30V110M280 250V330M25 250H120M280 110H375"/><path stroke-dasharray="4 4" d="M102 92H298V268H102Z"/><circle cx="188" cy="164" r="34"/><circle cx="230" cy="197" r="22"/><g data-result><path data-route pathLength="1" stroke-width="6" d="M365 177H257l16 -12m-16 12 16 12"/><rect x="217" y="51" width="146" height="38" rx="7" fill="var(--ff-surface)"/><text x="225" y="76">East passage</text><path d="M320 89V162"/></g>',
    },
  ],
  [
    "trace",
    "AI developer platform. Run a sample classification trace.",
    {
      name: "Relay",
      series: "Developer playground",
      footer: "Illustrative model · runs on this device",
      title: "Inspect a prediction",
      label: "Relay / Local simulation",
      action: "Run sample",
      detail:
        "Classify “Find a train to Kyoto” and inspect the route from input to label.",
      result: "Label: travel",
      caption: "Illustrative classification paths",
      alt: "Input branches converge on the travel label",
      drawing:
        '<style>svg text{paint-order:stroke;stroke:var(--ff-text);stroke-width:6px;stroke-linejoin:round}</style><text x="16" y="38">01   Find a train to Kyoto</text><path opacity=".4" d="M18 64H380M40 90C40 145 330 94 330 190M40 90C40 148 194 98 194 190M40 90V190M40 190C40 280 190 210 190 302M194 190V302M330 190C330 275 190 215 190 302"/><text x="12" y="179">train</text><text x="171" y="179">time</text><text x="309" y="179">cost</text><g data-result><path data-route pathLength="1" stroke-width="5" d="M40 76V144M40 196C40 272 190 215 190 302"/><circle cx="190" cy="302" r="8" fill="currentColor"/><text x="115" y="342">Label: travel</text><text x="86" y="122">02   Keyword match</text></g>',
    },
  ],
]) {
  const project = parent + "/" + id;
  const input = {
    brief,
    action: content.action,
    families: ["buttons"],
    motionClass: "gesture",
  };
  const p = plan(input);
  input.routes = [
    {
      path: "/",
      assertions: [
        {
          selector: "button",
          expect: content.result,
          reference: p.selected.find((x) => x.family === "buttons").id,
        },
      ],
    },
  ];
  write(project + "/brief.json", input);
  const prepared = await run(project, "prepare");
  if (prepared.state !== "IMPLEMENTING") throw Error(JSON.stringify(prepared));
  compose(p, content, project + "/src");
  fs.cpSync(project + "/src", project + "/dist", { recursive: true });
  const status = await run(project, "audit");
  console.log(status);
  if (
    status.state !== "BLOCKED" ||
    status.reason !== "Independent signed review required"
  )
    process.exitCode = 1;
}
