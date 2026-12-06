<script setup lang="ts">
import 'maplibre-gl/dist/maplibre-gl.css'
import type { Map as MlMap, Marker, LngLatLike } from 'maplibre-gl'
import { MAP_LOCALE_EN, MAP_LOCALE_ID, paperPattern, paperStyle, tealStyle, type MapVariant } from '~/utils/map-styles'

/**
 * A real map in Kelana's own style (MapLibre + OpenFreeMap tiles), shared by
 * the Rute shelf, the guidebook's day maps and Kurasi.
 *
 *   lines  strings between stops (dashed by default), one colour each
 *   pins   anything at a spot; the `#pin` slot draws it, so pins are plain
 *          HTML with our own CSS (polaroids, numbered dots, tags)
 *   fit    the points to frame; when it changes the map flies there
 *
 * The map loads on the client only; until then the box shows the style's
 * paper or teal colour. Scrolling the page never zooms the map (ctrl/⌘ +
 * scroll, or two fingers on a phone, do).
 */
export interface MapLine { id: string, coords: [number, number][], color: string, width?: number, dashed?: boolean, dim?: boolean }
export interface MapPin { id: string, at: [number, number], anchor?: 'center' | 'bottom', offset?: [number, number], z?: number, [k: string]: unknown }

const props = withDefaults(defineProps<{
  variant?: MapVariant
  lines?: MapLine[]
  pins?: MapPin[]
  fit?: [number, number][]
  /** padding around `fit`, px */
  pad?: number | { top: number, bottom: number, left: number, right: number }
  maxZoom?: number
  center?: [number, number]
  zoom?: number
  interactive?: boolean
  label?: string
}>(), { variant: 'paper', lines: () => [], pins: () => [], fit: () => [], pad: 48, maxZoom: 15, center: () => [117, -2.5], zoom: 3.6, interactive: true, label: '' })
const emit = defineEmits<{ ready: [map: MlMap] }>()
defineSlots<{ pin(p: { pin: MapPin }): unknown }>()
const { locale } = useI18n()

const box = ref<HTMLElement>()
const ready = ref(false)
let map: MlMap | null = null
let ml: typeof import('maplibre-gl') | null = null
const markers = new Map<string, Marker>()
const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

function lineData() {
  return {
    type: 'FeatureCollection' as const,
    features: props.lines.filter((l) => l.coords.length > 1).map((l) => ({
      type: 'Feature' as const,
      properties: { color: l.color, width: l.width ?? 3, dashed: l.dashed !== false, opacity: l.dim ? 0.28 : 1 },
      geometry: { type: 'LineString' as const, coordinates: l.coords },
    })),
  }
}

function addLineLayers(m: MlMap) {
  m.addSource('k-lines', { type: 'geojson', data: lineData() })
  const base = { type: 'line' as const, source: 'k-lines', layout: { 'line-cap': 'round' as const, 'line-join': 'round' as const } }
  m.addLayer({ ...base, id: 'k-edge', paint: { 'line-color': '#fff', 'line-width': ['+', ['get', 'width'], 3], 'line-opacity': ['*', ['get', 'opacity'], 0.85] } })
  m.addLayer({ ...base, id: 'k-solid', filter: ['!', ['get', 'dashed']], paint: { 'line-color': ['get', 'color'], 'line-width': ['get', 'width'], 'line-opacity': ['get', 'opacity'] } })
  m.addLayer({ ...base, id: 'k-dash', filter: ['get', 'dashed'], paint: { 'line-color': ['get', 'color'], 'line-width': ['get', 'width'], 'line-opacity': ['get', 'opacity'], 'line-dasharray': [1.6, 1.4] } })
}

// pins: each marker gets its own box, made here and owned by MapLibre; the slot is
// teleported into it. (Handing MapLibre the elements Vue rendered broke when a pin
// came back: Vue placed the new element beside its old neighbour, inside the map,
// where it never became a marker, so a destination went missing after a search.)
const hosts = shallowRef<Record<string, HTMLElement>>({})
function syncPins() {
  if (!map || !ml) return
  const want = new Set(props.pins.map((p) => p.id))
  for (const [id, mk] of markers) if (!want.has(id)) { mk.remove(); markers.delete(id) }
  for (const p of props.pins) {
    let mk = markers.get(p.id)
    if (mk) { mk.setLngLat(p.at as LngLatLike); if (p.offset) mk.setOffset(p.offset) } else {
      const el = document.createElement('div')
      el.style.lineHeight = 'normal'
      mk = new ml.Marker({ element: el, anchor: p.anchor || 'center', offset: p.offset }).setLngLat(p.at as LngLatLike).addTo(map)
      markers.set(p.id, mk)
    }
    mk.getElement().style.zIndex = String(p.z ?? 1)
  }
  hosts.value = Object.fromEntries([...markers].map(([id, mk]) => [id, mk.getElement()]))
}

