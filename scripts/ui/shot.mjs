// One screenshot of a public page.
// node --env-file=.env scripts/ui/shot.mjs <path> <out.png> [w=1280] [h=800] [waitMs=2500]
// env: TYPE=<text> fills the first search box first; SCROLL=<px> scrolls before the shot
import { BASE, page } from './lib.mjs'

const [u, out, w = 1280, h = 800, wait = 2500] = process.argv.slice(2)
const { browser, p } = await page({ w, h })
await p.goto(BASE + u, { waitUntil: 'networkidle' })
await p.waitForTimeout(+wait)
if (process.env.TYPE) { await p.locator('input[type=search]').first().fill(process.env.TYPE); await p.waitForTimeout(1500) }
if (process.env.SCROLL) { await p.mouse.wheel(0, +process.env.SCROLL); await p.waitForTimeout(900) }
await p.screenshot({ path: out })
await browser.close()
console.log(out)
