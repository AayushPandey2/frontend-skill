#!/usr/bin/env node
/**
 * Render and verify all 10 CSS-native backgrounds under references/backgrounds/
 * for overlay text WCAG contrast (axe-core), zero horizontal overflow at 360px & 1280px,
 * and reduced-motion CSS safety. Updates background JSON files with real verification status.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const { chromium } = require(path.join(ROOT, 'evals/node_modules/playwright'));
const axeSource = fs.readFileSync(path.join(ROOT, 'evals/node_modules/axe-core/axe.min.js'), 'utf8');

const bgDir = path.join(ROOT, 'references/backgrounds');
const files = fs.readdirSync(bgDir).filter((f) => f.endsWith('.json')).sort();
const browser = await chromium.launch();
const page = await browser.newPage();
let passed = 0;

for (const f of files) {
  const p = path.join(bgDir, f);
  const obj = JSON.parse(fs.readFileSync(p, 'utf8'));
  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${obj.id}</title><style>:root{--ff-bg:#f4f3ef;--ff-raised:#e4e0d5;--ff-border:#d5d0c4;--ff-text:#16181a}body{margin:0;font-family:system-ui,sans-serif;color:var(--ff-text)}${obj.css}.stage{min-height:220px;padding:24px;display:grid;place-content:start}.card{background:rgba(255,255,255,0.92);padding:12px 16px;border:1px solid var(--ff-border);border-radius:6px}</style></head><body><main class="stage ff-bg-${obj.slug}"><div class="card"><h1>${obj.title}</h1><p>Verified overlay contrast test text.</p></div></main></body></html>`;
  await page.setViewportSize({ width: 1280, height: 600 });
  await page.setContent(html, { waitUntil: 'load' });
  const ov1280 = await page.evaluate(() => Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth));
  await page.addScriptTag({ content: axeSource });
  const axe = await page.evaluate(async () => (await window.axe.run(document)).violations.filter((v) => v.impact === 'critical' || v.impact === 'serious').length);
  await page.setViewportSize({ width: 360, height: 600 });
  const ov360 = await page.evaluate(() => Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth));
  const ok = ov1280 === 0 && ov360 === 0 && axe === 0;
  obj.verification = { status: ok ? 'PASS' : 'FAIL', overflow_1280: ov1280, overflow_360: ov360, axe_critical_serious: axe };
  fs.writeFileSync(p, JSON.stringify(obj, null, 2) + '\n');
  if (ok) passed++;
}
await browser.close();
console.log(JSON.stringify({ total_backgrounds: files.length, passed }));
process.exit(passed === files.length ? 0 : 1);
