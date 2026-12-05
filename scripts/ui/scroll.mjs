// Screen-by-screen shots while scrolling a public page (how it really reads on a phone),
// plus a contact sheet and the audit numbers.
// node --env-file=.env scripts/ui/scroll.mjs <path> <tag> [w=390] [h=844] [step=700]
import { BASE, auditInPage, outDir, page } from './lib.mjs'
import { sheet } from './sheet.mjs'

const [u, tag, w = 390, h = 844, step = 700] = process.argv.slice(2)
const dir = outDir(tag)
const { browser, p } = await page({ w, h })
await p.goto(BASE + u, { waitUntil: 'networkidle' })
await p.waitForTimeout(2500)
console.log(JSON.stringify(await p.evaluate(auditInPage)))
const shots = []
const total = await p.evaluate(() => document.documentElement.scrollHeight)
for (let y = 0, i = 0; y < total && i < 40; y += +step, i++) {
  await p.evaluate((yy) => window.scrollTo(0, yy), y)
  // pop-in cards wait for the scroll; give them time or they look missing
  await p.waitForTimeout(1200)
  const f = `${dir}/s${String(i).padStart(2, '0')}.png`
  await p.screenshot({ path: f }); shots.push(f)
}
await browser.close()
await sheet(`${dir}/sheet.png`, shots, { cols: 7, w: 260 })
console.log(`${shots.length} shots -> ${dir}/sheet.png`)
