import path from "node:path";
import { session } from "../engine/browser.mjs";
import { limits, write } from "../engine/core.mjs";
const dir = path.resolve(process.argv[2]),
  observations = [];
await session(dir, async (browser, url) => {
  for (const id of ["atrium", "trace"])
    for (const width of limits.viewport_widths_css_px) {
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      await page.goto(url + "/" + id + "/dist/");
      const state = () =>
        page.evaluate(() => {
          const figure = document.querySelector("figure"),
            svg = document.querySelector("svg"),
            button = document.querySelector("button");
          const box = svg.getBoundingClientRect(),
            mark = svg.querySelector("[data-result]"),
            r = mark?.getBoundingClientRect();
          return {
            figure: figure.getBoundingClientRect().top + scrollY,
            button: button.getBoundingClientRect().top + scrollY,
            label: button.innerText,
            active: button.getAttribute("aria-expanded"),
            markVisible:
              !!r &&
              r.width > 0 &&
              r.left >= box.left &&
              r.right <= box.right &&
              r.top >= box.top &&
              r.bottom <= box.bottom &&
              Number(getComputedStyle(mark).opacity) > 0,
          };
        });
      const before = await state();
      const button = page.getByRole("button");
      await button.press("Enter");
      await page.waitForTimeout(550);
      const after = await state();
      await button.press("Space");
      const reset = await state();
      const shift = Math.max(
        Math.abs(after.figure - before.figure),
        Math.abs(after.button - before.button),
      );
      observations.push({
        id,
        width,
        shift,
        annotation: after.markVisible && !before.markVisible,
        returnLabel:
          before.label !== after.label && before.label === reset.label,
        toggle: after.active === "true" && reset.active === "false",
      });
      await page.close();
    }
});
console.table(observations);
write(dir + "/interaction-regression.json", observations);
if (
  observations.some(
    (r) => r.shift > 1 || !r.annotation || !r.returnLabel || !r.toggle,
  )
)
  process.exitCode = 1;
