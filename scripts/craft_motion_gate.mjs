// Formforge Craft & Motion automated DENY_RULES + hard engineering gate + screenshot harness.
// Usage: node scripts/craft_motion_gate.mjs <build-dir> <screenshots-dir>
import { chromium } from '../evals/node_modules/playwright/index.mjs'
import axe from '../evals/node_modules/axe-core/axe.min.js'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { join } from 'node:path'

const [buildDir, shotDir] = process.argv.slice(2)
if (!buildDir || !shotDir) {
  console.error('Usage: node scripts/craft_motion_gate.mjs <build-dir> <screenshots-dir>')
  process.exit(2)
}

await mkdir(shotDir, { recursive: true })
const html = await readFile(join(buildDir, 'index.html'), 'utf8')

// 1. Static DENY_RULES scan
const staticViolations = []
const lower = html.toLowerCase()
const buzzwords = [
  'unleash', 'elevate', 'supercharge', 'next-gen', 'revolutionize',
  'seamless', 'cutting-edge', 'built for the future', 'sarah jenkins', 'techcorp',
]
for (const bw of buzzwords) {
  if (new RegExp(`\\b${bw.replace('-', '[- ]')}\\b`, 'i').test(html)) {
    staticViolations.push(`Banned AI buzzword/persona: "${bw}"`)
  }
}
if ((lower.includes('#09090b') || lower.includes('#0f172a')) &&
    /radial-gradient\([^)]*(purple|indigo|cyan|#a855f7|#6366f1|#06b6d4|#22d3ee)/i.test(html)) {
  staticViolations.push('Banned default AI dark-mode glow (#09090b/#0f172a + neon radial gradient)')
}
if (/(?:^|[{;])\s*font-family\s*:[^;]*(?:\bInter\b|\bRoboto\b|\bArial\b|Space Grotesk)/i.test(html)) {
  staticViolations.push('Banned lazy default font family (Inter/Roboto/Arial/Space Grotesk)')
}
if (/transition(?:-property)?\s*:[^;{}]*\b(width|height|top|left)\b/i.test(html)) {
  staticViolations.push('Potential layout-thrashing transition on width/height/top/left')
}
if (!/prefers-reduced-motion/i.test(html)) {
  staticViolations.push('Missing prefers-reduced-motion support')
}

const surfaceSignals = {
  grain: /feTurbulence/i.test(html),
  maskedGridOrDots: /mask-image/i.test(html) || (/radial-gradient/i.test(html) && /(linear-gradient|radial-gradient\([^)]*\d+px)/i.test(html)),
  canvasBackdrop: /<canvas\b/i.test(html),
  directionalLightWash: /(linear-gradient|radial-gradient)\(/i.test(html),
}
const surfaceSignalCount = Object.values(surfaceSignals).filter(Boolean).length
if (surfaceSignalCount < 2) {
  staticViolations.push(`Insufficient layered background/surface craft (${surfaceSignalCount} < 2)`)
}

// 2. Live offline Playwright verification
const browser = await chromium.launch()
const report = {
  buildDir,
  shotDir,
  bytes: Buffer.byteLength(html, 'utf8'),
  staticViolations,
  surfaceSignals,
  widths: {},
  reducedMotion: null,
  passed: false,
}

async function runAxe(page) {
  const res = await page.evaluate(async () => (await window.axe.run()).violations)
  return res
    .filter(v => v.impact === 'serious' || v.impact === 'critical')
    .map(v => ({ id: v.id, impact: v.impact, nodes: v.nodes.slice(0, 3).map(n => n.target) }))
}

async function exercisePrimaryControl(page) {
  const beforeHtml = await page.evaluate(() => document.body.innerHTML)
  const explicit = page.locator('[data-primary-control]')
  const target = (await explicit.count())
    ? explicit.first()
    : page.locator('main button:not([disabled]), main [role="tab"], main [role="switch"], main input[type="range"]').first()
  if (!(await target.count())) return { exercised: false, changed: false, reason: 'no interactive control found' }
  const tag = await target.evaluate(el => `${el.tagName.toLowerCase()}${el.type ? `[${el.type}]` : ''}`)
  if (tag.includes('range')) {
    await target.focus()
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('ArrowRight')
  } else {
    await target.click()
  }
  await page.waitForTimeout(280)
  const afterHtml = await page.evaluate(() => document.body.innerHTML)
  return { exercised: true, tag, changed: afterHtml !== beforeHtml }
}

try {
  for (const vp of [
    { name: '1440', width: 1440, height: 900 },
    { name: '768', width: 768, height: 900 },
    { name: '390', width: 390, height: 844 },
  ]) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, serviceWorkers: 'block' })
    const page = await context.newPage()
    page.setDefaultTimeout(4000)
    const consoleErrors = []
    const blocked = []
    page.on('console', m => { if (m.type() === 'error') consoleErrors.push(m.text()) })
    page.on('pageerror', e => consoleErrors.push(String(e)))
    await context.route('**/*', route => {
      if (route.request().url() === 'http://localhost/') {
        return route.fulfill({ contentType: 'text/html; charset=utf-8', body: html })
      }
      blocked.push(route.request().url())
      return route.abort()
    })
    await context.routeWebSocket(/.*/, ws => ws.close())

    await page.goto('http://localhost/')
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(350)

    const metrics = await page.evaluate(() => {
      const root = document.documentElement
      const h1 = document.querySelector('h1')
      const bodyFs = parseFloat(getComputedStyle(document.body).fontSize) || 16
      const h1Fs = h1 ? parseFloat(getComputedStyle(h1).fontSize) : 0
      const bodyBg = getComputedStyle(document.body).backgroundColor
      const cards = [...document.querySelectorAll('[data-card]')]
      const cardRadii = cards.map(c => parseFloat(getComputedStyle(c).borderTopLeftRadius) || 0)
      const brutalist = document.documentElement.dataset.brutalist === 'true'
      const badCardRadii = brutalist ? [] : cardRadii.filter(r => r < 8 || r > 14)
      const kineticCount = document.querySelectorAll('[data-kinetic-type]').length
      return {
        overflowPx: Math.max(0, root.scrollWidth - root.clientWidth),
        scrollHeight: root.scrollHeight,
        bodyFontPx: bodyFs,
        h1FontPx: h1Fs,
        h1Ratio: Number((h1Fs / bodyFs).toFixed(2)),
        bodyBg,
        bgNotPure: bodyBg !== 'rgb(0, 0, 0)' && bodyBg !== 'rgb(255, 255, 255)',
        cardCount: cards.length,
        cardRadii,
        badCardRadii,
        kineticCount,
        brokenImages: [...document.images].filter(i => !i.naturalWidth).length,
      }
    })

    await page.screenshot({ path: join(shotDir, `${vp.name}-above.jpg`), type: 'jpeg', quality: 88, fullPage: false })
    if (vp.name === '1440' || vp.name === '390') {
      await page.screenshot({ path: join(shotDir, `${vp.name}-full.jpg`), type: 'jpeg', quality: 86, fullPage: true })
    }

    await page.addScriptTag({ content: axe.source })
    const axeInitial = await runAxe(page)

    let midscrollCaptured = false
    let focusOk = null
    if (vp.name === '1440') {
      const midY = Math.max(0, Math.floor(metrics.scrollHeight * 0.42))
      await page.evaluate(y => window.scrollTo(0, y), midY)
      await page.waitForTimeout(350)
      await page.screenshot({ path: join(shotDir, '1440-midscroll.jpg'), type: 'jpeg', quality: 88, fullPage: false })
      midscrollCaptured = true
      await page.evaluate(() => window.scrollTo(0, 0))
      await page.waitForTimeout(150)

      for (let i = 0; i < 4; i++) await page.keyboard.press('Tab')
      focusOk = await page.evaluate(() => {
        const el = document.activeElement
        if (!el || el === document.body) return false
        const st = getComputedStyle(el)
        return st.visibility !== 'hidden' && st.display !== 'none'
      })
      await page.screenshot({ path: join(shotDir, '1440-focus.jpg'), type: 'jpeg', quality: 88, fullPage: false })
    }

    let stateResult = null
    let axeState = []
    if (vp.name === '1440' || vp.name === '390') {
      stateResult = await exercisePrimaryControl(page)
      axeState = await runAxe(page)
      await page.screenshot({ path: join(shotDir, `${vp.name}-state.jpg`), type: 'jpeg', quality: 88, fullPage: false })
    }

    report.widths[vp.name] = {
      ...metrics,
      consoleErrors,
      blockedRequests: blocked,
      axeInitial,
      axeState,
      midscrollCaptured,
      focusOk,
      stateResult,
    }
    await context.close()
  }

  const rmCtx = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
  })
  const rmPage = await rmCtx.newPage()
  await rmCtx.route('**/*', route => (
    route.request().url() === 'http://localhost/'
      ? route.fulfill({ contentType: 'text/html; charset=utf-8', body: html })
      : route.abort()
  ))
  await rmPage.goto('http://localhost/')
  await rmPage.waitForTimeout(300)
  report.reducedMotion = await rmPage.evaluate(() => ({
    runningAnimations: document.getAnimations().filter(a => a.playState === 'running').length,
    overflowPx: Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth),
  }))
  await rmCtx.close()
} finally {
  await browser.close()
}

