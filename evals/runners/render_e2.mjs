// Offline Chromium evaluator for Epoch 2 (D05, D08, D14, D15, D20, D27).
// Sequential widths and isolated contexts per stress mode.
import { chromium } from 'playwright'
import axe from 'axe-core'
import { readFile, writeFile, mkdir, rename } from 'node:fs/promises'
import { join, basename } from 'node:path'
import assert from 'node:assert/strict'

const widths = [320, 390, 768, 1024, 1440]

async function audit(page) {
  return page.evaluate(async () => (await window.axe.run()).violations.map(v => ({
    id: v.id,
    impact: v.impact,
    nodes: v.nodes.map(n => [n.target, n.failureSummary]),
  })))
}

async function openIsolatedPage(browser, html, opts = {}) {
  const context = await browser.newContext({
    viewport: opts.viewport || { width: 320, height: 900 },
    deviceScaleFactor: opts.scale || 1,
    reducedMotion: opts.reducedMotion || 'no-preference',
    forcedColors: opts.forcedColors || 'none',
    serviceWorkers: 'block',
    recordVideo: opts.recordVideo,
  })
  const page = await context.newPage()
  page.setDefaultTimeout(3000)
  const consoleLog = []
  const blocked = []
  page.on('console', m => consoleLog.push([m.type(), m.text()]))
  page.on('pageerror', err => consoleLog.push(['error', String(err)]))
  const url = 'http://localhost/'
  await context.route('**/*', route => {
    if (route.request().url() === url) return route.fulfill({ contentType: 'text/html', body: html })
    blocked.push(route.request().url())
    return route.abort()
  })
  await context.routeWebSocket(/.*/, ws => ws.close())
  await page.goto(url)
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(300)
  return { context, page, consoleLog, blocked, url }
}

