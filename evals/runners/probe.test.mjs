import test from 'node:test'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {readFile} from 'node:fs/promises'

const inspect=await readFile(new URL('../../skills/formforge/scripts/inspect.js',import.meta.url),'utf8')
test('in-page diagnostics distinguish local scroll, hidden icons, focus and state changes',async t=>{
  const browser=await chromium.launch()
  t.after(()=>browser.close())
  const page=await browser.newPage({viewport:{width:320,height:640},reducedMotion:'reduce'})
  await page.setContent(`<h1>Records</h1>
    <div style="overflow:auto"><div id="wide-child" style="width:600px">Rows</div></div>
    <button aria-label="Next">Next<span aria-hidden="true"> →</span></button>
    <button aria-label="Increase">+</button>
    <button aria-label="Save"><span>Sa</span><span>ve</span></button>
    <button id="edit" aria-label="Edit item">Edit <span>item</span></button>`)
  const before=await page.content()
  const clean=await page.evaluate(inspect)
  assert.equal(clean.overflow,0)
  assert.deepEqual(clean.findings,[])
  assert.equal(clean.reducedMotion,true)
  assert.equal(await page.content(),before)
  await page.locator('#edit').focus()
  await page.evaluate(()=>{
    document.querySelector('#edit span').textContent='estimate'
    document.body.insertAdjacentHTML('beforeend','<h3>Totals</h3><div id="wide" style="width:540px">Extra</div><button style="width:40px;overflow:hidden;white-space:nowrap">See remaining records</button>')
  })
  const changed=await page.evaluate(inspect)
  assert.equal(changed.focus,'#edit')
  assert(changed.overflow>0)
  assert.deepEqual(changed.findings.map(f=>f.issue),[
    'compare visible text with accessible name','heading level skipped','outside viewport','check clipped control'])
  assert(!changed.findings.some(f=>f.element==='#wide-child'))
  await page.setContent('<button style="width:28px;overflow-wrap:anywhere">Continue</button><button style="width:48px">Run now</button>')
  const split=await page.evaluate(inspect)
  assert.equal(split.overflow,0)
  assert.deepEqual(split.findings.map(f=>f.issue),['check split word or identifier'])
  await page.setViewportSize({width:1024,height:700})
  assert.equal((await page.evaluate(inspect)).overflow,0)
})

test('heading clipping can be local and only appear with larger text',async t=>{
  const browser=await chromium.launch()
  t.after(()=>browser.close())
  const page=await browser.newPage({viewport:{width:320,height:900}})
  await page.setContent(`<style>section{width:130px;overflow:hidden}h1,h2{font:1rem monospace}</style>
    <section><h1 id="title"><span>Community</span></h1></section>
    <section style="overflow:auto"><h2>Internationalization</h2></section>
    <section><h2>Map<span aria-hidden="true">............................</span></h2></section>`)
  assert.deepEqual((await page.evaluate(inspect)).findings,[])
  await page.evaluate(()=>{document.documentElement.style.fontSize='200%'})
  const before=await page.content()
  const report=await page.evaluate(inspect)
  assert.equal(report.overflow,0)
  assert.deepEqual(report.findings,[{element:'#title',issue:'check clipped heading'}])
  assert.equal(await page.content(),before)
})
