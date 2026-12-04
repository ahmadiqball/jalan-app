<script setup lang="ts">
import { geoMercator, geoPath } from 'd3-geo'
import type { FeatureCollection } from 'geojson'
import { JOURNEY, JOURNEY_LEGS_KM } from '~/utils/journey'

/**
 * "Scroll, and the trip moves": the sample trip as day cards beside a map that
 * stays put. The route grows with the card you're reading, the view eases to
 * that stop, and at the last day it pulls back to show the whole route.
 */
const props = defineProps<{ night?: boolean }>()
const { locale } = useI18n()
// the same map in day or night colours
const C = computed(() => (props.night
  ? { sea: '#0b1426', land: '#1a2a47', indo: '#21385e', coast: '#2c4670', route: '#ff6a4d', label: '#eef2f8', halo: '#0b1426' }
  : { sea: '#cfe5e3', land: '#eef0e6', indo: '#fbfaf5', coast: '#b9d3cf', route: '#f0713a', label: '#10262b', halo: '#fbfaf5' }))
const lang = computed<'id' | 'en'>(() => (locale.value === 'en' ? 'en' : 'id'))
const W = 800, H = 640
const proj = geoMercator().fitExtent([[40, 60], [W - 40, H - 60]], {
  type: 'MultiPoint', coordinates: [...JOURNEY.map((s) => s.at), [104.5, -4.2], [123.4, -11]],
})
const toXY = (c: [number, number]) => proj(c) as [number, number]
const pts = JOURNEY.map((s) => toXY(s.at))

const land = ref<{ d: string; indo: boolean }[]>([])
onMounted(async () => {
  try {
    const fc = await $fetch<FeatureCollection>('/geo/nusantara.json')
    const path = geoPath(proj)
    land.value = fc.features.map((f) => ({ d: path(f) || '', indo: f.properties?.name === 'Indonesia' }))
  } catch { /* the cards still tell the story */ }
})

// smooth route through the stops (Catmull-Rom as cubic Béziers)
function smooth(p: [number, number][]) {
  let d = `M${p[0]![0]},${p[0]![1]}`
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[i - 1] || p[i]!, b = p[i]!, c = p[i + 1]!, e = p[i + 2] || c
    d += ` C${b[0] + (c[0] - a[0]) / 6},${b[1] + (c[1] - a[1]) / 6} ${c[0] - (e[0] - b[0]) / 6},${c[1] - (e[1] - b[1]) / 6} ${c[0]},${c[1]}`
  }
  return d
}
const routeD = smooth(pts)
const routeEl = ref<SVGPathElement>()
const routeLen = ref(1)
// where along the path each stop sits (approximated by straight segments, good enough for a dash)
const along = pts.reduce<number[]>((acc, p, i) => (i ? [...acc, acc[i - 1]! + Math.hypot(p[0] - pts[i - 1]![0], p[1] - pts[i - 1]![1])] : [0]), [])
const straight = along[along.length - 1]!

const active = ref(0)
const drawn = ref(0)
const wide = ref(false)
const cards = ref<HTMLElement[]>([])

function onScroll() {
  const mid = window.innerHeight * 0.55
  let best = 0
  cards.value.forEach((c, i) => { if (c.getBoundingClientRect().top < mid) best = i })
  // the route reaches the active stop, then creeps toward the next as its card comes up
  const next = cards.value[best + 1]
  let frac = 0
  if (next) { const r = next.getBoundingClientRect(); frac = Math.max(0, Math.min(1, (mid + 280 - r.top) / 280)) }
  const to = along[best]! + (best < along.length - 1 ? (along[best + 1]! - along[best]!) * frac : 0)
  drawn.value = to / straight
  active.value = best
  const last = cards.value[cards.value.length - 1]?.getBoundingClientRect()
  wide.value = best === JOURNEY.length - 1 && !!last && last.bottom < window.innerHeight * 0.95
}
onMounted(() => {
  routeLen.value = routeEl.value?.getTotalLength() || 1
  window.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('resize', onScroll)
  onScroll()
})
onBeforeUnmount(() => { window.removeEventListener('scroll', onScroll); window.removeEventListener('resize', onScroll) })

// the camera: zoomed on the active stop, or the whole route at the end
const K = 1.9
const cam = computed(() => {
  if (wide.value) return { k: 1, x: 0, y: 0 }
  const p = pts[active.value]!
  return { k: K, x: W / 2 - p[0] * K, y: H / 2 - p[1] * K }
})
const s = (n: number) => n / cam.value.k // keep marks the same size while zoomed
</script>

