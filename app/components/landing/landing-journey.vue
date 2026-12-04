<script setup lang="ts">
import { geoMercator, geoPath } from 'd3-geo'
import type { FeatureCollection } from 'geojson'
import { JOURNEY, JOURNEY_DAYS, JOURNEY_LEGS_KM } from '~/utils/journey'

/**
 * "Scroll, and the trip moves": the sample trip as day cards beside a map that
 * stays put. The route grows with the card you're reading, the view eases to
 * that stop, and at the last day it pulls back to show the whole route.
 */
const { locale } = useI18n()
const C = { sea: '#BFE0E6', land: '#E9EEE3', indo: '#FFFDF7', coast: '#9CC9CB', route: '#E0662E', label: '#10262b', halo: '#FFFDF7' }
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
// the map pin that travels the route
const head = ref<[number, number]>(pts[0]!)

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
  const pt = routeEl.value?.getPointAtLength(routeLen.value * drawn.value)
  if (pt) head.value = [pt.x, pt.y]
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
  return { k: K, x: W / 2 - p[0] * K, y: H / 2 - p[1] * K + 40 }
})
const s = (n: number) => n / cam.value.k // keep marks the same size while zoomed
const leg = (i: number) => (i ? '+' + JOURNEY_LEGS_KM[i]!.toLocaleString('id-ID') + ' km' : '')
const dayNo = (i: number) => JOURNEY_DAYS[i]!
</script>

