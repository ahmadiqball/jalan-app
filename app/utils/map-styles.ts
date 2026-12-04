/**
 * Kelana's own map styles over OpenFreeMap's free vector tiles (OpenStreetMap
 * data in the OpenMapTiles layout; no key, no billing).
 *
 *   teal   the landing / shelf look: teal land, deep teal sea, no clutter;
 *          a few main roads and town names only once you zoom in
 *   paper  the guidebook look: cream paper with the faint 56px grid, light
 *          sea, peach main roads, buildings and street names at street level
 *
 * Both are plain MapLibre style objects; route strings, pins and photos are
 * added on top by MapsCanvas.
 */
import type { StyleSpecification } from 'maplibre-gl'

export type MapVariant = 'teal' | 'paper'

const TILES = 'https://tiles.openfreemap.org/planet'
const GLYPHS = 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf'
const ATTR = '<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>'

type Layer = StyleSpecification['layers'][number]
const src = { omt: { type: 'vector' as const, url: TILES, attribution: ATTR } }

function road(id: string, classes: string[], w: number, color: string, minzoom = 0): Layer {
  return {
    id, type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom,
    filter: ['in', ['get', 'class'], ['literal', classes]],
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': color, 'line-width': ['interpolate', ['exponential', 1.6], ['zoom'], 8, w * 0.3, 13, w, 17, w * 5] },
  }
}
const placeLabel = (color: string, halo: string, minzoom = 7): Layer => ({
  id: 'place', type: 'symbol', source: 'omt', 'source-layer': 'place', minzoom,
  filter: ['in', ['get', 'class'], ['literal', ['city', 'town', 'village', 'suburb']]],
  layout: {
    'text-field': ['coalesce', ['get', 'name:id'], ['get', 'name']], 'text-font': ['Noto Sans Bold'],
    'text-size': ['match', ['get', 'class'], 'city', 14, 'town', 12, 11], 'text-transform': 'uppercase', 'text-letter-spacing': 0.08,
  },
  paint: { 'text-color': color, 'text-halo-color': halo, 'text-halo-width': 2 },
})

export function tealStyle(): StyleSpecification {
  return {
    version: 8, glyphs: GLYPHS, sources: src,
    layers: [
      { id: 'bg', type: 'background', paint: { 'background-color': '#1C7A7C' } },
      { id: 'cover', type: 'fill', source: 'omt', 'source-layer': 'landcover', paint: { 'fill-color': '#1A7476', 'fill-opacity': 0.5 } },
      { id: 'water', type: 'fill', source: 'omt', 'source-layer': 'water', paint: { 'fill-color': '#0A4F55' } },
      { id: 'coast', type: 'line', source: 'omt', 'source-layer': 'water', paint: { 'line-color': 'rgba(255,255,255,.22)', 'line-width': 0.8 } },
      { id: 'border', type: 'line', source: 'omt', 'source-layer': 'boundary', filter: ['==', ['get', 'admin_level'], 2], paint: { 'line-color': 'rgba(255,255,255,.18)', 'line-dasharray': [2, 2] } },
      road('roads', ['motorway', 'trunk', 'primary'], 2, 'rgba(255,255,255,.22)', 8),
      placeLabel('rgba(255,255,255,.8)', 'rgba(10,79,85,.8)', 8),
    ],
  }
}

export function paperStyle(): StyleSpecification {
  return {
    version: 8, glyphs: GLYPHS, sources: src,
    layers: [
      { id: 'bg', type: 'background', paint: { 'background-pattern': 'kelana-paper' } },
      { id: 'park', type: 'fill', source: 'omt', 'source-layer': 'park', paint: { 'fill-color': '#E2EEDD' } },
      { id: 'wood', type: 'fill', source: 'omt', 'source-layer': 'landcover', filter: ['in', ['get', 'class'], ['literal', ['wood', 'forest', 'grass']]], paint: { 'fill-color': '#E8F0DF', 'fill-opacity': 0.8 } },
      { id: 'farm', type: 'fill', source: 'omt', 'source-layer': 'landcover', filter: ['==', ['get', 'class'], 'farmland'], paint: { 'fill-color': '#F3EEDC', 'fill-opacity': 0.7 } },
      { id: 'sand', type: 'fill', source: 'omt', 'source-layer': 'landcover', filter: ['==', ['get', 'class'], 'sand'], paint: { 'fill-color': '#FBEFD2' } },
      { id: 'water', type: 'fill', source: 'omt', 'source-layer': 'water', paint: { 'fill-color': '#BFE0E6' } },
      { id: 'water-edge', type: 'line', source: 'omt', 'source-layer': 'water', paint: { 'line-color': '#9ED3E6', 'line-width': 1 } },
      { id: 'building', type: 'fill', source: 'omt', 'source-layer': 'building', minzoom: 14, paint: { 'fill-color': '#EFE6D6', 'fill-outline-color': '#E2D5BE' } },
      road('minor', ['minor', 'service', 'track'], 2.2, '#FFFFFF', 11),
      road('mid-case', ['secondary', 'tertiary'], 4, '#E8DCC6', 8),
      road('mid', ['secondary', 'tertiary'], 3, '#FFFFFF', 8),
      road('main-case', ['motorway', 'trunk', 'primary'], 5, '#E6C9A3'),
      road('main', ['motorway', 'trunk', 'primary'], 3.8, '#F6E2CE'),
      { id: 'ferry', type: 'line', source: 'omt', 'source-layer': 'transportation', filter: ['==', ['get', 'class'], 'ferry'], paint: { 'line-color': '#7DB9C9', 'line-width': 1.2, 'line-dasharray': [2, 2] } },
      { id: 'street-name', type: 'symbol', source: 'omt', 'source-layer': 'transportation_name', minzoom: 14, layout: { 'symbol-placement': 'line', 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Regular'], 'text-size': 11 }, paint: { 'text-color': '#6C7C7D', 'text-halo-color': '#FBFAF5', 'text-halo-width': 1.5 } },
      placeLabel('#33474C', '#FBFAF5', 6),
    ],
  }
}

/** the 56px grid of `.paper-map`, as the map's background pattern */
export function paperPattern(): { width: number, height: number, data: Uint8Array } {
  const n = 56
  const data = new Uint8Array(n * n * 4)
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = (y * n + x) * 4
    const line = x === 0 || y === 0
    // #FBFAF5 with a 7% teal line
    data[i] = line ? 234 : 251; data[i + 1] = line ? 240 : 250; data[i + 2] = line ? 236 : 245; data[i + 3] = 255
  }
  return { width: n, height: n, data }
}

/** Indonesian help text for the "two fingers / ctrl + scroll" hint */
export const MAP_LOCALE_ID = {
  'CooperativeGesturesHandler.WindowsHelpText': 'Tekan Ctrl sambil scroll untuk zoom peta',
  'CooperativeGesturesHandler.MacHelpText': 'Tekan ⌘ sambil scroll untuk zoom peta',
  'CooperativeGesturesHandler.MobileHelpText': 'Pakai dua jari untuk menggeser peta',
  'NavigationControl.ZoomIn': 'Perbesar',
  'NavigationControl.ZoomOut': 'Perkecil',
  'NavigationControl.ResetBearing': 'Arah utara',
}
export const MAP_LOCALE_EN = {
  'CooperativeGesturesHandler.WindowsHelpText': 'Hold Ctrl and scroll to zoom the map',
  'CooperativeGesturesHandler.MacHelpText': 'Hold ⌘ and scroll to zoom the map',
  'CooperativeGesturesHandler.MobileHelpText': 'Use two fingers to move the map',
}
