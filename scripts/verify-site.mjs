#!/usr/bin/env node
/**
 * Real-browser site verification harness using local Playwright, axe-core, and inspect.js.
 * Tests 360, 768, 1280, 1440 viewports, keyboard navigation, reduced-motion, contrast/a11y,
 * and task-specific functional interactions. Saves desktop-1440.png & mobile-360.png.
 */
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const { chromium } = require(path.join(ROOT, 'node_modules/playwright'));
const axeSource = fs.readFileSync(path.join(ROOT, 'node_modules/axe-core/axe.min.js'), 'utf8');
const inspectSource = fs.readFileSync(path.join(ROOT, 'skills/formforge/scripts/inspect.js'), 'utf8');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2'
};

function startStaticServer(dir) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      let filePath = path.join(dir, urlPath === '/' ? 'index.html' : urlPath);
      if (!filePath.startsWith(dir)) {
        res.writeHead(403); res.end('Forbidden'); return;
      }
      if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
        filePath = path.join(filePath, 'index.html');
      }
      if (!fs.existsSync(filePath)) {
        res.writeHead(404); res.end('Not found'); return;
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

async function runAssertions(page, assertions = []) {
  const outcomes = [];
  for (const step of assertions) {
    const rec = { step, pass: false, detail: '' };
    try {
      if (step.type === 'click_text') {
        const loc = page.getByRole('button', { name: new RegExp(step.text, 'i') })
          .or(page.getByRole('tab', { name: new RegExp(step.text, 'i') }))
          .or(page.getByRole('link', { name: new RegExp(step.text, 'i') }))
          .or(page.locator(`label:has-text("${step.text}")`));
        await loc.first().click({ timeout: 3000 });
        if (step.expect_text) {
          const bodyText = await page.locator('body').innerText();
          rec.pass = bodyText.includes(step.expect_text);
          rec.detail = rec.pass ? `Found "${step.expect_text}"` : `Missing "${step.expect_text}"`;
        } else if (step.expect_count_selector) {
          const cnt = await page.locator(step.expect_count_selector).count();
          rec.pass = cnt === step.expect_count;
          rec.detail = `Count=${cnt} (expected ${step.expect_count})`;
        } else {
          rec.pass = true;
        }
      } else if (step.type === 'click_selector' || step.type === 'click_first') {
        const el = page.locator(step.selector).first();
        await el.click({ timeout: 3000 });
        if (step.expect_checked) {
          const checked = await el.evaluate((n) => {
            const inp = n.matches('input') ? n : n.querySelector('input');
            return inp ? inp.checked : n.getAttribute('aria-checked') === 'true';
          });
          rec.pass = Boolean(checked);
          rec.detail = `checked=${checked}`;
        } else if (step.expect_aria_checked) {
          const v = await el.getAttribute('aria-checked');
          rec.pass = v === step.expect_aria_checked;
          rec.detail = `aria-checked=${v}`;
        } else if (step.expect_text) {
          try {
            await page.waitForFunction((t) => document.body.innerText.includes(t), step.expect_text, { timeout: 1500 });
          } catch {}
          const bodyText = await page.locator('body').innerText();
          rec.pass = bodyText.includes(step.expect_text);
          rec.detail = rec.pass ? `Found "${step.expect_text}"` : `Missing "${step.expect_text}"`;
        } else if (step.expect_text_in) {
          try {
            await page.waitForFunction(
              ({ sel, txt }) => {
                const node = document.querySelector(sel);
                return node && node.innerText.includes(txt);
              },
              { sel: step.expect_text_in.selector, txt: step.expect_text_in.text },
              { timeout: 1500 }
            );
          } catch {}
          const t = await page.locator(step.expect_text_in.selector).first().innerText();
          rec.pass = t.includes(step.expect_text_in.text);
          rec.detail = `text="${t.trim()}"`;
        } else if (step.expect_visible) {
          const vis = await page.locator(step.expect_visible).isVisible();
          let escClosed = true;
          if (step.press_escape_closes) {
            await page.keyboard.press('Escape');
            escClosed = !(await page.locator(step.expect_visible).isVisible());
          }
          rec.pass = vis && escClosed;
          rec.detail = `visible=${vis}, escClosed=${escClosed}`;
        } else {
          rec.pass = true;
        }
      } else if (step.type === 'type') {
        await page.locator(step.selector).fill(step.value);
        if (step.expect_count_selector) {
          const cnt = await page.locator(step.expect_count_selector).count();
          rec.pass = cnt === step.expect_count;
          rec.detail = `Count=${cnt} (expected ${step.expect_count})`;
        } else if (step.expect_text) {
          const bodyText = await page.locator('body').innerText();
          const valText = await page.locator(step.selector).first().inputValue().catch(() => '');
          rec.pass = bodyText.includes(step.expect_text) || valText.includes(step.expect_text);
          rec.detail = rec.pass ? `Found "${step.expect_text}"` : `Missing "${step.expect_text}"`;
        }
      } else if (step.type === 'press_escape') {
        await page.keyboard.press('Escape');
        if (step.expect_hidden) {
          rec.pass = !(await page.locator(step.expect_hidden).isVisible());
          rec.detail = `hidden=${rec.pass}`;
        } else rec.pass = true;
      } else if (step.type === 'submit_empty') {
        await page.locator(`${step.form} [type="submit"]`).first().click();
        const inv = await page.locator(step.form).evaluate((f) =>
          f.querySelectorAll(':invalid, [aria-invalid="true"], [data-error]:not([hidden])').length > 0 || !f.checkValidity()
        );
        rec.pass = step.expect_invalid ? inv : !inv;
        rec.detail = `invalidState=${inv}`;
      } else if (step.type === 'fill_submit') {
        for (const [sel, val] of Object.entries(step.fields || {})) {
          await page.locator(sel).fill(val);
        }
        await page.locator(`${step.form} [type="submit"]`).first().click();
        if (step.expect_visible) {
          rec.pass = await page.locator(step.expect_visible).isVisible();
          rec.detail = `visible=${rec.pass}`;
        } else if (step.expect_text) {
          const bodyText = await page.locator('body').innerText();
          rec.pass = bodyText.includes(step.expect_text);
          rec.detail = rec.pass ? `Found "${step.expect_text}"` : `Missing "${step.expect_text}"`;
        } else {
          rec.pass = true;
        }
      }
    } catch (err) {
      rec.pass = false;
      rec.detail = String(err.message || err).slice(0, 160);
    }
    outcomes.push(rec);
  }
  return outcomes;
}

export async function verifySiteDir(siteDir, { outDir = siteDir, assertions = [], viewports = [320, 390, 768, 1024, 1440] } = {}) {
  const absSiteDir = path.resolve(siteDir);
  const absOutDir = path.resolve(outDir);
  fs.mkdirSync(absOutDir, { recursive: true });
  const { server, baseUrl } = await startStaticServer(absSiteDir);
  const browser = await chromium.launch();
  const report = {
    siteDir: path.relative(ROOT, absSiteDir),
    verifiedAt: new Date().toISOString(),
    viewports: {},
    consoleErrors: [],
    pageErrors: [],
    keyboard: { tabStopsTested: 0, focusVisibleFound: false, trapDetected: false },
    reducedMotion: { pass: false, runningAnimations: -1 },
    interactions: [],
    axe: { critical: 0, serious: 0, moderate: 0, minor: 0, violations: [] },
    pass: false
  };

  try {
    for (const width of viewports) {
      const height = width < 600 ? 844 : 900;
      const context = await browser.newContext({ viewport: { width, height } });
      const page = await context.newPage();
      const vpConsole = [];
      const vpPageErr = [];
      page.on('console', (m) => { if (m.type() === 'error') vpConsole.push(m.text()); });
      page.on('pageerror', (e) => vpPageErr.push(String(e)));

      await page.goto(baseUrl, { waitUntil: 'load' });
      await page.waitForTimeout(120);
      const probe = await page.evaluate(inspectSource);

      report.consoleErrors.push(...vpConsole.map((t) => ({ width, text: t })));
      report.pageErrors.push(...vpPageErr.map((t) => ({ width, text: t })));
      report.viewports[width] = {
        overflow: probe.overflow,
        findings: probe.findings,
        runningAnimations: probe.runningAnimations,
        domNodes: await page.locator('*').count()
      };

      if (width === 1440) {
        await page.addScriptTag({ content: axeSource });
        const axeRes = await page.evaluate(async () => {
          return await window.axe.run(document, {
            runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'best-practice'] }
          });
        });
        for (const v of axeRes.violations) {
          const imp = v.impact || 'minor';
          if (report.axe[imp] !== undefined) report.axe[imp] += v.nodes.length;
          report.axe.violations.push({
            id: v.id,
            impact: imp,
            description: v.help,
            nodes: v.nodes.length,
            targets: v.nodes.slice(0, 3).map((n) => n.target.join(' '))
          });
        }
        await page.screenshot({ path: path.join(absOutDir, 'desktop-1440.png'), fullPage: true });
      }
      if (width === 390) {
        await page.screenshot({ path: path.join(absOutDir, 'mobile-390.png'), fullPage: true });
      }
      await context.close();
    }

    // Keyboard & focus-visible check at 1280
    {
      const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
      const page = await context.newPage();
      await page.goto(baseUrl, { waitUntil: 'load' });
      const visited = [];
      let focusVisibleFound = false;
      for (let i = 0; i < 10; i++) {
        await page.keyboard.press('Tab');
        const info = await page.evaluate(() => {
          const el = document.activeElement;
          if (!el || el === document.body) return null;
          const cs = getComputedStyle(el);
          const hasRing = (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0) ||
            (cs.boxShadow !== 'none' && cs.boxShadow !== '');
          return { tag: el.tagName, text: (el.textContent || '').trim().slice(0, 30), hasRing };
        });
        if (info) {
          visited.push(`${info.tag}:${info.text}`);
          if (info.hasRing) focusVisibleFound = true;
        }
      }
      report.keyboard = {
        tabStopsTested: visited.length,
        focusVisibleFound,
        trapDetected: visited.length >= 6 && new Set(visited.slice(-4)).size === 1
      };
      await context.close();
    }

    // Reduced motion check at 1280
    {
      const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
      const page = await context.newPage();
      await page.goto(baseUrl, { waitUntil: 'load' });
      await page.waitForTimeout(120);
      const rmProbe = await page.evaluate(inspectSource);
      report.reducedMotion = {
        pass: rmProbe.reducedMotion && rmProbe.runningAnimations === 0,
        runningAnimations: rmProbe.runningAnimations
      };
      await context.close();
    }

    // Functional assertions at 1280 (fresh context)
    if (assertions.length > 0) {
      const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
      const page = await context.newPage();
      await page.goto(baseUrl, { waitUntil: 'load' });
      report.interactions = await runAssertions(page, assertions);
      await context.close();
    }

    // Undefined CSS var(--ff-*) token audit across HTML and CSS files in siteDir
    const styleRaw = fs.readdirSync(absSiteDir)
      .filter((f) => f.endsWith('.html') || f.endsWith('.css'))
      .map((f) => fs.readFileSync(path.join(absSiteDir, f), 'utf8'))
      .join('\n');
    const declaredVars = new Set([...styleRaw.matchAll(/(--ff-[a-z0-9-]+)\s*:/gi)].map((m) => m[1]));
    const usedVars = new Set([...styleRaw.matchAll(/var\(\s*(--ff-[a-z0-9-]+)\s*\)/gi)].map((m) => m[1]));
    report.undefinedTokens = [...usedVars].filter((v) => !declaredVars.has(v));

    const noOverflow = Object.values(report.viewports).every((v) => v.overflow === 0);
    const noProbeFindings = Object.values(report.viewports).every((v) => v.findings.length === 0);
    const interactionsOk = report.interactions.every((r) => r.pass);
    report.pass = (
      report.consoleErrors.length === 0 &&
      report.pageErrors.length === 0 &&
      report.undefinedTokens.length === 0 &&
      noOverflow &&
      noProbeFindings &&
      report.axe.critical === 0 &&
      report.axe.serious === 0 &&
      report.keyboard.tabStopsTested > 0 &&
      report.keyboard.focusVisibleFound &&
      !report.keyboard.trapDetected &&
      report.reducedMotion.pass &&
      interactionsOk
    );
  } finally {
    await browser.close();
    server.close();
  }

  fs.writeFileSync(path.join(absOutDir, 'verify-report.json'), JSON.stringify(report, null, 2) + '\n');
  return report;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const siteDir = args[0];
  if (!siteDir) {
    console.error('Usage: verify-site.mjs <siteDir> [--task-file <path> --task-id <id>] [--out <outDir>]');
    process.exit(1);
  }
  let taskFile = null;
  let taskId = null;
  let outDir = siteDir;
  for (let i = 1; i < args.length; i++) {
    if (args[i] === '--task-file') taskFile = args[++i];
    else if (args[i] === '--task-id') taskId = args[++i];
    else if (args[i] === '--out') outDir = args[++i];
  }
  let assertions = [];
  if (taskFile) {
    const raw = JSON.parse(fs.readFileSync(taskFile, 'utf8'));
    if (raw.task && (!taskId || raw.task.id === taskId)) assertions = raw.task.assertions || [];
    else if (Array.isArray(raw.tasks)) {
      const found = raw.tasks.find((t) => t.id === taskId);
      if (found) assertions = found.assertions || [];
    }
  }
  const rep = await verifySiteDir(siteDir, { outDir, assertions });
  console.log(JSON.stringify({
    siteDir: rep.siteDir,
    pass: rep.pass,
    overflows: Object.fromEntries(Object.entries(rep.viewports).map(([k, v]) => [k, v.overflow])),
    undefinedTokens: rep.undefinedTokens.length,
    axeCriticalSerious: rep.axe.critical + rep.axe.serious,
    axeModerateMinor: rep.axe.moderate + rep.axe.minor,
    reducedMotion: rep.reducedMotion.pass,
    interactionsPassed: `${rep.interactions.filter((x) => x.pass).length}/${rep.interactions.length}`
  }));
  process.exit(rep.pass ? 0 : 1);
}
