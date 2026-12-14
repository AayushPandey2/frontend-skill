import path from "node:path";
import { read, write } from "../../engine/core.mjs";
const dir = path.resolve(process.argv[2]);
const { builds } = read("benchmarks/v4/summary.json");
const reviews = read("benchmarks/v4/review.json");
const { tasks } = read("benchmarks/v4/register.json");
const names = { a: "V3 baseline", b: "Taste", c: "V4 candidate" };
const escape = (s) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");
const content = reviews
  .map(({ pair, criticism }) => {
    const [round, id] = pair.split("-");
    const task = tasks.find(([key]) => key === id);
    const cards = builds
      .filter((x) => x.blind.startsWith(pair + "-"))
      .sort((a, b) => a.key.localeCompare(b.key))
      .map((x) => {
        const shot = (mode) =>
          '<a href="' +
          x.blind +
          "-" +
          mode +
          '.png"><img loading="lazy" src="' +
          x.blind +
          "-" +
          mode +
          '.png" alt="' +
          names[x.key[0]] +
          " " +
          mode +
          '"></a>';
        return (
          "<article><h3>" +
          names[x.key[0]] +
          " · Rank " +
          (x.rank + 1) +
          "</h3>" +
          shot(1440) +
          "<div>" +
          shot(390) +
          shot("390-after") +
          "</div><p>" +
          escape(criticism[x.blind.at(-1)]) +
          '</p><a href="../builds/' +
          x.key +
          "/" +
          id +
          '/index.html">Open build ↗</a></article>'
        );
      })
      .join("");
    return (
      '<section id="' +
      pair +
      '"><small>' +
      id.toUpperCase() +
      " / BATCH " +
      round +
      "</small><h2>" +
      escape(task[1]) +
      "</h2><p>" +
      escape(task[2]) +
      " → " +
      escape(task[3]) +
      "</p><main>" +
      cards +
      "</main></section>"
    );
  })
  .join("");
write(
  dir + "/gallery.html",
  `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Formforge / Development trial</title>
<style>body{max-width:1550px;margin:auto;background:#f4f3ee;color:#23251e;font:1rem/1.5 system-ui;padding:4vw}h1,h2{font:400 clamp(2rem,3vw,4rem)/1.1 Georgia;max-width:32ch}small,h3{font:600 .9rem monospace}section{margin-top:4rem;border-top:1px solid #999;padding-top:2rem}main{display:grid;gap:1.25rem;grid-template-columns:repeat(auto-fit,minmax(min(340px,100%),1fr))}article{padding:1.2rem;background:white;border-radius:12px}img{width:100%;border-radius:6px;display:block}div{display:grid;grid-template-columns:1fr 1fr;gap:.5rem;margin-top:.5rem}a{color:#175c38}</style>
<small>FORMFORGE / DISCLOSED DEVELOPMENT SET</small><h1>Blind review results</h1><p>Each group shows desktop, mobile and mobile after activation. Open a capture for full resolution. Ranks reflect one critic per group.</p>${content}</html>`,
);