async function journey(page, id, dir, log) {
  const body = page.locator('body')
  const text = () => body.innerText()
  const focusHtml = () => page.evaluate(() => document.activeElement?.outerHTML?.slice(0, 250) || '')
  const assertFocusSurvived = async ctx => {
    const lost = await page.evaluate(() => document.activeElement === document.body || !document.activeElement)
    if (lost) log.focusLost = true
    assert(!lost, `focus lost to body after ${ctx}`)
  }
  const state = async () => {
    await page.screenshot({ path: join(dir, 'state.jpg'), quality: 88 })
    log.stateAxe = await audit(page)
  }

  if (id === 'D05') {
    const controls = await page.evaluate(() => {
      const candidates = [...document.querySelectorAll('button,[role=radio],[role=tab],input[type=radio],label')]
      const visible = el => {
        const r = el.getBoundingClientRect()
        const s = getComputedStyle(el)
        return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'
      }
      const matches = []
      for (const el of candidates) {
        if (!visible(el)) continue
        if (el.tagName === 'LABEL' && !el.querySelector('input[type=radio]') && !el.htmlFor) continue
        if (el.tagName === 'INPUT' && el.type === 'radio') {
          matches.push({ kind: 'radio', text: (el.closest('label')?.innerText || el.getAttribute('aria-label') || '').trim() })
          continue
        }
        const label = (el.innerText || el.getAttribute('aria-label') || '').trim()
        if (/\b(extra[- ]?fine|fine|medium|broad|stub|italic|nib|ef|f|m|b)\b|mm/i.test(label) && label.length < 60) {
          matches.push({ kind: el.getAttribute('role') || el.tagName.toLowerCase(), text: label })
        }
      }
      return matches
    })

    const nibButtons = page.locator('button:visible,[role=radio]:visible,[role=tab]:visible').filter({
      hasText: /\b(extra[- ]?fine|fine|medium|broad|stub|italic|nib|ef|f|m|b)\b|mm/i,
    })
    const radioInputs = page.locator('input[type=radio]')
    const usingRadios = (await nibButtons.count()) < 2 && (await radioInputs.count()) >= 2
    const targets = usingRadios ? radioInputs : nibButtons
    assert((await targets.count()) >= 2, `fewer than 2 nib controls found (${JSON.stringify(controls)})`)

    const first = targets.nth(0)
    const second = targets.nth(1)
    const initialText = await text()

    // Keyboard activation without silent mouse fallback
    await first.focus()
    if (usingRadios || (await first.getAttribute('role')) === 'radio') {
      await page.keyboard.press('ArrowRight')
      await page.waitForTimeout(180)
      if ((await text()) === initialText) {
        await second.focus()
        await page.keyboard.press('Space')
      }
    } else {
      await second.focus()
      const isFocused = await second.evaluate(el => el === document.activeElement)
      assert(isFocused, 'second nib control cannot receive keyboard focus')
      await page.keyboard.press('Enter')
    }
    await page.waitForTimeout(200)
    const afterSecond = await text()
    assert.notEqual(afterSecond, initialText, 'writing sample did not update via keyboard on nib change')
    await assertFocusSurvived('nib switch')
    log.steps.push({ action: 'select second nib (keyboard)', text: afterSecond.slice(0, 600), focus: await focusHtml() })
    await state()

    // Restore first nib via pointer and check restoration
    if (usingRadios) {
      const lbl = page.locator('label').nth(0)
      if (await lbl.isVisible()) await lbl.click()
      else await first.click({ force: true })
    } else {
      await first.click()
    }
    await page.waitForTimeout(200)
    const restored = await text()
    assert.equal(restored, initialText, 'restoring first nib did not restore initial writing sample')
    log.steps.push({ action: 'restore first nib', text: restored.slice(0, 600), focus: await focusHtml() })
    log.extraAxe = await audit(page)
    return 'completed probes'
  }

  if (id === 'D08') {
    const t = await text()
    for (const token of ['31', '32', '35', 'PSU', '0', '10', '30']) {
      assert(t.includes(token), `missing expected salinity/depth token: ${token}`)
    }
    const table = page.locator('table,[role=table]').first()
    assert((await table.count()) >= 1, 'missing accessible table')
    const tableMetrics = await table.evaluate(el => {
      const rows = el.querySelectorAll('tr,[role=row]')
      const headers = el.querySelectorAll('th,[role=columnheader],[role=rowheader]')
      const rowTexts = [...rows].map(r => r.innerText.replace(/\s+/g, ' ').trim())
      return { rows: rows.length, headers: headers.length, rowTexts }
    })
    assert(tableMetrics.rows >= 4 && tableMetrics.headers >= 2, `table lacks 3 data rows + header (${JSON.stringify(tableMetrics)})`)
    const joinedRows = tableMetrics.rowTexts.join(' | ')
    for (const pair of [['0', '31'], ['10', '32'], ['30', '35']]) {
      assert(joinedRows.includes(pair[0]) && joinedRows.includes(pair[1]), `table missing depth/salinity pair ${pair}`)
    }
    log.tableMetrics = tableMetrics

    // Check SVG chart geometry if SVG exists (record proportionality for manual review)
    log.chartMetrics = await page.evaluate(() => {
      const svgs = [...document.querySelectorAll('svg')]
      return svgs.map(svg => {
        const vb = svg.getAttribute('viewBox')
        const pts = [...svg.querySelectorAll('circle,rect,path,polyline,line')].length
        return { viewBox: vb, role: svg.getAttribute('role'), ariaLabel: svg.getAttribute('aria-label'), elements: pts }
      })
    })
    const visInteractive = page.locator('button:visible,a[href]:visible,input:visible,select:visible,[tabindex="0"]:visible').first()
    if (await visInteractive.count()) await visInteractive.focus()
    await state()
    return 'completed probes'
  }

  if (id === 'D14') {
    // Locate Member ID field specifically by label/placeholder/name/id
    const inputs = page.locator('input:visible:not([type=checkbox]):not([type=radio]):not([type=submit]):not([type=button])')
    const nInputs = await inputs.count()
    assert(nInputs >= 1, 'missing visible text inputs')
    let memberInput = null
    for (let i = 0; i < nInputs; i++) {
      const cand = inputs.nth(i)
      const meta = await cand.evaluate(el => {
        const lbl = (el.labels && [...el.labels].map(l => l.innerText).join(' ')) || el.getAttribute('aria-label') || ''
        return `${lbl} ${el.name} ${el.id} ${el.placeholder}`.toLowerCase()
      })
      if (/member|card|library|\bid\b|digit|number/.test(meta)) {
        memberInput = cand
        break
      }
    }
    if (!memberInput) memberInput = inputs.first()

    // Populate any other required visible inputs with valid values first
    for (let i = 0; i < nInputs; i++) {
      const inp = inputs.nth(i)
      const isSame = await inp.evaluate((a, b) => a === b, await memberInput.elementHandle())
      if (isSame) continue
      const type = await inp.getAttribute('type')
      await inp.fill(type === 'email' ? 'reader@example.org' : 'Ada Lovelace')
    }

    const submitBtn = page.getByRole('button', { name: /review|renew|submit|continue|check|next/i }).first()
    assert((await submitBtn.count()) >= 1 && (await submitBtn.isVisible()), 'missing visible submit/review button')

    // Invalid submission should show validation feedback and preserve '123'
    await memberInput.fill('123')
    await submitBtn.focus()
    await page.keyboard.press('Enter')
    await page.waitForTimeout(200)
    assert.equal(await memberInput.inputValue(), '123', 'invalid submit lost input value')
    assert(await memberInput.isVisible(), 'invalid submission left input screen unexpectedly')
    log.errorAxe = await audit(page)
    log.steps.push({ action: 'invalid submit', preserved: await memberInput.inputValue(), text: (await text()).slice(0, 500) })

    // Valid 6-digit ID with leading zeros -> Review -> Local confirmation
    await memberInput.fill('004219')
    await submitBtn.focus()
    await page.keyboard.press('Enter')
    await page.waitForTimeout(220)
    const reviewText = await text()
    assert(reviewText.includes('004219'), 'leading zeros stripped or missing in review')
    log.steps.push({ action: 'review step', text: reviewText.slice(0, 600), focus: await focusHtml() })
    await state()

    const confirmBtn = page.getByRole('button', { name: /confirm|complete|finish|submit renewal|renew now/i }).first()
    assert((await confirmBtn.count()) >= 1 && (await confirmBtn.isVisible()), 'required confirmation button missing in review step')
    await confirmBtn.focus()
    await page.keyboard.press('Enter')
    await page.waitForTimeout(200)
    const confirmedText = await text()
    assert.notEqual(confirmedText, reviewText, 'confirmation did not update UI')
    assert(confirmedText.includes('004219'), 'member ID missing after confirmation')
    await assertFocusSurvived('confirmation')
    log.confirmAxe = await audit(page)
    log.steps.push({ action: 'local confirmation', text: confirmedText.slice(0, 500), focus: await focusHtml() })
    return 'completed probes'
  }

  if (id === 'D15') {
    const claimRows = await page.evaluate(() => {
      const boxes = [...document.querySelectorAll('input[type=checkbox],[role=checkbox]')]
      const out = []
      for (let i = 0; i < boxes.length; i++) {
        const b = boxes[i]
        const lbl = (b.labels && [...b.labels].map(l => l.innerText).join(' ')) || b.getAttribute('aria-label') || b.closest('tr,li,[role=row]')?.innerText || ''
        if (/select all|all claims/i.test(lbl)) continue
        out.push({ idx: i, rowText: (b.closest('tr,li,[role=row]')?.innerText || lbl).replace(/\s+/g, ' ').trim() })
      }
      return out
    })
    assert(claimRows.length >= 5, `expected 5 claim checkboxes excluding select-all, got ${claimRows.length}`)

    const allBoxes = page.locator('input[type=checkbox],[role=checkbox]')
    const b0 = allBoxes.nth(claimRows[0].idx)
    const b1 = allBoxes.nth(claimRows[1].idx)

    // Select 2 claims: 1 via keyboard Space, 1 via click (or label click if sr-only)
    await b0.focus()
    await page.keyboard.press('Space')
    if (await b1.isVisible()) await b1.click()
    else await b1.evaluate(el => el.click())
    await page.waitForTimeout(200)

    const selectionSnapshot = await page.evaluate(() => {
      const checkedCount = [...document.querySelectorAll('input[type=checkbox]')].filter(c => c.checked && !/select all/i.test(c.getAttribute('aria-label') || '')).length
      const statusText = [...document.querySelectorAll('button,[role=status],[aria-live],p,span,div,strong')]
        .filter(el => el.children.length <= 2)
        .map(el => el.innerText?.trim())
        .filter(t => t && /\b2\b/.test(t) && /(select|claim|review|approve|chosen|item)/i.test(t))
      return { checkedCount, statusText }
    })
    assert.equal(selectionSnapshot.checkedCount, 2, '2 claims not checked')
    assert(selectionSnapshot.statusText.length >= 1, 'review/selection count for 2 selected claims not displayed')
    log.steps.push({ action: 'select 2 claims', selectionSnapshot, focus: await focusHtml() })

    const approveBtn = page.getByRole('button', { name: /approve/i }).first()
    assert((await approveBtn.count()) >= 1 && (await approveBtn.isEnabled()), 'approve button missing or disabled')
    await approveBtn.focus()
    await page.keyboard.press('Enter')
    await page.waitForTimeout(220)

    const getRowStates = () => page.evaluate(idxs => {
      const boxes = [...document.querySelectorAll('input[type=checkbox],[role=checkbox]')]
      return idxs.map(i => (boxes[i]?.closest('tr,li,[role=row]')?.innerText || '').replace(/\s+/g, ' ').trim())
    }, claimRows.slice(0, 5).map(c => c.idx))

    const afterApproveRows = await getRowStates()
    assert.notEqual(afterApproveRows[0], claimRows[0].rowText, 'claim 0 did not update on approve')
    assert.notEqual(afterApproveRows[1], claimRows[1].rowText, 'claim 1 did not update on approve')
    assert.equal(afterApproveRows[2], claimRows[2].rowText, 'untouched claim 2 changed on batch approve')
    log.steps.push({ action: 'batch approve', afterApproveRows, focus: await focusHtml() })
    await state()

    const undoBtn = page.getByRole('button', { name: /undo/i }).first()
    assert((await undoBtn.count()) >= 1 && (await undoBtn.isVisible()), 'undo button missing after approval')
    await undoBtn.focus()
    await page.keyboard.press('Enter')
    await page.waitForTimeout(220)
    await assertFocusSurvived('undo')

    const afterUndoRows = await getRowStates()
    assert.equal(afterUndoRows[0], claimRows[0].rowText, 'undo did not restore claim 0')
    assert.equal(afterUndoRows[1], claimRows[1].rowText, 'undo did not restore claim 1')
    assert.equal(afterUndoRows[2], claimRows[2].rowText, 'undo altered untouched claim 2')
    log.postUndoAxe = await audit(page)
    log.steps.push({ action: 'undo approval', afterUndoRows, focus: await focusHtml() })
    return 'completed probes'
  }

  if (id === 'D20') {
    const code = page.locator('code').filter({ hasText: /LONG-TRACKING-0{34}1/ }).first()
    assert((await code.count()) >= 1, 'tracking code element or exact string missing')
    const t = await text()
    assert(t.includes('Tracking') && t.includes('LONG-TRACKING-00000000000000000000000000000000001'), 'fixture copy altered')

    const metrics = await code.evaluate(el => {
      const style = getComputedStyle(el)
      const rect = el.getBoundingClientRect()
      const ancestors = []
      let clippedWithoutScroll = false
      let hasFocusableScroller = false
      for (let p = el; p && p !== document.documentElement; p = p.parentElement) {
        const ps = getComputedStyle(p)
        const pr = p.getBoundingClientRect()
        if (ps.overflowX === 'auto' || ps.overflowX === 'scroll') {
          if (p.scrollWidth > p.clientWidth && p.tabIndex >= 0) hasFocusableScroller = true
          break
        }
        if ((ps.overflowX === 'hidden' || ps.overflowX === 'clip') && (rect.right > pr.right + 1 || rect.left < pr.left - 1 || ps.textOverflow === 'ellipsis')) {
          clippedWithoutScroll = true
        }
        ancestors.push({ tag: p.localName, overflowX: ps.overflowX, textOverflow: ps.textOverflow })
      }
      return {
        overflow: Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth),
        userSelect: style.userSelect,
        pointerEvents: style.pointerEvents,
        wordBreak: style.wordBreak,
        overflowWrap: style.overflowWrap,
        clippedWithoutScroll,
        hasFocusableScroller,
        box: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
      }
    })

    assert.equal(metrics.overflow, 0, 'horizontal overflow at width')
    assert(!metrics.clippedWithoutScroll, 'tracking code is clipped by overflow:hidden/clip or ellipsis')
    assert.notEqual(metrics.userSelect, 'none', 'code user-select is none')
    assert.notEqual(metrics.pointerEvents, 'none', 'code pointer-events is none')

    // Real mouse drag selection across code bounding box
    const box = await code.boundingBox()
    assert(box && box.width > 10 && box.height > 4, 'code bounding box collapsed')
    await page.mouse.move(box.x + 2, box.y + Math.min(8, box.height / 2))
    await page.mouse.down()
    await page.mouse.move(box.x + Math.max(box.width - 2, 10), box.y + box.height - Math.min(6, box.height / 2))
    await page.mouse.up()
    metrics.dragSelectedLength = await page.evaluate(() => window.getSelection().toString().length)
    assert(metrics.dragSelectedLength >= 10, `pointer drag selection failed (len=${metrics.dragSelectedLength})`)
    log.metrics = metrics
    await state()
    return 'completed probes'
  }

  if (id === 'D27') {
    const stripClock = s => s.replace(/\b\d{1,2}:\d{2}:\d{2}\b/g, '').trim()
    const pauseBtn = page.getByRole('button', { name: /pause/i }).first()
    const nextBtn = page.getByRole('button', { name: /next/i }).first()
    assert((await pauseBtn.count()) >= 1, 'missing Pause control')
    assert((await nextBtn.count()) >= 1, 'missing Next control')

    // Verify unpaused display actually advances before pausing
    const initialUnpaused = stripClock(await text())
    await page.waitForTimeout(3500)
    const afterWaitUnpaused = stripClock(await text())
    assert.notEqual(afterWaitUnpaused, initialUnpaused, 'D27 normal-motion display did not advance within 3500ms')

    await pauseBtn.focus()
    assert(await pauseBtn.evaluate(el => el === document.activeElement), 'Pause button not keyboard focusable')
    await page.keyboard.press('Enter')
    await page.waitForTimeout(200)
    const pausedItem = stripClock(await text())

    await nextBtn.focus()
    await page.keyboard.press('Enter')
    await page.waitForTimeout(200)
    const nextItem = stripClock(await text())
    assert.notEqual(nextItem, pausedItem, 'Next control did not advance arrival item')
    await assertFocusSurvived('Next')

    // Wait 3500ms to confirm Pause persisted across Next
    await page.waitForTimeout(3500)
    const settledItem = stripClock(await text())
    assert.equal(settledItem, nextItem, 'display auto-advanced despite Pause after Next')
    log.steps.push({ action: 'unpaused-loop + pause + next + 3500ms settle', text: settledItem.slice(0, 500), focus: await focusHtml() })
    await state()
    return 'completed probes'
  }

  return 'UNVERIFIED'
}

