// Builds the small map files the landing globe and journey map use, from
// world-atlas (Natural Earth). Run: node scripts/build-geo.mjs
//  - public/geo/world.json      low-detail land for the spinning globe
//  - public/geo/nusantara.json  detailed coastlines around Indonesia
import fs from 'node:fs'
import { createRequire } from 'node:module'
import { feature, merge } from 'topojson-client'
const require = createRequire(import.meta.url)
const w110 = require('world-atlas/countries-110m.json')
const w50 = require('world-atlas/countries-50m.json')

const round = (c) => (typeof c[0] === 'number' ? [Math.round(c[0] * 100) / 100, Math.round(c[1] * 100) / 100] : c.map(round))
const slim = (geom) => ({ type: geom.type, coordinates: round(geom.coordinates) })
const bounds = (coords, b = [180, 90, -180, -90]) => {
  if (typeof coords[0] === 'number') { b[0] = Math.min(b[0], coords[0]); b[1] = Math.min(b[1], coords[1]); b[2] = Math.max(b[2], coords[0]); b[3] = Math.max(b[3], coords[1]); return b }
  coords.forEach((c) => bounds(c, b)); return b
}

// world: one land shape, Indonesia separately so it can be highlighted
const land = slim(merge(w110, w110.objects.countries.geometries))
const indo110 = feature(w110, w110.objects.countries).features.find((f) => f.properties.name === 'Indonesia')
fs.writeFileSync('public/geo/world.json', JSON.stringify({ land, indonesia: slim(indo110.geometry) }))

// nusantara: every country touching the region, at 50m detail
const BOX = [92, -14, 144, 10]
const region = feature(w50, w50.objects.countries).features
  .filter((f) => { const b = bounds(f.geometry.coordinates); return b[2] > BOX[0] && b[0] < BOX[2] && b[3] > BOX[1] && b[1] < BOX[3] })
  .map((f) => ({ type: 'Feature', properties: { name: f.properties.name }, geometry: slim(f.geometry) }))
fs.writeFileSync('public/geo/nusantara.json', JSON.stringify({ type: 'FeatureCollection', features: region }))
for (const f of ['world', 'nusantara']) console.log(f, Math.round(fs.statSync(`public/geo/${f}.json`).size / 1024) + ' KB')
console.log('region:', region.map((f) => f.properties.name).join(', '))
