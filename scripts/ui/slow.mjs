// What people see while data loads: every API call held back, shots at 0.4s and 1.6s.
// node --env-file=.env scripts/ui/slow.mjs [tag=slow] [width=390] [delayMs=3500]
import { start, stop, runCase, Backend, trip, ME } from '../../tests/e2e/harness.mjs'
import { PAGES, outDir } from './lib.mjs'
import { sheet } from './sheet.mjs'

const [tag = 'slow', width = 390, delay = 3500] = process.argv.slice(2)
const dir = outDir(tag)
process.env.E2E_OUT = dir
const shots = []
await start()
await runCase({ id: 'slow', title: 'loading states' }, { user: ME, desktop: +width >= 1200, width: +width, backend: new Backend([trip()]) }, async (t) => {
  const p = t.page
  await p.route('**/api/**', async (r) => { await new Promise((res) => setTimeout(res, +delay)); await r.fallback() })
  for (const [n, u] of PAGES.slice(0, 12)) {
    const go = p.goto('http://localhost:3000' + u).catch(() => {})
    await p.waitForTimeout(400); await p.screenshot({ path: `${dir}/${n}-a.png` }); shots.push(`${dir}/${n}-a.png`)
    await p.waitForTimeout(1200); await p.screenshot({ path: `${dir}/${n}-b.png` }); shots.push(`${dir}/${n}-b.png`)
    await go
  }
  t.check(true, 'captured')
})
await stop()
await sheet(`${dir}/sheet.png`, shots, { cols: 8, w: 240 })
console.log(`-> ${dir}/sheet.png`)
