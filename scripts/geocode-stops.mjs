// Finds map coordinates for Rute Kelana stops and Kurasi places with
// OpenStreetMap's Nominatim (free; max 1 request a second, no personal data
// sent). Reads the public API of a running app, writes candidates to
// scratch/geo/found.json for review. Nothing is written to the database here.
// Usage: node scripts/geocode-stops.mjs [baseUrl]
import fs from 'fs'
const BASE = process.argv[2] || 'http://localhost:3000'
const OUT = 'scratch/geo/found.json'
const UA = 'KelanaTripPlanner-geocoder/0.1'
const cache = fs.existsSync('scratch/geo/cache.json') ? JSON.parse(fs.readFileSync('scratch/geo/cache.json', 'utf8')) : {}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function search(q) {
  if (q in cache) return cache[q]
  await sleep(1100)
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=id&limit=3&accept-language=id&q=${encodeURIComponent(q)}`
  const res = await fetch(url, { headers: { 'User-Agent': UA } })
  const json = res.ok ? await res.json() : []
  cache[q] = json.map((r) => ({ lat: +r.lat, lng: +r.lon, type: r.type, cls: r.category || r.class, rank: r.place_rank, name: r.display_name }))
  fs.writeFileSync('scratch/geo/cache.json', JSON.stringify(cache))
  return cache[q]
}
const km = (a, b) => {
  const R = 6371, dLat = (b.lat - a.lat) * Math.PI / 180, dLng = (b.lng - a.lng) * Math.PI / 180
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * Math.PI / 180) * Math.cos(b.lat * Math.PI / 180) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(s))
}
// first candidate near the destination wins; a hit that is only a town or region is marked "rough"
async function find(queries, near, maxKm) {
  for (const q of queries) {
    if (!q) continue
    for (const r of await search(q)) {
      if (near && km(near, r) > maxKm) continue
      const rough = r.rank <= 16 || ['city', 'town', 'administrative', 'county', 'state', 'village', 'island'].includes(r.type)
      return { lat: +r.lat.toFixed(6), lng: +r.lng.toFixed(6), q, rough, label: r.name.split(',').slice(0, 3).join(',') }
    }
  }
  return null
}

const out = { routes: [], places: [] }
const routes = await (await fetch(BASE + '/api/templates')).json()
for (const r of routes) {
  const dest = (r.place || '').split(',')[0].trim()
  const center = await find([r.place, dest], null, 0)
  const row = { id: r.id, name: r.name, center, stops: [] }
  for (const d of r.days) for (const a of d.acts) {
    const p = (a.place || '').trim()
    const generic = !p || p.toLowerCase() === dest.toLowerCase()
    const hit = generic
      ? (center && { ...center, rough: true, q: '(pusat ' + dest + ')' })
      : await find([`${p}, ${dest}`, `${p}, ${r.place}`, p, `${a.title}, ${dest}`], center, 160)
    row.stops.push({ id: a.id, title: a.title, place: a.place, ...(hit || { missing: true }) })
  }
  out.routes.push(row)
  console.log(r.name, row.stops.filter((s) => !s.missing && !s.rough).length + '/' + row.stops.length, 'precise')
}
const dests = await (await fetch(BASE + '/api/guides')).json()
for (const d of dests) {
  const g = await (await fetch(BASE + '/api/guides/' + d.slug)).json()
  const center = await find([d.name], null, 0)
  for (const p of g.places) {
    if (p.name.length < 4) continue
    const area = (p.area || '').trim()
    const hit = await find([`${p.name}, ${area}`, `${p.name}, ${d.name}`, p.name, area && `${area}, ${d.name}`], center, 250)
    out.places.push({ id: p.id, dest: d.slug, name: p.name, area: p.area, ...(hit || { missing: true }) })
  }
  console.log(d.name, out.places.filter((p) => p.dest === d.slug && !p.missing && !p.rough).length + '/' + g.places.length, 'precise')
}
fs.writeFileSync(OUT, JSON.stringify(out, null, 1))
console.log('written', OUT)
