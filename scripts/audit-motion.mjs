#!/usr/bin/env node
/**
 * Real-browser V2 motion evidence auditor.
 * Samples before / mid-transition / settled state + Web Animations API traces
 * for every animated instance in audit-workspace/reference-usage.json,
 * tests rapid interruption stability, and verifies prefers-reduced-motion: reduce.
 */
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const { chromium } = require(path.join(ROOT, 'node_modules/playwright'));

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

function startServer(rootDir) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const clean = decodeURIComponent((req.url || '/').split('?')[0]);
      let target = path.join(rootDir, clean === '/' ? 'index.html' : clean);
      if (!target.startsWith(rootDir) || !fs.existsSync(target) || fs.statSync(target).isDirectory()) {
        res.writeHead(404); res.end('Not Found'); return;
      }
      const ext = path.extname(target).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(target).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

async function sampleNode(page, selector) {
  return page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    const anims = document.getAnimations({ subtree: true }).map((a) => ({
      name: a.animationName || a.transitionProperty || a.id || 'waapi',
      playState: a.playState,
    }));
    const attrs = {
      ariaExpanded: el.getAttribute('aria-expanded'),
      ariaSelected: el.getAttribute('aria-selected'),
      ariaChecked: el.getAttribute('aria-checked'),
      hidden: el.hidden,
      text: (el.textContent || '').trim().slice(0, 60),
      dAttr: el.getAttribute('d') || (el.querySelector('path[d]')?.getAttribute('d') || null),
    };
    return {
      transform: cs.transform,
      opacity: cs.opacity,
      clipPath: cs.clipPath,
      transitionProperty: cs.transitionProperty,
      transitionDuration: cs.transitionDuration,
      animationName: cs.animationName,
      rect: { x: Math.round(r.x * 10) / 10, y: Math.round(r.y * 10) / 10, w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10 },
      anims,
      attrs,
    };
  }, selector);
}

function deltaObserved(before, mid, settled) {
  if (!before || !settled) return false;
  if (mid && mid.anims && mid.anims.length > 0) return true;
  if (settled.anims && settled.anims.length > 0) return true;
  for (const k of ['transform', 'opacity', 'clipPath']) {
    if (mid && mid[k] !== before[k]) return true;
    if (settled[k] !== before[k]) return true;
  }
  if (mid && (mid.attrs?.dAttr !== before.attrs?.dAttr || settled.attrs?.dAttr !== before.attrs?.dAttr)) return true;
  if (mid && (Math.abs(mid.rect.x - before.rect.x) > 0.5 || Math.abs(mid.rect.y - before.rect.y) > 0.5 || Math.abs(mid.rect.w - before.rect.w) > 0.5 || Math.abs(mid.rect.h - before.rect.h) > 0.5)) return true;
  if (Math.abs(settled.rect.x - before.rect.x) > 0.5 || Math.abs(settled.rect.y - before.rect.y) > 0.5 || Math.abs(settled.rect.w - before.rect.w) > 0.5 || Math.abs(settled.rect.h - before.rect.h) > 0.5) return true;
  return false;
}

