// Replay initial states offline and record the portable probe alongside prior observations.
import {chromium} from 'playwright'
import {readFile} from 'node:fs/promises'
import {join,basename} from 'node:path'
const script=await readFile(new URL('../../skills/formforge/scripts/inspect.js',import.meta.url),'utf8')
const browser=await chromium.launch()
try {
  for(const dir of process.argv.slice(2)){
    const html=await readFile(join(dir,'index.html'))
    const results=[]
    for(const width of [320,390,768,1024,1440]){
      const page=await browser.newPage({viewport:{width,height:900},serviceWorkers:'block'})
      await page.route('**/*',r=>r.request().url()==='http://localhost/'?
        r.fulfill({contentType:'text/html',body:html}):r.abort())
      await page.routeWebSocket(/.*/,socket=>socket.close())
      await page.goto('http://localhost/')
      await page.evaluate(()=>document.fonts.ready)
      const log=JSON.parse(await readFile(join(dir,String(width),'log.json'),'utf8'))
      const observed=await page.evaluate(script)
      results.push({...observed,baselineOverflow:log.initial.overflow,
        axeLabelTargets:log.axe.filter(v=>v.id==='label-content-name-mismatch').flatMap(v=>v.nodes.map(n=>n[0]))})
      await page.close()
    }
    console.log(JSON.stringify({run:basename(dir),results}))
  }
}finally{await browser.close()}
