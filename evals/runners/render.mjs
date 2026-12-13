// Isolated, offline Chromium observations. An observation is not a release verdict.
import { chromium } from 'playwright'
import axe from 'axe-core'
import { readFile, writeFile, mkdir, rename } from 'node:fs/promises'
import { join, basename } from 'node:path'
import assert from 'node:assert/strict'
import { observe } from './validation.mjs'

const widths = [320, 390, 768, 1024, 1440]
async function journey(page, id, dir, log) {
  const body = page.locator('body')
  const text = () => body.innerText()
  const button = name => page.getByRole('button', { name })
  const focus = () => page.evaluate(() => document.activeElement.outerHTML.slice(0, 250))
  const dialog = page.getByRole('dialog')
  const act = async (name, keyboard=false) => {
    const target = button(name)
    if (keyboard) {
      for (let i=0; i<24; i++) {
        if (await target.evaluate(el=>el===document.activeElement)) break
        await page.keyboard.press('Tab')
      }
      assert(await target.evaluate(el=>el===document.activeElement), 'unreachable '+name)
      await page.keyboard.press('Enter')
    } else await target.click()
    await page.waitForTimeout(120)
    log.steps.push({action:String(name),keyboard,text:await text(),focus:await focus()})
  }
  const state = async () => {
    await page.screenshot({path:join(dir,'state.jpg'), quality:88})
    log.stateAxe = await audit(page)
  }
  if (id==='D01') {
    assert.match(await text(), /£\s*35/)
    await act(/increase/i,true)
    await act(/reserve/i)
    assert.match(await dialog.innerText(), /£\s*70/)
    await state()
    await act(/cancel/i,true)
    assert(await button(/reserve/i).evaluate(el=>el===document.activeElement),'cancel focus')
    await act(/increase/i)
    await act(/increase/i)
    if (await button(/increase/i).isEnabled()) await act(/increase/i)
    await act(/reserve/i,true)
    assert.match(await dialog.innerText(), /£\s*140/)
    await page.keyboard.press('Escape')
    assert(await dialog.isHidden() && await button(/reserve/i).evaluate(el=>el===document.activeElement),'Escape focus')
    for(let i=0;i<4 && await button(/decrease/i).isEnabled();i++) await act(/decrease/i)
    await act(/reserve/i)
    assert.match(await dialog.innerText(), /£\s*35/)
  } else if (id==='D02') {
    for(const s of ['York','Leeds','Bristol']) assert((await text()).includes(s),s)
    await act(/^late\b/i,true)
    assert.doesNotMatch(await text(), /Bristol/)
    await act(/R17/i)
    assert.match(await dialog.innerText(), /R17/i)
    await state()
    await act(/mark ready/i,true)
    assert(await dialog.isHidden())
    assert.doesNotMatch(await text(), /York|Bristol/)
    assert.match(await text(), /Leeds/)
    log.focusLost = await page.evaluate(()=>document.activeElement===document.body)
    await act(/^all\b/i)
    for(const s of ['York','Leeds','Bristol']) assert((await text()).includes(s),s)
    assert.match(await button(/R17/i).evaluate(el=>el.closest('li,tr,article,[role=row]')?.innerText || el.parentElement.innerText),/ready/i)
    assert(!log.focusLost,'lost focus on row removal')
  } else if (id==='V01') {
    const field = page.getByRole('textbox',{name:/name/i})
    const size = page.locator('input[type=number],select')
    await act(/review/i)
    assert(await dialog.isHidden())
    await field.fill('Ada')
    const radios = page.getByRole('radio')
    if(await radios.count()) {
      assert.equal(await radios.count(),5)
      await radios.first().focus()
      await page.keyboard.press('ArrowRight')
      await page.keyboard.press('ArrowRight')
      assert(await radios.nth(2).isChecked())
    } else if(await size.evaluate(el=>el.tagName==='SELECT')) {
      assert.equal(await size.locator('option[value="6"]:enabled').count(),0)
      await size.selectOption({value:'3'})
    } else {
      await size.fill('6')
      await act(/review/i)
      assert(await dialog.isHidden())
      await size.fill('3')
    }
    await act(/review/i,true)
    assert.match(await dialog.innerText(),/Ada/)
    assert.match(await dialog.innerText(),/3/)
    await state()
    await act(/edit/i,true)
    assert(await dialog.isHidden())
    assert.equal(await field.inputValue(),'Ada')
    if(await radios.count()) assert(await radios.nth(2).isChecked())
    else assert.equal(await size.inputValue(),'3')
    assert(await page.evaluate(()=>document.activeElement!==document.body))
  } else if (id==='V02') {
    await act(/^ink$/i,true)
    await state()
    await act(/^sand$/i)
    await page.waitForTimeout(450)
    await page.screenshot({path:join(dir,'restored.jpg')})
    log.manual='Inspect dial and finish text'
  } else return observe(page,id,log,state)
  return 'completed probes'
}