const failures = [...staticViolations]
for (const [w, d] of Object.entries(report.widths)) {
  if (d.consoleErrors.length) failures.push(`${w}: console errors (${d.consoleErrors.length})`)
  if (d.blockedRequests.length) failures.push(`${w}: blocked network requests (${d.blockedRequests.length})`)
  if (d.overflowPx > 0) failures.push(`${w}: horizontal overflow +${d.overflowPx}px`)
  if (d.brokenImages > 0) failures.push(`${w}: broken images (${d.brokenImages})`)
  if (!d.bgNotPure) failures.push(`${w}: pure #000/#fff body background (${d.bodyBg})`)
  if (d.cardCount === 0) failures.push(`${w}: missing [data-card] sweet-spot check`)
  if (d.badCardRadii.length) failures.push(`${w}: [data-card] border-radius outside 8px-14px (${d.badCardRadii.join(',')})`)
  if (d.kineticCount === 0) failures.push(`${w}: missing [data-kinetic-type] treatment`)
  if (d.axeInitial.length) failures.push(`${w}: serious/critical axeInitial (${d.axeInitial.map(x => x.id).join(',')})`)
  if (d.axeState.length) failures.push(`${w}: serious/critical axeState (${d.axeState.map(x => x.id).join(',')})`)
  if (w === '1440' && d.h1Ratio < 2.0) failures.push(`1440: weak h1/body scale ratio (${d.h1Ratio} < 2.0)`)
  if (w === '1440' && !d.focusOk) failures.push('1440: keyboard Tab focus failed')
  if ((w === '1440' || w === '390') && (!d.stateResult?.exercised || !d.stateResult?.changed)) {
    failures.push(`${w}: primary interactive control did not change state`)
  }
}
if (report.reducedMotion.runningAnimations > 0) {
  failures.push(`reducedMotion: ${report.reducedMotion.runningAnimations} animations still running`)
}

report.failures = failures
report.passed = failures.length === 0
await writeFile(join(shotDir, 'gate.json'), JSON.stringify(report, null, 2))
console.log(JSON.stringify({ buildDir, passed: report.passed, failures, bytes: report.bytes }))
if (!report.passed) process.exit(1)
