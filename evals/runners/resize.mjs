// Supplemental observation only. Run on disposable extracted files, never a live app.
import {chromium} from 'playwright'
import {mkdir,readFile} from 'node:fs/promises'
import {basename,join} from 'node:path'
const [dest,...runs]=process.argv.slice(2)
await mkdir(dest,{recursive:true})
const inspect=await readFile(new URL('../../skills/formforge/scripts/inspect.js',import.meta.url),'utf8')
const browser=await chromium.launch()
try {
  for (const dir of runs) {
    const run=basename(dir)
    const page=await browser.newPage({viewport:{width:320,height:900},serviceWorkers:'block',reducedMotion:'reduce'})
    const body=await readFile(join(dir,'index.html'))
    await page.route('**/*',r=>r.request().url()==='http://localhost/'?
      r.fulfill({contentType:'text/html',body}):r.abort())
    await page.routeWebSocket(/.*/,socket=>socket.close())
    await page.goto('http://localhost/')
    const record={run}
    for (const mode of ['initial','enlarged']) {
      if(mode==='enlarged') await page.evaluate(()=>{document.documentElement.style.fontSize='200%'})
      await page.evaluate(()=>document.fonts.ready)
      await page.waitForTimeout(150)
      record[mode]=await page.evaluate(()=>{
        const root=document.documentElement
        const clipped=[]
        for(const h of document.querySelectorAll('h1,h2,h3,h4,h5,h6')){
          const texts=document.createTreeWalker(h,NodeFilter.SHOW_TEXT)
          while(texts.nextNode()){
            const node=texts.currentNode
            if(!node.data.trim())continue
            const range=document.createRange()
            range.selectNodeContents(node)
            for(const rect of range.getClientRects()){
              for(let p=node.parentElement;p;p=p.parentElement){
                if(!['clip','hidden'].includes(getComputedStyle(p).overflowX))continue
                const box=p.getBoundingClientRect()
                if(rect.left<box.left-1 || rect.right>box.right+1){
                  clipped.push({text:node.data.trim().slice(0,60),ancestor:p.localName,
                    fragment:[rect.left,rect.right],bounds:[box.left,box.right]})
                  break
                }
              }
            }
          }
        }
        return {rootSize:getComputedStyle(root).fontSize,width:root.scrollWidth,clipped}
      })
      record[mode].probe=(await page.evaluate(inspect)).findings.filter(f=>f.issue==='check clipped heading')
      await page.screenshot({path:join(dest,run+'-'+mode+'.jpg'),quality:86,fullPage:true})
    }
    console.log(JSON.stringify(record))
    await page.close()
  }
} finally {await browser.close()}
