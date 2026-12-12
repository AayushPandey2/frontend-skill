import lighthouse from 'lighthouse'
import {chromium} from 'playwright'
import {readFile} from 'node:fs/promises'
import {createServer} from 'node:http'
import {basename,join} from 'node:path'
import {once} from 'node:events'
import {createServer as reserve} from 'node:net'

for(const dir of process.argv.slice(2)) {
  const body=await readFile(join(dir,'index.html'))
  const server=createServer((req,res)=>{
    res.setHeader('Content-Type','text/html')
    res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:")
    res.end(body)
  }).listen(0,'127.0.0.1')
  await once(server,'listening')
  const temp=reserve().listen(0,'127.0.0.1')
  await once(temp,'listening')
  const {port}=temp.address()
  await new Promise(resolve=>temp.close(resolve))
  const browser=await chromium.launch({args:['--remote-debugging-port='+port]})
  try {
    const {lhr}=await lighthouse('http://127.0.0.1:'+server.address().port+'/',{
      port,onlyCategories:['performance','accessibility'],logLevel:'error',maxWaitForLoad:15000
    })
    const metrics=['largest-contentful-paint','cumulative-layout-shift','total-blocking-time']
    console.log(JSON.stringify({run:basename(dir),version:lhr.lighthouseVersion,
      error:lhr.runtimeError,warnings:lhr.runWarnings,
      scores:Object.fromEntries(Object.entries(lhr.categories).map(([k,v])=>[k,v.score])),
      ...Object.fromEntries(metrics.map(m=>[m,lhr.audits[m]?.numericValue??null]))}))
  } catch(e) {console.log(JSON.stringify({run:basename(dir),error:String(e)}))}
  finally {await browser.close();server.close()}
}
