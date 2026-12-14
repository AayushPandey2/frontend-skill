import path from "node:path";
import fs from "node:fs";
import { read, write, limits, hash } from "./core.mjs";
import { session, accessibility } from "./browser.mjs";
import { snapshot, trackGPU } from "./inspectors/dom.mjs";
import { findings } from "./inspectors/rules.mjs";
import { sourceText } from "./catalog.mjs";
import { artifacts } from "./artifacts.mjs";
import { system } from "../kit/system.mjs";
import { plan } from "./select.mjs";
export function checkPlan(dir, expected) {
  return Object.entries(expected).every(([name, x]) => {
    const file = path.join(dir, name);
    return (
      fs.existsSync(file) &&
      hash(x) ===
        hash(
          name.endsWith(".json") ? read(file) : fs.readFileSync(file, "utf8"),
        )
    );
  });
}
export function tasks(input) {
  if (!input.routes?.length) throw Error("Empty route list");
  for (const r of input.routes) {
    if (
      !r.path?.startsWith("/") ||
      r.path.startsWith("//") ||
      !r.assertions?.length
    )
      throw Error("Missing route or empty functional assertions");
    for (const a of r.assertions)
      if (!a.selector || !a.expect || !a.reference)
        throw Error("Incomplete functional assertion");
  }
  return input.routes;
}
async function interaction(page, a, dir, mobile) {
  const loc = page.locator(a.selector),
    record = { ...a, pass: false };
  try {
    const sample = () =>
      loc.evaluate((e) => {
        const s = getComputedStyle(e);
        return [s.transform, s.backgroundColor, s.boxShadow, s.opacity];
      });
    const before = await sample();
    const text = () =>
      page.evaluate((t) => document.body.innerText.includes(t), a.expect);
    const initial = await text();
    const ref = await loc.evaluate(
      (e) => e.closest("[data-reference]")?.dataset.reference,
    );
    await loc.hover();
    await page.waitForTimeout(45);
    const mid = await sample();
    await page.screenshot({ path: dir + "/hover.png" });
    await page.mouse.move(0, 0);
    await loc.hover();
    await page.waitForTimeout(320);
    const end = await sample();
    record.delta = before.some(
      (x, i) => x !== mid[i] && x !== end[i] && mid[i] !== end[i],
    );
    await page.mouse.move(0, 0);
    await page.waitForTimeout(35);
    await loc.hover();
    await page.waitForTimeout(320);
    record.interrupted =
      (await loc.isEnabled()) &&
      (await loc.isVisible()) &&
      JSON.stringify(await sample()) === JSON.stringify(end);
    record.trace = { before, mid, end };
    if (mobile) await loc.tap();
    else await loc.click();
    await page.waitForTimeout(300);
    record.pass = !initial && (await text()) && ref === a.reference;
    await page.screenshot({ path: dir + "/result.png", fullPage: true });
  } catch (e) {
    record.error = String(e);
  }
  return record;
}
export async function audit(project, out) {
  const brief = read(project + "/brief.json"),
    routes = tasks(brief),
    p = plan(brief),
    expected = artifacts(p);
  const planValid =
    !p.escalation.length && checkPlan(project + "/plan", expected);
  const build = project + "/dist";
  const rules = read("policy/registry.json");
  const report = [];
  await session(build, async (browser, url) => {
    for (const [i, r] of routes.entries())
      for (const width of limits.viewport_widths_css_px) {
        const dir = out + "/" + i + "/" + width,
          mobile = width < 768;
        const page = await browser.newPage({
          viewport: { width, height: 900 },
          hasTouch: mobile,
          recordVideo: { dir: dir + "/video", size: { width, height: 900 } },
        });
        const errors = [];
        page.setDefaultTimeout(2400);
        page.on("pageerror", (e) => errors.push(String(e)));
        page.on("response", (res) => {
          if (res.status() >= 400) errors.push(res.url());
        });
        await page.addInitScript(trackGPU);
        try {
          await page.goto(url + r.path);
          const s = await page.evaluate(snapshot);
          const coverage = new Set(r.assertions.map((a) => a.selector));
          Object.assign(s, {
            width,
            route: r.path,
            conditions: { touch: mobile, height: 900 },
            evidence: dir + "/snapshot.json",
            planValid,
            errors,
            actions: [],
            verified: [],
            background:
              "ff-bg-" +
              p.selected.find((x) => x.category === "backgrounds")?.slug,
          });
          await page.screenshot({ path: dir + "/before.png", fullPage: true });
          s.axe = await accessibility(page);
          await page.keyboard.press("Tab");
          s.keyboard = await page.evaluate(
            () =>
              document.activeElement !== document.body &&
              document.activeElement.matches(":focus-visible"),
          );
          for (const [n, a] of r.assertions.entries())
            s.actions.push(await interaction(page, a, dir + "/" + n, mobile));
          await page.screenshot({ path: dir + "/after.png", fullPage: true });
          s.captured = ["before", "after"].every(
            (name) => fs.statSync(dir + "/" + name + ".png").size > 0,
          );
          const after = await page.evaluate(snapshot);
          s.axe.push(...(await accessibility(page)));
          s.contexts = Math.max(s.contexts, after.contexts);
          s.animations = Math.max(s.animations, after.animations);
          s.images.push(...after.images);
          s.afterOverflow = after.overflow;
          s.surfaces.push(...after.surfaces);
          const tokens = build + "/design-tokens.css";
          const tokenUse = await page.evaluate(() => {
            const root = getComputedStyle(document.documentElement);
            const inline = document.createElement("span");
            inline.style.fontFamily = "var(--ff-disp)";
            document.body.append(inline);
            const valid =
              !!root.getPropertyValue("--ff-disp") &&
              getComputedStyle(inline).fontFamily ===
                getComputedStyle(document.querySelector("h1") || document.body)
                  .fontFamily;
            inline.remove();
            return (
              valid &&
              [...document.styleSheets].some((sheet) =>
                sheet.href?.endsWith("/design-tokens.css"),
              )
            );
          });
          s.planValid =
            planValid &&
            fs.existsSync(tokens) &&
            fs.readFileSync(tokens, "utf8") === system(p.selected) &&
            tokenUse;
          const active = await page.evaluate(() =>
            [...document.styleSheets].flatMap((x) =>
              [...x.cssRules].map((r) => r.cssText),
            ),
          );
          const notices = fs.existsSync(build + "/NOTICE.txt")
            ? fs.readFileSync(build + "/NOTICE.txt", "utf8")
            : "";
          const ui = p.selected.filter((x) => x.category === "components");
          s.credits =
            ui.length > 0 &&
            ui.every((x) => notices.includes(x.license_notice));
          for (const x of ui) {
            const file = build + "/" + x.id + ".css";
            if (
              !fs.existsSync(file) ||
              fs.readFileSync(file, "utf8") !== sourceText(x.adapted_files[1])
            )
              continue;
            const applied = await page.evaluate(
              (id) =>
                [...document.styleSheets].some(
                  (sheet) =>
                    sheet.href?.endsWith("/" + id + ".css") &&
                    !sheet.disabled &&
                    matchMedia(sheet.media.mediaText || "all").matches,
                ),
              x.id,
            );
            if (!applied) continue;
            const sel = x.signature_selectors[0];
            const loc = page.locator(sel);
            if (
              (await loc.count()) !== 1 ||
              !(await loc.isVisible()) ||
              !active.some((rule) => rule.startsWith(sel))
            )
              continue;
            if (
              s.actions.some(
                (a) =>
                  a.reference === x.id &&
                  a.pass &&
                  a.delta &&
                  a.trace.before[0] !== a.trace.end[0],
              ) &&
              (await loc.locator("[data-ff-trigger]").count()) === 1
            )
              s.verified.push(x.id);
          }
          if (
            coverage.size !== r.assertions.length ||
            s.controls.length !== r.assertions.length ||
            after.controls.length !== s.controls.length
          )
            s.verified = [];
          s.stress = [];
          await page.emulateMedia({ reducedMotion: "reduce" });
          await page.reload();
          for (const a of r.assertions) {
            await page.locator(a.selector).hover();
            await page.locator(a.selector).click();
          }
          s.reduced = await page.evaluate(
            () => document.getAnimations().length,
          );
          await page.evaluate(() => {
            document.documentElement.style.fontSize = "200%";
            for (const e of document.querySelectorAll("h1,nav a,button"))
              e.textContent += " Erweiterte Beschriftung ".repeat(4);
          });
          s.stress.push(
            await page.evaluate(
              () => document.documentElement.scrollWidth - innerWidth,
            ),
          );
          await page.setViewportSize({ width: 900, height: width });
          s.stress.push(
            await page.evaluate(
              () => document.documentElement.scrollWidth - innerWidth,
            ),
          );
          write(s.evidence, s, "wx");
          report.push(...findings(s, rules));
        } finally {
          await page.context().close();
        }
      }
  });
  write(out + "/report.json", report, "wx");
  return report;
}
