import { session } from "../../engine/browser.mjs";
import { read, write } from "../../engine/core.mjs";
import path from "node:path";
import fs from "node:fs";
const dir = path.resolve(process.argv[2]);
const records = read(dir + "/records.json");
const target = dir + "/blind";
fs.mkdirSync(target);
await session(dir, async (browser, url) => {
  const page = await browser.newPage({
    viewport: { width: 1700, height: 900 },
  });
  for (const key of new Set(records.map((x) => x.blind.slice(0, -2)))) {
    const group = records.filter((r) => r.blind.startsWith(key + "-"));
    write(
      target + "/" + key + ".txt",
      [group[0].brief, group[0].action, group[0].result].join("\n"),
    );
    const img = (r, w, after = "") =>
      '<img width="' +
      (w === 390 ? 203 : 550) +
      '" alt="Capture unavailable" src="' +
      url +
      "/" +
      r.blind +
      "-" +
      w +
      after +
      '.png">';
    await page.setContent(
      "<style>body{display:flex;gap:12px;background:#888;font:22px Arial}img{vertical-align:top;display:block;margin-bottom:5px}</style>" +
        group
          .map(
            (r) =>
              "<section>" +
              r.blind.slice(-1) +
              img(r, 1440) +
              '<div style="display:flex;gap:8px">' +
              img(r, 390) +
              img(r, 390, "-after") +
              "</div></section>",
          )
          .join(""),
    );
    await page.screenshot({
      path: target + "/" + key + ".png",
      fullPage: true,
    });
  }
});