<template>
  <div class="grid gap-6 md:gap-10 md:grid-cols-[minmax(0,1.1fr)_minmax(0,.9fr)] items-start">
    <div class="journey-map sticky top-[calc(var(--topbar-h,64px)+12px)] md:top-6 z-[2] h-[44vh] md:h-[min(78vh,640px)] rounded-hero overflow-hidden border" :class="night ? 'is-night border-white/10' : 'border-sand-line'">
      <svg :viewBox="`0 0 ${W} ${H}`" preserveAspectRatio="xMidYMid slice" class="w-full h-full block" role="img" :aria-label="$t('landing.journey.mapAria')">
        <rect :width="W" :height="H" :fill="C.sea" />
        <g class="cam" :style="{ transform: `translate(${cam.x}px, ${cam.y}px) scale(${cam.k})` }">
          <path v-for="(l, i) in land" :key="i" :d="l.d" :fill="l.indo ? C.indo : C.land" :stroke="C.coast" :stroke-width="s(0.8)" />
          <path :d="routeD" fill="none" :stroke="C.route" stroke-opacity=".35" :stroke-width="s(2)" :stroke-dasharray="`${s(2)} ${s(7)}`" stroke-linecap="round" />
          <path
            ref="routeEl" :d="routeD" fill="none" :stroke="C.route" :stroke-width="s(3.4)" stroke-linecap="round"
            :stroke-dasharray="routeLen" :stroke-dashoffset="routeLen * (1 - drawn)" class="route"
          />
          <g v-for="(p, i) in pts" :key="i" :transform="`translate(${p[0]},${p[1]})`" :opacity="i <= active ? 1 : .4" class="pin">
            <circle :r="s(i === active ? 11 : 8)" fill="#fff" :stroke="C.route" :stroke-width="s(2.6)" />
            <circle :r="s(3.4)" :fill="C.route" />
            <text :x="s(14)" :y="s(5)" :font-size="s(15)" font-weight="700" :fill="C.label" paint-order="stroke" :stroke="C.halo" :stroke-width="s(4)" class="font-display">{{ JOURNEY[i]!.name }}</text>
          </g>
        </g>
      </svg>
      <div class="journey-badge absolute left-4 top-4">
        <div class="text-[12px] text-ink-2 tabular-nums">{{ JOURNEY[active]!.day[lang] }}<template v-if="active"> · +{{ JOURNEY_LEGS_KM[active]!.toLocaleString('id-ID') }} km</template></div>
        <div class="font-display text-[20px] font-600 leading-tight">{{ JOURNEY[active]!.name }}</div>
      </div>
    </div>

    <ol class="flex flex-col gap-4 list-none p-0 m-0">
      <li
        v-for="(stop, i) in JOURNEY"
        :key="stop.key"
        :ref="(el) => { if (el) cards[i] = el as HTMLElement }"
        class="journey-card border rounded-hero overflow-hidden transition-[border-color,box-shadow,transform] duration-300"
        :class="[night ? 'is-night' : 'bg-white', i === active ? 'is-on' : night ? 'border-white/10' : 'border-sand-line']"
      >
        <img v-if="stop.photo" :src="stop.photo" alt="" loading="lazy" class="w-full h-[180px] md:h-[200px] object-cover">
        <div v-else class="journey-noimg h-[120px] flex items-end p-4 text-[14px] font-600" :class="night ? 'is-night' : 'bg-teal-700 text-teal-soft'">
          <span><i class="i-lucide-map-pin text-[15px] align-[-2px]" aria-hidden="true" /> {{ i ? stop.name : $t('landing.journey.start') }}</span>
        </div>
        <div class="p-[16px_18px_18px]">
          <div class="flex justify-between text-[12px] text-muted tabular-nums">
            <span>{{ stop.day[lang] }}</span>
            <span>{{ i ? '+' + JOURNEY_LEGS_KM[i]!.toLocaleString('id-ID') + ' km' : $t('landing.journey.startShort') }}</span>
          </div>
          <h3 class="font-display text-[24px] font-600 mt-1">{{ stop.name }}</h3>
          <ul class="list-none p-0 m-0 mt-2 grid gap-[6px] text-[14px] tabular-nums">
            <li v-for="a in stop.acts" :key="a.time" class="grid grid-cols-[48px_minmax(0,1fr)_auto] gap-2">
              <span class="text-muted">{{ a.time }}</span><span>{{ a[lang] }}</span><span class="text-ink-2">{{ a.cost === 'gratis' ? $t('landing.journey.free') : a.cost }}</span>
            </li>
          </ul>
        </div>
      </li>
    </ol>
  </div>
</template>

<style scoped>
.cam { transform-origin: 0 0; transition: transform .9s cubic-bezier(.22, .9, .3, 1); }
.route { transition: stroke-dashoffset .25s linear; }
.pin { transition: opacity .3s; }
.journey-badge {
  background: rgba(251, 250, 245, .78); backdrop-filter: blur(14px) saturate(1.4); -webkit-backdrop-filter: blur(14px) saturate(1.4);
  border: 1px solid rgba(255, 255, 255, .9); border-radius: 14px; padding: 10px 14px;
  box-shadow: 0 12px 30px -22px rgba(16, 38, 43, .6);
}
.journey-card { min-height: 0; }
.journey-noimg.is-night { color: #ffe3d6; background: radial-gradient(120% 140% at 0% 100%, rgba(255, 154, 61, .45), transparent 60%), radial-gradient(120% 140% at 100% 0%, rgba(255, 61, 122, .35), transparent 60%), #141b2e; }
.journey-card.is-night { background: rgba(255, 255, 255, .04); color: #eef2f8; }
.journey-card.is-night :deep(.text-muted), .journey-card.is-night .text-muted { color: #8d9bb3; }
.journey-card.is-night .text-ink-2 { color: #b9c4d6; }
.is-night .journey-badge, .journey-map.is-night .journey-badge { background: rgba(14, 20, 36, .62); border-color: rgba(255, 255, 255, .14); color: #eef2f8; }
.journey-map.is-night .journey-badge .text-ink-2 { color: #9fb0c8; }
.journey-card.is-on { border-color: rgba(255, 106, 77, .6); box-shadow: 0 24px 50px -34px rgba(240, 113, 58, .7); transform: translateY(-2px); }
@media (min-width: 768px) { .journey-card { min-height: 46vh; } }
@media (prefers-reduced-motion: reduce) { .cam, .route { transition: none; } }
</style>