function frame(animate: boolean) {
  if (!map || !ml || !props.fit.length) return
  const b = props.fit.reduce((bb, c) => bb.extend(c), new ml.LngLatBounds(props.fit[0], props.fit[0]))
  // a small box (a phone, a page) gets proportionally less padding, so the stops never squeeze off the edge
  const { clientWidth: w, clientHeight: h } = map.getContainer()
  if (w < 40 || h < 40) return
  const p = typeof props.pad === 'number' ? { top: props.pad, bottom: props.pad, left: props.pad, right: props.pad } : props.pad
  const fx = Math.min(1, (w * 0.5) / (p.left + p.right)), fy = Math.min(1, (h * 0.55) / (p.top + p.bottom))
  const padding = { top: p.top * fy, bottom: p.bottom * fy, left: p.left * fx, right: p.right * fx }
  const opts = { padding, maxZoom: props.maxZoom, duration: animate && !still() ? 1400 : 0, essential: true }
  try { map.fitBounds(b, opts) } catch { /* box too small to pad; try again on resize */ }
}

let ro: ResizeObserver | undefined
let touched = false
onMounted(async () => {
  ml = await import('maplibre-gl')
  if (!box.value) return
  map = new ml.Map({
    container: box.value,
    style: props.variant === 'teal' ? tealStyle() : paperStyle(),
    center: props.center,
    zoom: props.zoom,
    attributionControl: { compact: true },
    cooperativeGestures: true,
    interactive: props.interactive,
    dragRotate: false,
    pitchWithRotate: false,
    locale: locale.value === 'en' ? MAP_LOCALE_EN : MAP_LOCALE_ID,
    fadeDuration: 150,
  })
  map.touchZoomRotate.disableRotation()
  if (props.interactive) map.addControl(new ml.NavigationControl({ showCompass: false }), 'top-right')
  map.on('styleimagemissing', (e) => { if (e.id === 'kelana-paper' && !map!.hasImage('kelana-paper')) map!.addImage('kelana-paper', paperPattern()) })
  map.on('load', () => {
    addLineLayers(map!)
    frame(false)
    syncPins()
    ready.value = true
    emit('ready', map!)
  })
  // the reader moving the map stops the automatic reframing
  map.on('movestart', (e) => { if ((e as { originalEvent?: unknown }).originalEvent) touched = true })
  // boxes that start hidden (a closed book page) or change size reframe until the reader takes over
  ro = new ResizeObserver(() => { if (!map) return; map.resize(); if (!touched && ready.value) frame(false) })
  ro.observe(box.value)
})
onBeforeUnmount(() => { ro?.disconnect(); hosts.value = {}; for (const mk of markers.values()) mk.remove(); markers.clear(); map?.remove(); map = null })

watch(() => props.lines, () => { (map?.getSource('k-lines') as { setData?: (d: unknown) => void } | undefined)?.setData?.(lineData()) }, { deep: true })
watch(() => props.pins, syncPins, { deep: true })
watch(() => props.fit, (a, b) => { if (JSON.stringify(a) !== JSON.stringify(b)) frame(true) }, { deep: true })

defineExpose({ map: () => map, flyTo: (at: [number, number], zoom: number) => map?.flyTo({ center: at, zoom, duration: still() ? 0 : 1400, essential: true }) })
</script>

<template>
  <div class="k-map" :class="['k-map-' + variant, { 'is-ready': ready }]" role="region" :aria-label="label || undefined">
    <div ref="box" style="position: absolute; inset: 0" />
    <!-- each pin is drawn into its marker's box -->
    <template v-for="p in pins" :key="p.id">
      <Teleport v-if="hosts[p.id]" :to="hosts[p.id]"><slot name="pin" :pin="p" /></Teleport>
    </template>
  </div>
</template>

<style scoped>
:where(.k-map) { position: relative; }
.k-map { overflow: hidden; isolation: isolate; }
.k-map-paper { background: #FBFAF5; }
.k-map-teal { background: #1C7A7C; }
.k-map :deep(.maplibregl-canvas) { outline: none; }
.k-map :deep(.maplibregl-ctrl-attrib) { font-size: 10px; background: rgba(255, 253, 247, .8); }
.k-map :deep(.maplibregl-ctrl-group) { border-radius: 12px; box-shadow: 0 8px 18px -10px rgba(16, 38, 43, .5); overflow: hidden; }
.k-map :deep(.maplibregl-ctrl-group button) { width: 34px; height: 34px; }
.k-map :deep(.maplibregl-cooperative-gesture-screen) { font-family: 'Plus Jakarta Sans', system-ui, sans-serif; font-size: 15px; font-weight: 700; background: rgba(16, 38, 43, .55); }
/* tiles fade in instead of popping */
.k-map :deep(canvas) { opacity: 0; transition: opacity .5s ease; }
.k-map.is-ready :deep(canvas) { opacity: 1; }
</style>