async function audit(page) {
  return page.evaluate(async () => (await window.axe.run()).violations.map(v=>({
    id:v.id, impact:v.impact, nodes:v.nodes.map(n=>[n.target,n.failureSummary])
  })))
}
async function measure(browser, root, width) {
  const dir=join(root,String(width))
  await mkdir(dir,{recursive:true})
  const html=await readFile(join(root,'index.html'))
  const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',
    recordVideo:width===390?{dir,size:{width:390,height:900}}:undefined})
  const page=await context.newPage()
  page.setDefaultTimeout(2200)
  const log={width,version:browser.version(),bytes:html.length,console:[],steps:[],blocked:[]}
  page.on('console',m=>log.console.push([m.type(),m.text()]))
  page.on('pageerror',err=>log.console.push(['error',String(err)]))
  const url='http://localhost/'
  await context.route('**/*',route=>{
    if(route.request().url()===url) return route.fulfill({contentType:'text/html',body:html})
    log.blocked.push(route.request().url())
    return route.abort()
  })
  await context.routeWebSocket(/.*/,ws=>ws.close())
  try {
    await page.goto(url)
    await page.evaluate(()=>document.fonts.ready)
    await page.waitForTimeout(450)
    log.initial=await page.evaluate(()=>({
      overflow:document.documentElement.scrollWidth-innerWidth,
      loadMs:performance.getEntriesByType('navigation')[0].loadEventEnd,
      broken:[...document.images].filter(i=>!i.naturalWidth).map(i=>i.alt),
      text:document.body.innerText
    }))
    log.tree=await page.locator('body').ariaSnapshot()
    for (const fullPage of [false,true]) await page.screenshot({
      path:join(dir,fullPage?'full.jpg':'viewport.jpg'),fullPage,quality:87})
    await page.addScriptTag({content:axe.source})
    log.axe=await audit(page)
    try { log.journey=await journey(page,basename(root).split('-')[0],dir,log) }
    catch(e) {log.journey='review'; log.error=e.message.slice(0,600)}
    await page.emulateMedia({reducedMotion:'reduce'})
    await page.reload()
    await page.waitForTimeout(300)
    log.reduced=await page.evaluate(()=>({animations:document.getAnimations().length,
      overflow:document.documentElement.scrollWidth-innerWidth,text:document.body.innerText}))
  } catch(e) {log.incomplete=String(e)}
  finally {
    await context.close()
    if (page.video()) await rename(await page.video().path(),join(dir,'interaction.webm'))
    await writeFile(join(dir,'log.json'),JSON.stringify(log,null,2))
    console.log(root,width,log.journey,log.error?.slice(0,70),log.incomplete,log.axe?.map(x=>x.id))
  }
}
const browser=await chromium.launch()
try {
  for (const root of process.argv.slice(2)) {
    await Promise.all(widths.map(w=>measure(browser,root,w)))
  }
} finally {await browser.close()}