<template>
  <div class="grid gap-6 md:gap-12 md:grid-cols-[minmax(0,1.1fr)_minmax(0,.9fr)] items-start">
    <div class="journey-map sticky top-[calc(var(--topbar-h,64px)+12px)] md:top-24 z-[2] h-[clamp(190px,30vh,260px)] md:h-[min(74vh,620px)] rounded-[28px] overflow-hidden">
      <svg :viewBox="`0 0 ${W} ${H}`" preserveAspectRatio="xMidYMid slice" class="w-full h-full block" role="img" :aria-label="$t('landing.journey.mapAria')">
        <defs>
          <clipPath id="jr-photo"><rect x="-25" y="-66" width="50" height="50" rx="9" /></clipPath>
        </defs>
        <rect :width="W" :height="H" :fill="C.sea" />
        <g class="cam" :style="{ transform: `translate(${cam.x}px, ${cam.y}px) scale(${cam.k})` }">
          <path v-for="(l, i) in land" :key="i" :d="l.d" :fill="l.indo ? C.indo : C.land" :stroke="C.coast" :stroke-width="s(0.8)" />
          <path :d="routeD" fill="none" :stroke="C.route" stroke-opacity=".35" :stroke-width="s(2)" :stroke-dasharray="`${s(2)} ${s(7)}`" stroke-linecap="round" />
          <path
            ref="routeEl" :d="routeD" fill="none" :stroke="C.route" :stroke-width="s(3.4)" stroke-linecap="round"
            :stroke-dasharray="routeLen" :stroke-dashoffset="routeLen * (1 - drawn)" class="route"
          />
          <!-- each stop: its photo pinned above the spot, with the day on a badge -->
          <g v-for="(p, i) in pts" :key="i" :transform="`translate(${p[0]},${p[1]}) scale(${s(1)})`">
            <g class="jpin" :class="{ on: i === active, later: i > active }">
              <circle r="4.5" :fill="JOURNEY[i]!.tint" stroke="#fff" stroke-width="2" />
              <path d="M-7,-17 L0,-8 L7,-17 Z" fill="#fff" />
              <rect x="-29" y="-70" width="58" height="58" rx="12" fill="#fff" class="jpin-card" />
              <image v-if="JOURNEY[i]!.photo" :href="JOURNEY[i]!.photo" x="-25" y="-66" width="50" height="50" preserveAspectRatio="xMidYMid slice" clip-path="url(#jr-photo)" />
              <g transform="translate(27,-70)">
                <circle r="12" :fill="JOURNEY[i]!.tint" stroke="#fff" stroke-width="2" />
                <text y="4.5" text-anchor="middle" font-size="12" font-weight="800" fill="#10262B">{{ dayNo(i) }}</text>
              </g>
              <text y="22" text-anchor="middle" font-size="14" font-weight="700" :fill="C.label" paint-order="stroke" :stroke="C.halo" stroke-width="4" class="font-display">{{ JOURNEY[i]!.name }}</text>
            </g>
          </g>
          <!-- the traveller -->
          <g :transform="`translate(${head[0]},${head[1]}) scale(${s(1)})`" class="traveller">
            <g class="traveller-bob">
              <ellipse cx="0" cy="1" rx="7" ry="2.5" fill="rgba(16,38,43,.25)" />
              <path d="M0,0 C-4,-7 -11,-12 -11,-20 A11,11 0 1 1 11,-20 C11,-12 4,-7 0,0 Z" fill="#B8521F" stroke="#fff" stroke-width="2" />
              <circle cy="-20" r="4.2" fill="#fff" />
            </g>
          </g>
        </g>
      </svg>
      <div class="journey-badge absolute left-4 top-4">
        <div class="text-[12px] text-ink-2 tabular-nums">{{ JOURNEY[active]!.day[lang] }}<template v-if="active"> · {{ leg(active) }}</template></div>
        <div class="font-display text-[20px] font-600 leading-tight">{{ JOURNEY[active]!.name }}</div>
      </div>
    </div>

    <ol class="flex flex-col gap-[68px] md:gap-[84px] list-none p-0 m-0 pt-2 pb-4">
      <li
        v-for="(stop, i) in JOURNEY"
        :key="stop.key"
        :ref="(el) => { if (el) cards[i] = el as HTMLElement }"
        class="pc"
        :class="{ on: i === active }"
        :style="{ '--tint': stop.tint, '--r': (i % 2 ? 1.6 : -1.4) + 'deg' }"
      >
        <div class="pc-photo lx-tape">
          <img v-if="stop.photo" :src="stop.photo" alt="" loading="lazy">
          <span class="pc-stamp" aria-hidden="true"><small>{{ stop.day[lang] }}</small><b>{{ stop.name }}</b></span>
        </div>
        <div class="px-2 pt-4 pb-1">
          <div class="flex gap-2 items-center flex-wrap">
            <span class="pc-chip"><i class="i-lucide-map-pin text-[13px]" aria-hidden="true" />{{ stop.island }}</span>
            <span class="pc-chip is-soft tabular-nums">{{ i ? leg(i) : $t('landing.journey.start') }}</span>
          </div>
          <h3 class="font-display text-[26px] font-600 tracking-[-.02em] mt-2">{{ stop.name }}</h3>
          <ul class="list-none p-0 m-0 mt-3 grid gap-2 text-[14px] tabular-nums">
            <li v-for="a in stop.acts" :key="a.time" class="pc-act">
              <span class="pc-time">{{ a.time }}</span><span class="min-w-0">{{ a[lang] }}</span><span v-if="a.cost" class="pc-cost">{{ a.cost === 'gratis' ? $t('landing.journey.free') : a.cost }}</span>
            </li>
          </ul>
          <div class="pc-foot">
            <div class="min-w-0">
              <div class="pc-label"><i class="i-lucide-bed-double" aria-hidden="true" />{{ $t('landing.journey.stay') }}</div>
              <div class="text-[14px] font-600 mt-1">{{ stop.stay[lang] }}</div>
              <div v-if="stop.stay.cost !== '—'" class="text-[12px] text-ink-2 tabular-nums">{{ $t('landing.journey.perRoom', { cost: stop.stay.cost }) }}</div>
            </div>
            <div class="pc-total">
              <div class="pc-label justify-end">{{ $t('landing.journey.perPerson') }}</div>
              <div class="font-display text-[26px] font-600 leading-none mt-1 tabular-nums">{{ stop.total }}</div>
            </div>
          </div>
          <div class="pc-tip lx-pin" :style="{ '--pin': stop.tint }">
            <span>{{ stop.tip[lang] }}</span>
            <em>— {{ stop.tip.who }}</em>
          </div>
        </div>
        <div v-if="stop.next" class="pc-next" aria-hidden="true"><i :class="stop.next.icon" />{{ stop.next[lang] }}</div>
      </li>
    </ol>
  </div>
</template>

<style scoped>
.journey-map { box-shadow: 0 30px 60px -40px rgba(16, 38, 43, .55), inset 0 0 0 1px rgba(16, 38, 43, .06); }
.cam { transform-origin: 0 0; transition: transform .9s cubic-bezier(.22, .9, .3, 1); }
.route { transition: stroke-dashoffset .25s linear; }
.jpin { transition: opacity .3s, transform .45s cubic-bezier(.2, 1.5, .4, 1); }
.jpin.later { opacity: .45; transform: scale(.82); }
.jpin.on { transform: scale(1.14); }
.jpin-card { filter: drop-shadow(0 8px 10px rgba(16, 38, 43, .28)); }
.traveller-bob { animation: bob 1.4s ease-in-out infinite; }
@keyframes bob { 50% { transform: translateY(-4px); } }
.journey-badge {
  background: rgba(255, 255, 255, .86); backdrop-filter: blur(14px) saturate(1.4); -webkit-backdrop-filter: blur(14px) saturate(1.4);
  border-radius: 14px; padding: 10px 14px; box-shadow: 0 12px 30px -22px rgba(16, 38, 43, .6);
}

