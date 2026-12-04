// Turns the geocoder's findings (scratch/geo/found.json) plus hand-placed
// spots (scratch/geo/manual.json) into server/data/geo-overlay.json, the
// coordinates the public API adds until they're saved in the database.
import fs from 'fs'
const found = JSON.parse(fs.readFileSync('scratch/geo/found.json', 'utf8'))
const manual = JSON.parse(fs.readFileSync('scratch/geo/manual.json', 'utf8'))
const out = { stops: {}, places: {} }
const review = { stops: [], places: [] }
for (const r of found.routes) for (const s of r.stops) {
  const hand = manual.byTitle[s.title] || manual.byPlace[s.place]
  const at = hand || (!s.missing ? [s.lng, s.lat] : null)
  if (at) out.stops[s.id] = at
  review.stops.push({ route: r.name, id: s.id, title: s.title, place: s.place, at, how: hand ? 'manual' : s.missing ? 'missing' : s.rough ? 'rough' : 'found', label: s.label })
}
for (const p of found.places) {
  const hand = p.name in manual.places ? manual.places[p.name] : undefined
  // a place matched only to its town or island would pile up on the town's centre: leave it off the map
  const at = hand === null ? null : hand || (!p.missing && !p.rough ? [p.lng, p.lat] : null)
  if (at) out.places[p.id] = at
  review.places.push({ dest: p.dest, id: p.id, name: p.name, area: p.area, at, how: hand === null ? 'dropped' : hand ? 'manual' : p.missing ? 'missing' : p.rough ? 'rough' : 'found', label: p.label })
}
fs.writeFileSync('server/data/geo-overlay.json', JSON.stringify(out) + '\n')
fs.writeFileSync('scratch/geo/review.json', JSON.stringify(review, null, 1))
const n = (xs, h) => xs.filter((x) => x.how === h).length
console.log('stops', Object.keys(out.stops).length, '/', review.stops.length, { found: n(review.stops, 'found'), rough: n(review.stops, 'rough'), manual: n(review.stops, 'manual'), missing: n(review.stops, 'missing') })
console.log('places', Object.keys(out.places).length, '/', review.places.length, { found: n(review.places, 'found'), rough: n(review.places, 'rough'), manual: n(review.places, 'manual'), missing: n(review.places, 'missing') })
