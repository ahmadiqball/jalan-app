// Browser E2E for the handoff features. Needs a production build on :3000
// (pnpm build && node --env-file=.env .output/server/index.mjs) and a Playwright
// Chromium (pnpm dlx playwright install chromium). Output: scratch/e2e or $E2E_OUT.
// Usage: pnpm test:e2e [split|transport|barang|rute|kurasi|sewa|roundTrip|account|app|promo|guide|legal|hari|sheets|anggota]
import fs from 'fs'
import { start, stop, report, OUT } from './harness.mjs'
const only = process.argv[2]
const suites = { split: './split.mjs', transport: './transport.mjs', barang: './barang.mjs', rute: './rute.mjs', kurasi: './kurasi.mjs', sewa: './sewa.mjs', roundTrip: './kurasi.mjs', account: './account.mjs', app: './app.mjs', promo: './promo.mjs', guide: './guide.mjs', legal: './legal.mjs', hari: './hari.mjs', sheets: './sheets.mjs', anggota: './anggota.mjs' }
await start()
for (const [name, file] of Object.entries(suites)) {
  if (only && only !== name) continue
  if (!fs.existsSync(new URL(file, import.meta.url))) continue
  const mod = await import(file)
  await mod[name + 'Cases']()
}
fs.mkdirSync(OUT, { recursive: true })
await stop()
const prev = fs.existsSync(OUT + '/results.json') ? JSON.parse(fs.readFileSync(OUT + '/results.json')) : []
const merged = [...prev.filter((p) => !report().some((r) => r.id === p.id)), ...report()]
fs.writeFileSync(OUT + '/results.json', JSON.stringify(merged, null, 2))