/* postcards */
.pc { position: relative; background: #fff; border-radius: 10px; padding: 10px 10px 16px; rotate: var(--r); box-shadow: 0 26px 44px -30px rgba(16, 38, 43, .55); transition: rotate .45s, scale .45s, box-shadow .45s, opacity .45s; opacity: .82; }
.pc.on { rotate: 0deg; scale: 1.02; opacity: 1; box-shadow: 0 40px 60px -34px rgba(16, 38, 43, .55), 0 0 0 3px var(--tint); }
.pc-photo { position: relative; height: 210px; border-radius: 6px; background: var(--tint); }
.pc-photo img { width: 100%; height: 100%; object-fit: cover; display: block; border-radius: 6px; }
.pc-stamp {
  position: absolute; right: 14px; bottom: -30px; width: 86px; height: 86px; border-radius: 50%;
  display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; gap: 1px;
  background: var(--tint); color: #10262B; rotate: -12deg; box-shadow: 0 10px 18px -10px rgba(16, 38, 43, .6);
  outline: 2px dashed rgba(16, 38, 43, .45); outline-offset: -7px;
}
.pc-stamp small { font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: .06em; }
.pc-stamp b { font-family: 'Bricolage Grotesque', system-ui, sans-serif; font-size: 13px; line-height: 1.05; max-width: 64px; }
.pc-chip { display: inline-flex; gap: 4px; align-items: center; background: var(--tint); color: #10262B; border-radius: 999px; padding: 3px 10px 3px 8px; font-size: 12px; font-weight: 700; }
.pc-chip.is-soft { background: #F1EEE1; padding-left: 10px; }
.pc-act { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: 10px; align-items: center; }
.pc-time { font-size: 12px; font-weight: 700; color: #0A4F55; background: #DEEEEC; border-radius: 8px; padding: 3px 7px; }
.pc-cost { font-size: 12px; font-weight: 700; color: #9C4718; border: 1.5px dashed #F0B48C; border-radius: 8px; padding: 2px 7px; }
@media (min-width: 768px) { .pc-photo { height: 230px; } }
.pc-foot { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 16px; align-items: end; margin-top: 16px; padding-top: 14px; border-top: 2px dashed #EDE9DA; }
.pc-label { display: flex; gap: 5px; align-items: center; font-size: 11px; font-weight: 800; letter-spacing: .06em; text-transform: uppercase; color: #566669; }
.pc-label i { font-size: 14px; }
.pc-total { text-align: right; background: var(--tint); border-radius: 12px; padding: 8px 12px 10px; }
.pc-total .pc-label { color: #10262B; opacity: .75; }
.pc-tip { position: relative; margin: 18px 6px 4px auto; width: min(290px, 92%); rotate: 1.5deg; background: #FFF6D6; border-radius: 4px; padding: 16px 14px 12px; font-size: 14px; line-height: 1.45; box-shadow: 0 14px 20px -14px rgba(16, 38, 43, .5); }
.pc:nth-child(even) .pc-tip { margin-left: 6px; margin-right: auto; rotate: -1.8deg; }
.pc-tip em { display: block; margin-top: 4px; font-style: normal; font-size: 12px; font-weight: 700; color: #566669; }
.pc-next { position: absolute; left: 50%; bottom: -60px; translate: -50% 0; rotate: calc(var(--r) * -1); display: inline-flex; gap: 6px; align-items: center; white-space: nowrap; background: #10262B; color: #fff; font-size: 12px; font-weight: 700; border-radius: 999px; padding: 6px 12px; box-shadow: 0 10px 16px -10px rgba(16, 38, 43, .7); }
.pc-next::before, .pc-next::after { content: ''; position: absolute; left: 50%; width: 0; height: 14px; border-left: 2px dashed #B8521F; }
.pc-next::before { bottom: 100%; }
.pc-next::after { top: 100%; }
.pc-next i { font-size: 14px; color: #F6C453; }
/* phones: the map is the photo album already, so the postcards slim down to the day itself */
@media (max-width: 767px) {
  .pc { padding: 8px 8px 12px; }
  .pc-photo { height: 96px; }
  .pc-stamp { width: 62px; height: 62px; bottom: -18px; right: 10px; outline-offset: -5px; }
  .pc-stamp small { font-size: 8px; }
  .pc-stamp b { font-size: 11px; max-width: 48px; }
  .pc h3 { font-size: 22px; }
  .pc-act { gap: 8px; font-size: 13px; }
  .pc-foot { margin-top: 12px; padding-top: 10px; }
  .pc-total .font-display { font-size: 21px; }
  .pc-tip { display: none; }
  .pc-next { bottom: -50px; }
}
@media (prefers-reduced-motion: reduce) { .cam, .route, .jpin, .pc { transition: none; } .traveller-bob { animation: none; } }
</style>
