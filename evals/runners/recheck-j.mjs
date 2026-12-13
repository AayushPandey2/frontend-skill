// Post-review check of J only. Never use these implementation-specific checks to score other runs.
import {chromium} from 'playwright'
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {join} from 'node:path'
const root=process.argv[2]
const browser=await chromium.launch()
try{
  for(const width of [320,390,768,1024,1440]){
    for(const run of ['D02-J','D02-J2']){
      const log=JSON.parse(await readFile(join(root,run,String(width),'log.json')))
      const counts=[log.initial,...log.steps].map(o=>Number(o.text.match(/(\d+) late/i)?.[1]))
      console.log(JSON.stringify({run,width,counts}))
      assert.deepEqual(counts,[2,2,2,1,1])
    }
    const run='V02-J'
    const page=await browser.newPage({viewport:{width,height:900},serviceWorkers:'block'})
    const body=await readFile(join(root,run,'index.html'))
    await page.route('**/*',r=>r.request().url()==='http://localhost/'?
      r.fulfill({body,contentType:'text/html'}):r.abort())
    await page.routeWebSocket(/.*/,socket=>socket.close())
    await page.goto('http://localhost/')
    const states=[]
    for(const action of [null,'Ink','Sand']){
      if(action)await page.getByRole('button',{name:action}).click()
      await page.waitForTimeout(450)
      states.push(await page.evaluate(()=>({
        label:document.querySelector('#finish').value,
        caption:document.querySelector('#plate-finish').textContent,
        pressed:[...document.querySelectorAll('button[aria-pressed=true]')].map(b=>b.dataset.choice),
        stops:[...document.querySelectorAll('#dial stop')].map(s=>getComputedStyle(s).stopColor)
      })))
    }
    console.log(JSON.stringify({run,width,states}))
    assert.deepEqual(states.map(s=>s.label),['Sand','Ink','Sand'])
    for(const state of states){
      assert.equal(state.caption,state.label+' dial')
      assert.deepEqual(state.pressed,[state.label])
    }
    assert.notDeepEqual(states[0].stops,states[1].stops)
    assert.deepEqual(states[0],states[2])
    await page.close()
  }
}finally{await browser.close()}