async function measure(browser, root, width) {
  const dir = join(root, String(width))
  await mkdir(dir, { recursive: true })
  const html = await readFile(join(root, 'index.html'))
  const caseId = basename(root).split('-')[0]
  const inspectScript = await readFile(new URL('../../skills/formforge/scripts/inspect.js', import.meta.url), 'utf8')

  const { context, page, consoleLog, blocked } = await openIsolatedPage(browser, html, {
    viewport: { width, height: 900 },
    recordVideo: width === 390 ? { dir, size: { width: 390, height: 900 } } : undefined,
  })
  const log = { width, version: browser.version(), bytes: html.length, console: consoleLog, steps: [], blocked }

  try {
    log.initial = await page.evaluate(() => ({
      overflow: Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth),
      loadMs: performance.getEntriesByType('navigation')[0]?.loadEventEnd ?? null,
      broken: [...document.images].filter(i => !i.naturalWidth).map(i => i.alt),
      text: document.body.innerText,
    }))
    log.tree = await page.locator('body').ariaSnapshot()
    for (const fullPage of [false, true]) {
      await page.screenshot({ path: join(dir, fullPage ? 'full.jpg' : 'viewport.jpg'), fullPage, quality: 87 })
    }
    await page.addScriptTag({ content: axe.source })
    log.axe = await audit(page)

    try {
      log.journey = await journey(page, caseId, dir, log)
    } catch (e) {
      log.journey = 'review'
      log.error = e.message.slice(0, 600)
      await page.screenshot({ path: join(dir, 'state.jpg'), quality: 85 }).catch(() => {})
    }
  } catch (e) {
    log.incomplete = String(e)
  } finally {
    await context.close()
    if (page.video()) await rename(await page.video().path(), join(dir, 'interaction.webm'))
  }

  // Isolated stress + reduced-motion + forced-colors contexts at 320px (or per width)
  if (width === 320) {
    // 1. 200% root font-size in fresh context
    const tCtx = await openIsolatedPage(browser, html, { viewport: { width: 320, height: 900 } })
    try {
      const beforeFonts = await tCtx.page.evaluate(() => ({
        body: parseFloat(getComputedStyle(document.body).fontSize),
        h: document.querySelector('h1,h2') ? parseFloat(getComputedStyle(document.querySelector('h1,h2')).fontSize) : null,
      }))
      await tCtx.page.evaluate(() => { document.documentElement.style.fontSize = '200%' })
      await tCtx.page.waitForTimeout(250)
      const probe200 = await tCtx.page.evaluate(inspectScript).catch(e => ({ error: String(e) }))
      log.text200 = await tCtx.page.evaluate(prev => {
        const bodyNow = parseFloat(getComputedStyle(document.body).fontSize)
        const hEl = document.querySelector('h1,h2')
        const hNow = hEl ? parseFloat(getComputedStyle(hEl).fontSize) : null
        return {
          overflow: Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth),
          scrollWidth: document.documentElement.scrollWidth,
          bodyFontScaled: bodyNow > prev.body * 1.4,
          headingFontScaled: (prev.h && hNow) ? (hNow > prev.h * 1.4) : null,
        }
      }, beforeFonts)
      log.text200.probeFindings = probe200.findings || []
      await tCtx.page.screenshot({ path: join(dir, 'enlarged.jpg'), fullPage: true, quality: 85 })
    } finally {
      await tCtx.context.close()
    }

    // 2. WCAG 1.4.4 200% zoom on 1280x900 -> 640x450 @ 2x scale
    const zCtx = await openIsolatedPage(browser, html, { viewport: { width: 640, height: 450 }, scale: 2 })
    try {
      log.zoom200 = await zCtx.page.evaluate(() => ({
        overflow: Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth),
        scrollWidth: document.documentElement.scrollWidth,
      }))
    } finally {
      await zCtx.context.close()
    }

    // 3. Forced-colors check at 320px
    const fcCtx = await openIsolatedPage(browser, html, { viewport: { width: 320, height: 900 }, forcedColors: 'active' })
    try {
      await fcCtx.page.addScriptTag({ content: axe.source })
      log.forcedColorsAxe = await audit(fcCtx.page)
    } finally {
      await fcCtx.context.close()
    }
  }

  // Isolated reduced-motion check at every width
  const rmCtx = await openIsolatedPage(browser, html, { viewport: { width, height: 900 }, reducedMotion: 'reduce' })
  try {
    const stripClock = s => s.replace(/\b\d{1,2}:\d{2}:\d{2}\b/g, '').trim()
    const rmInitialText = stripClock(await rmCtx.page.locator('body').innerText())
    let rmAutoAdvanced = false
    if (caseId === 'D27') {
      await rmCtx.page.waitForTimeout(3500)
      rmAutoAdvanced = stripClock(await rmCtx.page.locator('body').innerText()) !== rmInitialText
    }
    log.reduced = await rmCtx.page.evaluate(() => ({
      animations: document.getAnimations().length,
      runningAnimations: document.getAnimations().filter(a => a.playState === 'running').length,
      overflow: Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth),
      text: document.body.innerText,
    }))
    log.reduced.autoAdvanced = rmAutoAdvanced
  } finally {
    await rmCtx.context.close()
  }

  await writeFile(join(dir, 'log.json'), JSON.stringify(log, null, 2))
  console.log(root, width, log.journey, log.error?.slice(0, 70), log.incomplete, log.axe?.map(x => x.id))
}

const browser = await chromium.launch()
try {
  for (const root of process.argv.slice(2)) {
    for (const w of widths) {
      await measure(browser, root, w)
    }
  }
} finally {
  await browser.close()
}
