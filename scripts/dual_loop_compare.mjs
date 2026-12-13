// Stage a blinded A/B comparison packet with randomized option-X / option-Y aliases.
// Keeps the decode key strictly outside <out-dir> at <out-dir>.key.json.
// Usage: node scripts/dual_loop_compare.mjs <seed> <control-shots-dir> <challenger-shots-dir> <out-dir>
import { chromium } from '../evals/node_modules/playwright/index.mjs'
import { mkdir, readdir, copyFile, readFile, writeFile } from 'node:fs/promises'
import { join, dirname, basename } from 'node:path'

const [seedArg, controlDir, challengerDir, outDir] = process.argv.slice(2)
if (!seedArg || !controlDir || !challengerDir || !outDir) {
  console.error('Usage: node scripts/dual_loop_compare.mjs <seed> <controlDir> <challengerDir> <outDir>')
  process.exit(2)
}

const seed = Number(seedArg)
const assignChallengerX = (seed % 2) === 0
const map = assignChallengerX
  ? { 'option-X': { role: 'challenger', src: challengerDir }, 'option-Y': { role: 'control', src: controlDir } }
  : { 'option-X': { role: 'control', src: controlDir }, 'option-Y': { role: 'challenger', src: challengerDir } }

await mkdir(outDir, { recursive: true })
for (const alias of ['option-X', 'option-Y']) {
  const dest = join(outDir, alias)
  await mkdir(dest, { recursive: true })
  const files = (await readdir(map[alias].src)).filter(f => f.endsWith('.jpg'))
  for (const f of files) {
    await copyFile(join(map[alias].src, f), join(dest, f))
  }
}

// Render blinded side-by-side contact sheet compare.jpg
const browser = await chromium.launch()
try {
  const page = await browser.newPage({ viewport: { width: 1360, height: 1000 } })
  const shots = ['1440-above.jpg', '1440-state.jpg', '390-above.jpg', '390-state.jpg']
  let rowsHtml = ''
  for (const s of shots) {
    const xBytes = await readFile(join(outDir, 'option-X', s)).catch(() => null)
    const yBytes = await readFile(join(outDir, 'option-Y', s)).catch(() => null)
    rowsHtml += `<div class="row">
      <figure><figcaption>option-X · ${s}</figcaption>${xBytes ? `<img src="data:image/jpeg;base64,${xBytes.toString('base64')}">` : 'missing'}</figure>
      <figure><figcaption>option-Y · ${s}</figcaption>${yBytes ? `<img src="data:image/jpeg;base64,${yBytes.toString('base64')}">` : 'missing'}</figure>
    </div>`
  }
  await page.setContent(`<!doctype html><html><head><style>
    body{margin:14px;background:#1e1e1e;color:#f5f5f5;font:13px/1.3 monospace}
    .row{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:16px}
    figure{margin:0;background:#111;padding:8px;border:1px solid #444}
    figcaption{margin-bottom:6px;color:#ffd66b;font-weight:700}
    img{display:block;max-width:100%;height:auto}
  </style></head><body>${rowsHtml}</body></html>`)
  await page.screenshot({ path: join(outDir, 'compare.jpg'), type: 'jpeg', quality: 90, fullPage: true })
} finally {
  await browser.close()
}

const keyPath = join(dirname(outDir), `${basename(outDir)}.key.json`)
await writeFile(keyPath, JSON.stringify({
  seed,
  'option-X': map['option-X'].role,
  'option-Y': map['option-Y'].role,
  sources: { 'option-X': map['option-X'].src, 'option-Y': map['option-Y'].src },
}, null, 2))
console.log(JSON.stringify({ outDir, keyPath, shotsCopied: true }))
