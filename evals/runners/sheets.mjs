// Make a review contact sheet from unmodified browser captures.
import {chromium} from 'playwright'
import {readdir, readFile} from 'node:fs/promises'
import {join} from 'node:path'
const browser=await chromium.launch()
try {
  for(const root of process.argv.slice(2)){
    const page=await browser.newPage({viewport:{width:1250,height:900}})
    let html='<style>body{margin:0;background:#333}section{display:flex;gap:6px;border-bottom:6px solid #333;align-items:start}b{font:22px monospace;color:white}</style>'
    for(const alias of (await readdir(root)).filter(x=>/^\d+$/.test(x))){
      html+='<section><b>'+alias+'</b>'
      for(const [w,shot,size] of [[1440,'viewport',682],[390,'full',210],[320,'state',172],[768,'viewport',125]]){
        const bytes=await readFile(join(root,alias,String(w),shot+'.jpg')).catch(()=>null)
        if(bytes)html+='<img width="'+size+'" src="data:image/jpeg;base64,'+bytes.toString('base64')+'">'
      }
      html+='</section>'
    }
    await page.setContent(html)
    await page.screenshot({path:join(root,'contact.jpg'),quality:92,fullPage:true})
    await page.close()
  }
}finally{await browser.close()}
