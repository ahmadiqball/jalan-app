// Contact sheet: many screenshots side by side in one image, each labelled.
// node scripts/ui/sheet.mjs <out.png> <cols> <colWidth> <a.png> <b.png> ...
import { chromium } from 'playwright-core'
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { findChromium } from '../../tests/e2e/harness.mjs'

export async function sheet(out, files, { cols = 4, w = 400 } = {}) {
  const cells = files.map((f) => `<div style="position:relative"><img src="${pathToFileURL(path.resolve(f))}" style="width:100%;display:block"><b style="position:absolute;top:4px;left:4px;background:#ff0;font:14px monospace;padding:2px 4px">${path.basename(f, '.png')}</b></div>`).join('')
  const html = path.resolve(out.replace(/\.png$/, '.html'))
  fs.writeFileSync(html, `<body style="margin:0;display:grid;grid-template-columns:repeat(${cols},${w}px);gap:4px;background:#000;align-items:start">${cells}</body>`)
  const b = await chromium.launch({ executablePath: findChromium(), args: ['--no-sandbox', '--allow-file-access-from-files'] })
  const p = await b.newPage({ viewport: { width: cols * (w + 4), height: 400 } })
  await p.goto(pathToFileURL(html).href); await p.waitForTimeout(500)
  await p.screenshot({ path: out, fullPage: true })
  await b.close(); fs.rmSync(html)
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [out, cols, w, ...files] = process.argv.slice(2)
  await sheet(out, files, { cols: +cols, w: +w })
  console.log(out)
}
