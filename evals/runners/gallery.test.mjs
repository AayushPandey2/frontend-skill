import test from 'node:test'
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {chromium} from 'playwright'
import axe from 'axe-core'

test('archive viewer compares repairs and handles missing evidence', {timeout:30000}, async t=>{
  const server=spawn('python3',['runners/gallery.py','--port','0'])
  t.after(()=>server.kill())
  const [address]=await once(server.stdout,'data')
  const browser=await chromium.launch()
  t.after(()=>browser.close())
  const page=await browser.newPage({viewport:{width:320,height:900}})
  page.setDefaultTimeout(6000)
  await page.goto(address.toString().trim().split(' ').at(-1))
  await page.selectOption('#task','V02')
  await page.selectOption('#width','768')
  await page.selectOption('#left','F')
  await page.selectOption('#right','repair')
  await page.waitForFunction(()=>document.images.length===2 && [...document.images].every(i=>i.naturalWidth===768))
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),320)
  await page.addScriptTag({content:axe.source})
  assert.deepEqual(await page.evaluate(async()=> (await axe.run()).violations.map(v=>v.id)),[])
  await page.selectOption('#capture','interaction.webm')
  await page.waitForFunction(()=>document.querySelectorAll('video').length===2 && [...document.querySelectorAll('video')].every(v=>v.readyState>=1))
  await page.selectOption('#task','V13')
  await page.selectOption('#capture','state.jpg')
  await page.getByText('Capture unavailable for this run').waitFor()
  assert.equal((await page.request.get(new URL('/V02-F/768/index.html',page.url()).href)).status(),404)
})
