import {chromium} from 'playwright'
import axe from 'axe-core'
import {readdir} from 'node:fs/promises'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
const lab=resolve(process.argv[2] || 'skills/formforge/laboratory')
const browser=await chromium.launch()
const files=(await readdir(lab,{withFileTypes:true})).filter(f=>f.isDirectory()).map(f=>f.name+'/demo.html')
try {
  for (const file of ['index.html',...files]) {
    await Promise.all([320,390,768,1024,1440].map(async width=>{
      const p=await browser.newPage({viewport:{width,height:900},reducedMotion:'reduce'})
      const errors=[]
      p.on('pageerror',e=>errors.push(String(e)))
      await p.route(/^https?:/,route=>route.abort())
      await p.goto(pathToFileURL(resolve(lab,file)).href)
      await p.addScriptTag({content:axe.source})
      const result=await p.evaluate(async()=>({
        overflow:document.documentElement.scrollWidth-innerWidth,
        animations:document.getAnimations().length,
        axe:(await axe.run()).violations.map(v=>[v.id,v.impact,v.nodes.map(n=>n.target)])
      }))
      console.log(JSON.stringify({file,width,errors,...result}))
      await p.close()
    }))
  }
} finally { await browser.close() }
