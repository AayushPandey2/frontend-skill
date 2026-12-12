import test from 'node:test'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import axe from 'axe-core'

for(const width of [320,390,768,1024,1440]) {
  test('offline examples at '+width,async t=>{
    const browser=await chromium.launch()
    t.after(()=>browser.close())
    const page=await browser.newPage({viewport:{width,height:900},reducedMotion:'reduce'})
    page.setDefaultTimeout(4000)
    const errors=[]
    page.on('pageerror',err=>errors.push(String(err)))
    await page.route(/^https?:/,route=>route.abort())
    async function load(name){
      await page.goto(new URL('../../library/laboratory/'+name+'/demo.html',import.meta.url).href)
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0)
      await page.addScriptTag({content:axe.source})
      assert.deepEqual(await page.evaluate(async()=>(await axe.run()).violations.map(v=>v.id)),[])
    }
    await load('operational-queue')
    const search=page.locator('#station-search')
    const rows=page.locator('#stations tr:visible')
    await search.fill('rIvEr')
    assert.equal(await rows.count(),1)
    await search.fill('absent')
    assert.equal(await rows.count(),0)
    assert.match(await page.locator('#table-status').innerText(),/No stations/)
    await page.locator('#clear-filter').click()
    assert(await search.evaluate(el=>el===document.activeElement))
    assert.equal(await rows.count(),4)
    for (const hours of ['5','14']){
      await page.locator('#sort-hours').press('Enter')
      assert.equal(await rows.first().getAttribute('data-hours'),hours)
    }
    await page.locator('#preview').click()
    assert(await page.locator('#email').evaluate(el=>el.matches(':invalid') && el===document.activeElement))
    await load('spotlight-bento')
    await page.locator('#tab-inbox').press('ArrowRight')
    assert.equal(await page.locator('#tab-activity').getAttribute('aria-selected'),'true')
    const trigger=page.locator('#open-review')
    await trigger.press('Enter')
    assert(await page.getByRole('dialog').isVisible())
    await page.keyboard.press('Escape')
    assert(await trigger.evaluate(el=>el===document.activeElement))
    await trigger.click()
    await page.getByRole('button',{name:'Approve proof'}).click()
    await page.getByText('Proof A approved and ready.').waitFor()
    assert.deepEqual(errors,[])
  })
}
