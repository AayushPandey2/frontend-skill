// Formforge v3 automated DENY_RULES + architectural hairline + bespoke hero media + multi-width gate.
// Usage: node scripts/craft_motion_gate.mjs <build-dir> <screenshots-dir>
import { chromium } from '../evals/node_modules/playwright/index.mjs'
import axe from '../evals/node_modules/axe-core/axe.min.js'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { join, resolve, extname } from 'node:path'

const [buildDir, shotDir] = process.argv.slice(2)
if (!buildDir || !shotDir) {
  console.error('Usage: node scripts/craft_motion_gate.mjs <build-dir> <screenshots-dir>')
  process.exit(2)
}

await mkdir(shotDir, { recursive: true })
const absBuildDir = resolve(buildDir)
const html = await readFile(join(absBuildDir, 'index.html'), 'utf8')

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
}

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
if (/transition(?:-property)?\s*:[^;{}]*\b(width|height|top|left|letter-spacing)\b/i.test(html)) {
  staticViolations.push('Potential layout-thrashing transition on width/height/top/left/letter-spacing')
}
if (!/prefers-reduced-motion/i.test(html)) {
  staticViolations.push('Missing prefers-reduced-motion support')
}

async function handleRoute(route) {
  const urlStr = route.request().url()
  if (urlStr.startsWith('http://localhost/')) {
    const reqPath = new URL(urlStr).pathname
    if (reqPath === '/' || reqPath === '/index.html') {
      return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html })
    }
    const localPath = resolve(absBuildDir, reqPath.replace(/^\/+/, ''))
    if (!localPath.startsWith(absBuildDir + '/')) {
      return route.abort()
    }
    try {
      const data = await readFile(localPath)
      const mime = MIME[extname(localPath).toLowerCase()] || 'application/octet-stream'
      return route.fulfill({ status: 200, contentType: mime, body: data })
    } catch {
      return route.abort()
    }
  }
  if (urlStr.startsWith('https://fonts.googleapis.com/') || urlStr.startsWith('https://fonts.gstatic.com/')) {
    return route.continue()
  }
  return null
}

// 2. Live multi-width Playwright verification
const browser = await chromium.launch()
const report = {
  buildDir,
  shotDir,
  bytes: Buffer.byteLength(html, 'utf8'),
  staticViolations,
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
    page.setDefaultTimeout(5000)
    const consoleErrors = []
    const blocked = []
    page.on('console', m => { if (m.type() === 'error') consoleErrors.push(m.text()) })
    page.on('pageerror', e => consoleErrors.push(String(e)))
    await context.route('**/*', async route => {
      const handled = await handleRoute(route)
      if (handled !== null) return handled
      blocked.push(route.request().url())
      return route.abort()
    })
    await context.routeWebSocket(/.*/, ws => ws.close())

    await page.goto('http://localhost/')
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(350)

    const metrics = await page.evaluate(() => {
      const root = document.documentElement
      const archetype = (root.dataset.archetype || '').toUpperCase()
      const roundedOverride = root.dataset.roundedOverride === 'true'
      const h1 = document.querySelector('h1')
      const bodyFs = parseFloat(getComputedStyle(document.body).fontSize) || 16
      const h1Fs = h1 ? parseFloat(getComputedStyle(h1).fontSize) : 0
      const bodyBg = getComputedStyle(document.body).backgroundColor
      const frames = [...document.querySelectorAll('[data-frame]')]
      const frameRadii = frames.map(f => parseFloat(getComputedStyle(f).borderTopLeftRadius) || 0)
      const badFrameRadii = roundedOverride ? [] : frameRadii.filter(r => r > 2)
      const imgs = [...document.images]
      const brokenImages = imgs.filter(i => !i.complete || !i.naturalWidth).length
      const maxImgWidth = imgs.reduce((m, i) => Math.max(m, i.naturalWidth || 0), 0)
      const schematic = document.querySelector('svg[data-schematic]')
      const schematicElements = schematic
        ? schematic.querySelectorAll('path, line, circle, rect, polyline, polygon').length
        : 0
      return {
        archetype,
        overflowPx: Math.max(0, root.scrollWidth - root.clientWidth),
        scrollHeight: root.scrollHeight,
        bodyFontPx: bodyFs,
        h1FontPx: h1Fs,
        h1Ratio: Number((h1Fs / bodyFs).toFixed(2)),
        bodyBg,
        bgNotPure: bodyBg !== 'rgb(0, 0, 0)' && bodyBg !== 'rgb(255, 255, 255)',
        frameCount: frames.length,
        badFrameRadii,
        imgCount: imgs.length,
        brokenImages,
        maxImgWidth,
        schematicElements,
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
  await rmCtx.route('**/*', async route => {
    const handled = await handleRoute(route)
    if (handled !== null) return handled
    return route.abort()
  })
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
  if (d.badFrameRadii.length) failures.push(`${w}: [data-frame] radius > 2px (${d.badFrameRadii.join(',')})`)
  if (['A', 'B', 'C'].includes(d.archetype) && d.maxImgWidth < 600) {
    failures.push(`${w}: Archetype ${d.archetype} missing bespoke hero image >= 600px wide (max=${d.maxImgWidth})`)
  }
  if (d.archetype === 'D' && d.schematicElements < 8) {
    failures.push(`${w}: Archetype D missing <svg data-schematic> with >= 8 elements (${d.schematicElements})`)
  }
  if (d.axeInitial.length) failures.push(`${w}: serious/critical axeInitial (${d.axeInitial.map(x => x.id).join(',')})`)
  if (d.axeState.length) failures.push(`${w}: serious/critical axeState (${d.axeState.map(x => x.id).join(',')})`)
  if (w === '1440' && d.h1Ratio < 2.5) failures.push(`1440: weak poster h1/body scale ratio (${d.h1Ratio} < 2.5)`)
  if (w === '390' && d.h1Ratio < 2.0) failures.push(`390: weak h1/body scale ratio (${d.h1Ratio} < 2.0)`)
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
