// Equalized offline Chromium feedback renderer for Epoch 2 Mode B.
// Usage: node evals/runners/browser_tool.mjs <input.html> <out-dir> [--probe <inspect.js>]
import { chromium } from 'playwright'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { join } from 'node:path'

const args = process.argv.slice(2)
const htmlPath = args[0]
const outDir = args[1]
const probeIdx = args.indexOf('--probe')
const probePath = probeIdx !== -1 ? args[probeIdx + 1] : null

if (!htmlPath || !outDir) {
  console.error('Usage: browser_tool.mjs <input.html> <out-dir> [--probe <inspect.js>]')
  process.exit(2)
}

await mkdir(outDir, { recursive: true })
const html = await readFile(htmlPath)
const inspectScript = probePath ? await readFile(probePath, 'utf8') : null

const views = [
  { name: '320', width: 320, height: 900, scale: 1, rootFont: null },
  { name: '768', width: 768, height: 900, scale: 1, rootFont: null },
  { name: '1440', width: 1440, height: 900, scale: 1, rootFont: null },
  { name: '320-text200', width: 320, height: 900, scale: 1, rootFont: '200%' },
  // WCAG 1.4.4 200% browser zoom on 1280x900 desktop -> 640x450 CSS viewport @ 2x scale
  { name: 'zoom200-1280', width: 640, height: 450, scale: 2, rootFont: null },
]

const browser = await chromium.launch()
const summary = { views: {}, reducedMotion: null }
const captures = {}

try {
  for (const v of views) {
    const context = await browser.newContext({
      viewport: { width: v.width, height: v.height },
      deviceScaleFactor: v.scale,
      serviceWorkers: 'block',
    })
    const page = await context.newPage()
    page.setDefaultTimeout(3000)
    const consoleErrors = []
    const blocked = []
    page.on('console', m => {
      if (m.type() === 'error') consoleErrors.push(m.text())
    })
    page.on('pageerror', err => consoleErrors.push(String(err)))
    await context.route('**/*', route => {
      if (route.request().url() === 'http://localhost/') {
        return route.fulfill({ contentType: 'text/html', body: html })
      }
      blocked.push(route.request().url())
      return route.abort()
    })
    await context.routeWebSocket(/.*/, ws => ws.close())

    await page.goto('http://localhost/')
    await page.evaluate(() => document.fonts.ready)

    let baseFonts = null
    if (v.rootFont) {
      baseFonts = await page.evaluate(() => ({
        body: parseFloat(getComputedStyle(document.body).fontSize),
        heading: document.querySelector('h1,h2') ? parseFloat(getComputedStyle(document.querySelector('h1,h2')).fontSize) : null,
      }))
      await page.evaluate(f => { document.documentElement.style.fontSize = f }, v.rootFont)
    }
    await page.waitForTimeout(350)

    const metrics = await page.evaluate(prev => {
      const root = document.documentElement
      const brokenImages = [...document.images].filter(i => !i.naturalWidth).length
      const out = {
        clientWidth: root.clientWidth,
        scrollWidth: root.scrollWidth,
        overflowPx: Math.max(0, root.scrollWidth - root.clientWidth),
        scrollHeight: root.scrollHeight,
        brokenImages,
      }
      if (prev) {
        const bodyNow = parseFloat(getComputedStyle(document.body).fontSize)
        const hEl = document.querySelector('h1,h2')
        const hNow = hEl ? parseFloat(getComputedStyle(hEl).fontSize) : null
        out.bodyFontScaled = bodyNow > prev.body * 1.4
        out.headingFontScaled = (prev.heading && hNow) ? (hNow > prev.heading * 1.4) : null
      }
      return out
    }, baseFonts)

    const entry = {
      ...metrics,
      consoleErrors,
      blockedRequests: blocked,
    }

    if (inspectScript && v.name !== 'zoom200-1280') {
      try {
        entry.probe = await page.evaluate(inspectScript)
      } catch (err) {
        entry.probeError = String(err).slice(0, 300)
      }
    }

    if (v.name !== 'zoom200-1280') {
      const buf = await page.screenshot({ type: 'jpeg', quality: 86, fullPage: false })
      captures[v.name] = buf
      await writeFile(join(outDir, `${v.name}.jpg`), buf)
    }

    summary.views[v.name] = entry
    await context.close()
  }

  // Separate reduced-motion sanity check at 390x900
  const rmCtx = await browser.newContext({
    viewport: { width: 390, height: 900 },
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
  })
  const rmPage = await rmCtx.newPage()
  rmPage.setDefaultTimeout(3000)
  const rmErrors = []
  const rmBlocked = []
  rmPage.on('console', m => { if (m.type() === 'error') rmErrors.push(m.text()) })
  rmPage.on('pageerror', err => rmErrors.push(String(err)))
  await rmCtx.route('**/*', route => {
    if (route.request().url() === 'http://localhost/') return route.fulfill({ contentType: 'text/html', body: html })
    rmBlocked.push(route.request().url())
    return route.abort()
  })
  await rmCtx.routeWebSocket(/.*/, ws => ws.close())
  await rmPage.goto('http://localhost/')
  await rmPage.waitForTimeout(300)
  const rmText0 = await rmPage.locator('body').innerText()
  await rmPage.waitForTimeout(800)
  const rmText1 = await rmPage.locator('body').innerText()
  summary.reducedMotion = await rmPage.evaluate(() => ({
    runningAnimations: document.getAnimations().filter(a => a.playState === 'running').length,
    totalAnimations: document.getAnimations().length,
    overflowPx: Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth),
  }))
  summary.reducedMotion.textChangedAfter800ms = rmText0 !== rmText1
  summary.reducedMotion.consoleErrors = rmErrors
  summary.reducedMotion.blockedRequests = rmBlocked
  await rmCtx.close()

  // Compose single labeled contact sheet feedback.jpg with legible 320px panels
  const sheetPage = await browser.newPage({ viewport: { width: 1320, height: 1000 } })
  const imgTag = (label, buf) => (
    `<figure><figcaption>${label}</figcaption><img src="data:image/jpeg;base64,${buf.toString('base64')}"></figure>`
  )
  const sheetHtml = `<!doctype html><html><head><style>
    body{margin:12px;background:#222;color:#f5f5f5;font:14px/1.35 system-ui,sans-serif}
    .grid{display:grid;grid-template-columns:1.4fr 1fr;gap:12px;align-items:start}
    .row{display:flex;flex-wrap:wrap;gap:12px;align-items:start;margin-top:12px}
    figure{margin:0;background:#111;padding:8px;border:1px solid #444}
    figcaption{font:600 13px monospace;margin-bottom:6px;color:#ffd66b}
    img{display:block;max-width:100%;height:auto}
  </style></head><body>
    <div class="grid">
      <div>${imgTag('1440x900 viewport', captures['1440'])}</div>
      <div>${imgTag('768x900 viewport', captures['768'])}</div>
    </div>
    <div class="row">
      ${imgTag('320x900 viewport', captures['320'])}
      ${imgTag('320x900 @ 200% root text (viewport)', captures['320-text200'])}
    </div>
  </body></html>`
  await sheetPage.setContent(sheetHtml)
  await sheetPage.screenshot({ path: join(outDir, 'feedback.jpg'), type: 'jpeg', quality: 88, fullPage: true })
  await sheetPage.close()
} finally {
  await browser.close()
}

await writeFile(join(outDir, 'feedback.json'), JSON.stringify(summary, null, 2))
