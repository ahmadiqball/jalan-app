// Signed-in tour of the app (fake backend from tests/e2e, never touches Supabase):
// a full-page shot of each screen at one width, the audit numbers, and a contact sheet.
// node --env-file=.env scripts/ui/tour.mjs <tag> [width=390] [only,these,names]
// width 1280 = desktop. Needs a build running on :3000.
import { start, stop, runCase, Backend, trip, ME } from '../../tests/e2e/harness.mjs'
import { PAGES, auditInPage, outDir } from './lib.mjs'
import { sheet } from './sheet.mjs'

process.env.UI_GL ||= '1'
const [tag = 'tour', width = 390, only] = process.argv.slice(2)
const dir = outDir(tag)
process.env.E2E_OUT = dir

const pages = only ? PAGES.filter(([n]) => only.split(',').includes(n)) : PAGES
const desktop = +width >= 1200
const shots = []

await start()
await runCase({ id: 'tour', title: `tour ${width}px` }, {
  user: ME, desktop, width: +width,
  backend: new Backend([trip(), trip({ id: 't2', name: 'Jogja santai', place: 'Yogyakarta', mat: 'kota', status: 'jalan' })]),
}, async (t) => {
  for (const [name, url] of pages) {
    await t.go(url); await t.pause(1200)
    console.log(name.padEnd(10), JSON.stringify(await t.page.evaluate(auditInPage)))
    const f = `${dir}/${name}.png`
    await t.page.screenshot({ path: f, fullPage: !desktop }); shots.push(f)
  }
  t.check(true, 'captured')
})
await stop()
await sheet(`${dir}/sheet.png`, shots, { cols: desktop ? 3 : 6, w: desktop ? 640 : 300 })
console.log(`-> ${dir}/sheet.png`)
