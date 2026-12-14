import path from "node:path";
import fs from "node:fs";
import { randomInt } from "node:crypto";
import { read, write, limits, digest } from "../../engine/core.mjs";
import { session, accessibility } from "../../engine/browser.mjs";
const { tasks, orders } = read("benchmarks/v4/register.json");
if (
  tasks.length < limits.min_development_sites ||
  new Set(tasks.map((t) => t[0])).size !== tasks.length
)
  throw Error("Insufficient distinct tasks");
const out = fs.mkdtempSync(".formforge/trial-"),
  builds = ".formforge/builds";
console.log(out);
const shuffle = (xs) => {
  for (let i = xs.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [xs[i], xs[j]] = [xs[j], xs[i]];
  }
  return xs;
};
const records = [];
for (const round of [1, 2])
  for (const [id, brief, action, result] of tasks) {
    const codes = shuffle(["a", "b", "c"]);
    for (const [i, code] of codes.entries()) {
      const key = code + round;
      if (!orders[key] || !action || !result) throw Error("Invalid task");
      records.push({
        key,
        id,
        brief,
        action,
        result,
        blind: round + "-" + id + "-" + (i + 1),
        observations: [],
      });
    }
  }
await session(builds, async (browser, url) => {
  write(out + "/environment.json", {
    browser: browser.version(),
    node: process.version,
    platform: process.platform,
    arch: process.arch,
  });
  const queue = shuffle([...records]);
  async function worker() {
    while (queue.length) {
      const r = queue.pop(),
        dir = r.key + "/" + r.id,
        local = path.join(builds, dir);
      try {
        r.hash = digest(local);
        if (!fs.existsSync(local + "/index.html")) throw Error("Missing build");
        for (const width of limits.viewport_widths_css_px) {
          const o = { width, errors: [] };
          r.observations.push(o);
          const page = await browser.newPage({
            viewport: { width, height: width < 600 ? 844 : 900 },
            hasTouch: width < 600,
          });
          try {
            page.setDefaultTimeout(3000);
            page.on("pageerror", (e) => o.errors.push(String(e)));
            page.on("response", (res) => {
              if (res.status() >= 400) o.errors.push(res.url());
            });
            await page.goto(url + "/" + dir + "/");
            Object.assign(
              o,
              await page.evaluate(() => ({
                bytes:
                  performance.getEntriesByType("navigation")[0]
                    .encodedBodySize +
                  performance
                    .getEntriesByType("resource")
                    .reduce((s, x) => s + x.encodedBodySize, 0),
                overflow: document.documentElement.scrollWidth - innerWidth,
                structure: [
                  ...document.querySelectorAll(
                    "main,header,section,article,h1,h2,svg,button",
                  ),
                ]
                  .map((x) => x.tagName)
                  .join("/"),
              })),
            );
            if ([390, 1440].includes(width)) {
              const file = out + "/" + r.blind + "-" + width;
              await page.screenshot({ path: file + ".png", fullPage: true });
              o.axe = await accessibility(page);
              const visible = () =>
                page.evaluate(
                  (t) => document.body.innerText.includes(t),
                  r.result,
                );
              const button = page.getByRole("button", {
                name: r.action,
                exact: true,
              });
              const hidden = !(await visible());
              if (width === 390) await button.tap();
              else await button.click();
              await page.waitForTimeout(350);
              o.action = hidden && (await visible());
              await page.screenshot({
                path: file + "-after.png",
                fullPage: true,
              });
            }
          } catch (e) {
            o.errors.push(String(e));
          } finally {
            await page.close();
          }
        }
      } catch (e) {
        r.failure = String(e);
      }
      write(out + "/" + r.blind + ".json", r);
    }
  }
  await Promise.all(Array.from({ length: 4 }, worker));
});
write(out + "/records.json", records);
for (const key of Object.keys(orders)) {
  const group = records.filter((x) => x.key === key);
  const passing = group.filter(
    (x) =>
      !x.failure &&
      x.observations.length === limits.viewport_widths_css_px.length &&
      x.observations.every(
        (o) =>
          !o.errors.length &&
          !o.overflow &&
          (![390, 1440].includes(o.width) ||
            (o.action &&
              !o.axe.some((a) => ["critical", "serious"].includes(a.impact)))),
      ),
  );
  console.log(key, passing.length, group.length);
  if (!group.length || passing.length !== group.length) process.exitCode = 1;
}
