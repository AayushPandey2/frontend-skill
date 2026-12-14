import { catalog, invalid } from "../engine/catalog.mjs";
import { session } from "../engine/browser.mjs";
import { write, root } from "../engine/core.mjs";
const family = process.argv[2],
  items = catalog()
    .filter((x) =>
      family === "creative" ? x.kind === "creative" : x.category === family,
    )
    .map((x) =>
      x.kind === "creative"
        ? {
            ...x,
            preview_path: x.path,
            signature_selectors: [x.category === "svg" ? "svg" : "main"],
          }
        : x,
    );
if (
  !["components", "backgrounds", "creative"].includes(family) ||
  !items.length
)
  throw Error("Unknown or empty gallery");
const dir = ".formforge/gallery/" + family;
write(
  dir + "/index.html",
  "<!doctype html><title>Formforge gallery</title>" +
    items
      .map(
        (x) =>
          "<h2>" +
          x.title +
          "</h2>" +
          (x.preview_path
            ? '<iframe width="440" height="400" loading="lazy" src="../../../' +
              x.preview_path +
              '"></iframe>'
            : "<style>" +
              x.css +
              '</style><div style="height:200px;--ff-border:#abc;--ff-bg:white;--ff-raised:#fda;--ff-accent:green" class="ff-bg-' +
              x.slug +
              '"></div>'),
      )
      .join(""),
);
const results = [];
await session(root, async (browser, url) => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  if (family === "backgrounds")
    await page.goto(url + "/" + dir + "/index.html");
  for (const item of items) {
    const errors = invalid(item);
    if (item.category === "components" && !item.preview_path)
      throw Error("Missing demo");
    const onerror = (e) => errors.push(String(e));
    page.on("pageerror", onerror);
    try {
      if (item.preview_path) await page.goto(url + "/" + item.preview_path);
      const loc = page
        .locator(item.signature_selectors?.[0] || ".ff-bg-" + item.slug)
        .first();
      if (!(await loc.isVisible())) errors.push("Invisible preview");
      if (
        !item.preview_path &&
        (await loc.evaluate(
          (e) => getComputedStyle(e).backgroundImage === "none",
        ))
      )
        errors.push("No background image");
      if (item.kind === "creative") {
        if (item.category === "svg") {
          const box = await loc.evaluate((e) => {
            const b = e.getBBox();
            return b.width * b.height;
          });
          if (!box) errors.push("Empty SVG bounds");
        } else if (item.slug === "rotary-dial-picker") {
          await page.getByRole("listbox").press("ArrowRight");
          if ((await page.locator("#native").inputValue()) !== "25")
            errors.push("Dial value did not change");
        } else if (item.slug === "operational-queue") {
          const first = page.locator("details").first();
          await first.locator("summary").click();
          if (!(await first.evaluate((e) => e.open)))
            errors.push("Disclosure did not open");
        }
        await page.emulateMedia({ reducedMotion: "reduce" });
        await page.waitForTimeout(120);
        const running = await page.evaluate(
          () =>
            document.getAnimations().filter((x) => x.playState === "running")
              .length,
        );
        if (running) errors.push("Animation still running in reduced motion");
        await page.emulateMedia({ reducedMotion: "no-preference" });
        results.push({
          id: item.id,
          hash: item.hash,
          probe: "render and reduced motion",
          errors,
        });
        continue;
      }
      const button = loc
        .locator(
          "textarea:visible,select:visible,button:visible:not(:disabled),summary:visible,input:visible:not(:disabled):not([type=radio]:checked),a[href]:visible",
        )
        .first();
      let probe = "render";
      if (await button.count()) {
        const state = () =>
          page.evaluate(() =>
            [
              document.body.innerText,
              document.querySelector(".preview-stage")?.innerHTML,
              [...document.querySelectorAll("input,textarea,select")].map(
                (x) => [x.value, x.checked],
              ),
            ].join(),
          );
        const before = await state();
        const type = await button.getAttribute("type");
        if (await button.evaluate((e) => e.matches("select")))
          await button.selectOption({ index: 1 });
        else if (await button.evaluate((e) => e.matches("textarea")))
          await button.fill("Example");
        else if (type === "date") await button.fill("2027-01-04");
        else if (type === "file")
          await button.setInputFiles({
            name: "test.txt",
            mimeType: "text/plain",
            buffer: Buffer.from("example"),
          });
        else if (type === "number") await button.fill("77");
        else if (
          await button.evaluate((e) =>
            e.matches(
              "input:not([type]),input:is([type=text],[type=email],[type=search],[type=password])",
            ),
          )
        )
          await button.fill("test", { timeout: 800 });
        else await button.click({ timeout: 800 });
        await page.waitForTimeout(60);
        probe =
          before !== (await state()) ? "change observed" : "unverified action";
      }
      if (probe === "unverified action")
        errors.push("No observed state change");
      results.push({ id: item.id, hash: item.hash, probe, errors });
    } catch (e) {
      results.push({ id: item.id, errors: errors.concat(String(e)) });
    } finally {
      page.off("pageerror", onerror);
    }
  }
});
write(dir + "/results.json", results);
const failures = results.filter((r) => r.errors.length);
console.log({
  rendered: results.length,
  failed: failures.length,
  unverified: results.filter((r) => r.probe === "unverified action").length,
});
if (failures.length) {
  console.error(failures.slice(0, 3));
  process.exitCode = 1;
}
