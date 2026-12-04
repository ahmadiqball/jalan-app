// Saves the reviewed map coordinates (server/data/geo-overlay.json) into the
// database: lat/lng on public.places, and lat/lng on each stop inside
// public.templates.data. Only fills coordinates that are still empty, so
// anything an admin placed by hand is kept.
//
// Dry run by default: prints what would change and writes nothing.
//   node --env-file=.env scripts/apply-geo.mjs           # preview
//   node --env-file=.env scripts/apply-geo.mjs --write   # save
// After a successful --write the overlay can be emptied ({"stops":{},"places":{}}).
import fs from 'fs'
import { createClient } from '@supabase/supabase-js'

const WRITE = process.argv.includes('--write')
const url = process.env.NUXT_SUPABASE_URL
const key = process.env.NUXT_SUPABASE_SERVICE_KEY
if (!url || !key) { console.error('NUXT_SUPABASE_URL / NUXT_SUPABASE_SERVICE_KEY missing (run with --env-file=.env)'); process.exit(1) }
const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
const GEO = JSON.parse(fs.readFileSync('server/data/geo-overlay.json', 'utf8'))

const { data: places, error: pe } = await db.from('places').select('id,name,lat,lng')
if (pe) throw pe
const placeJobs = places.filter((p) => p.lat == null && GEO.places[p.id]).map((p) => ({ id: p.id, name: p.name, lng: GEO.places[p.id][0], lat: GEO.places[p.id][1] }))

const { data: templates, error: te } = await db.from('templates').select('id,data')
if (te) throw te
const tplJobs = []
for (const t of templates) {
  let n = 0
  const days = (t.data.days || []).map((d) => ({
    ...d,
    acts: (d.acts || []).map((a) => {
      const at = a.lat == null ? GEO.stops[a.id] : undefined
      if (!at) return a
      n++
      return { ...a, lng: at[0], lat: at[1] }
    }),
  }))
  if (n) tplJobs.push({ id: t.id, name: t.data.name, n, data: { ...t.data, days } })
}

console.log(`places: ${placeJobs.length} to fill`)
for (const j of placeJobs) console.log(`  ${j.id.padEnd(22)} ${j.name}  →  ${j.lat}, ${j.lng}`)
console.log(`templates: ${tplJobs.length} to update, ${tplJobs.reduce((s, j) => s + j.n, 0)} stops`)
for (const j of tplJobs) console.log(`  ${j.id.padEnd(22)} ${j.name}: ${j.n} stops`)

if (!WRITE) { console.log('\nDry run. Nothing written. Add --write to save.'); process.exit(0) }

for (const j of placeJobs) {
  const { error } = await db.from('places').update({ lat: j.lat, lng: j.lng }).eq('id', j.id).is('lat', null)
  if (error) throw error
}
for (const j of tplJobs) {
  const { error } = await db.from('templates').update({ data: j.data, updated_at: new Date().toISOString() }).eq('id', j.id)
  if (error) throw error
}
console.log('\nSaved.')