export async function auditMotionDir(siteDir) {
  const absDir = path.resolve(siteDir);
  const wsDir = path.join(absDir, 'audit-workspace');
  const usagePath = path.join(wsDir, 'reference-usage.json');
  if (!fs.existsSync(usagePath)) {
    throw new Error(`Missing audit-workspace/reference-usage.json in ${siteDir}`);
  }
  const usage = JSON.parse(fs.readFileSync(usagePath, 'utf8'));
  const tracesDir = path.join(wsDir, 'traces');
  fs.mkdirSync(tracesDir, { recursive: true });

  const animated = (usage.instances || []).filter((x) => !x.excluded && x.motion_class && x.motion_class !== 'static');
  if (animated.length === 0) {
    throw new Error('Zero animated instances found in reference-usage.json');
  }

  const { server, baseUrl } = await startServer(absDir);
  const browser = await chromium.launch();
  const instanceResults = [];
  const consoleErrors = [];

  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await context.newPage();
    page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
    page.on('pageerror', (e) => consoleErrors.push(String(e)));

    await page.goto(baseUrl, { waitUntil: 'load' });
    await page.waitForTimeout(150);

    for (let i = 0; i < animated.length; i++) {
      const item = animated[i];
      const trig = item.trigger_selector || item.selector;
      const targ = item.target_selector || trig;
      const evt = item.trigger_event || 'click';
      const rec = {
        instance: item.instance,
        reference_id: item.reference_id,
        motion_class: item.motion_class,
        trigger_selector: trig,
        target_selector: targ,
        pass: false,
      };

      const loc = page.locator(trig).first();
      if ((await loc.count()) === 0) {
        rec.error = `trigger_selector not found: ${trig}`;
        instanceResults.push(rec);
        continue;
      }

      const before = await sampleNode(page, targ);
      const slug = item.test_id || `inst-${i}`;
      await page.screenshot({ path: path.join(tracesDir, `${slug}-before.png`) });
      if (i === 0 || (slug.includes('wave') || slug.includes('slider'))) {
        await page.screenshot({ path: path.join(tracesDir, 'motion-before.png') });
      }

      if (evt === 'hover') {
        await loc.hover();
      } else if (evt === 'input') {
        await loc.fill(item.trigger_value || '900');
        await loc.dispatchEvent('input');
      } else if (evt === 'focus') {
        await loc.focus();
      } else {
        await loc.click({ timeout: 3000 });
      }

      await page.waitForTimeout(45);
      const mid = await sampleNode(page, targ);
      await page.screenshot({ path: path.join(tracesDir, `${slug}-mid.png`) });
      if (i === 0 || (slug.includes('wave') || slug.includes('slider'))) {
        await page.screenshot({ path: path.join(tracesDir, 'motion-mid.png') });
      }

      await page.waitForTimeout(340);
      const settled = await sampleNode(page, targ);
      await page.screenshot({ path: path.join(tracesDir, `${slug}-settled.png`) });
      if (i === 0 || (slug.includes('wave') || slug.includes('slider'))) {
        await page.screenshot({ path: path.join(tracesDir, 'motion-settled.png') });
      }

      // Interruption & re-entry safety: close modal via Escape if an open dialog intercepts, else rapid re-toggle
      if (evt === 'click') {
        const hasOpenDialog = await page.locator('dialog[open]').count();
        if (hasOpenDialog > 0) {
          await page.keyboard.press('Escape');
          await page.waitForTimeout(30);
          await loc.click({ timeout: 3000 });
          await page.keyboard.press('Escape');
        } else {
          await loc.click({ timeout: 3000 });
          await page.waitForTimeout(20);
          await loc.click({ timeout: 3000 });
        }
      }

      const moved = deltaObserved(before, mid, settled);
      rec.before = before;
      rec.mid = mid;
      rec.settled = settled;
      rec.moved = moved;
      rec.pass = moved;
      if (!moved) rec.error = 'Zero measurable transform/clip/geometry/WAAPI motion observed after trigger';
      instanceResults.push(rec);
    }
    await context.close();

    // Reduced-motion verification
    const rmCtx = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
    const rmPage = await rmCtx.newPage();
    await rmPage.goto(baseUrl, { waitUntil: 'load' });
    await rmPage.waitForTimeout(100);
    const firstAnim = animated[0];
    if (firstAnim) {
      const trig = firstAnim.trigger_selector || firstAnim.selector;
      if ((await rmPage.locator(trig).count()) > 0) {
        if ((firstAnim.trigger_event || 'click') === 'hover') await rmPage.locator(trig).first().hover();
        else if (firstAnim.trigger_event === 'input') { await rmPage.locator(trig).first().fill(firstAnim.trigger_value || '900'); await rmPage.locator(trig).first().dispatchEvent('input'); }
        else await rmPage.locator(trig).first().click();
      }
    }
    const rmRunning = await rmPage.evaluate(() =>
      document.getAnimations({ subtree: true }).filter((a) => a.playState === 'running').length
    );
    await rmCtx.close();

    const allMoved = instanceResults.every((r) => r.pass);
    const out = {
      siteDir: path.relative(ROOT, absDir),
      auditedAt: new Date().toISOString(),
      animatedCount: animated.length,
      passedMotionCount: instanceResults.filter((r) => r.pass).length,
      reducedMotionRunningAnimations: rmRunning,
      reducedMotionPass: rmRunning === 0,
      consoleErrors,
      status: allMoved && rmRunning === 0 && consoleErrors.length === 0 ? 'ACCEPTED' : 'REJECTED',
      tracesDir: path.relative(ROOT, tracesDir),
      instances: instanceResults,
    };

    const auditFile = path.join(wsDir, 'audit-results.json');
    fs.writeFileSync(auditFile, JSON.stringify(out, null, 2) + '\n');
    return out;
  } finally {
    await browser.close();
    server.close();
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const target = process.argv[2];
  if (!target) {
    console.error('Usage: node scripts/audit-motion.mjs <site_dir>');
    process.exit(1);
  }
  const res = await auditMotionDir(target);
  console.log(JSON.stringify({
    siteDir: res.siteDir,
    status: res.status,
    passedMotionCount: `${res.passedMotionCount}/${res.animatedCount}`,
    reducedMotionPass: res.reducedMotionPass,
    consoleErrors: res.consoleErrors.length,
  }));
  process.exit(res.status === 'ACCEPTED' ? 0 : 1);
}
