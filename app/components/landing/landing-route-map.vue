<script setup lang="ts">
import { geoGraticule10, geoMercator, geoPath } from 'd3-geo'
import type { FeatureCollection } from 'geojson'
import type { Trip } from '~/types/domain'
import { placeAt } from '~/utils/places-geo'
import { vPop } from '~/utils/v-pop'

/**
 * Published routes as photos pinned on a map of Indonesia, like a phone's
 * photo map: each pin is the route's cover at its destination, and routes
 * that land on the same spot stack into one pin with a count. Picking a pin
 * shows its routes; every route is also in the polaroid strip underneath.
 */
const props = defineProps<{ routes: Trip[] }>()
const { locale, t } = useI18n()
const localePath = useLocalePath()
const { rp } = useMoney()

const box = ref<HTMLElement>()
const strip = ref<HTMLElement>()
const w = ref(0)
const h = ref(0)
const land = shallowRef<FeatureCollection | null>(null)
const phone = computed(() => w.value > 0 && w.value < 560)
const THUMB = computed(() => (phone.value ? 54 : 74))

// wikimedia covers come at 1920px; ask for a size that fits where it's shown
const sized = (url: string | undefined, px: number) => (url || '').replace(/\/(\d{3,4})px-/, `/${px}px-`)

const pinned = computed(() => props.routes
  .map((r, i) => ({ r, i, at: placeAt(`${r.name} ${r.place || ''}`) }))
  .filter((p): p is { r: Trip; i: number; at: [number, number] } => !!p.at))

const proj = computed(() => {
  if (!w.value || !h.value) return null
  const pts = [...pinned.value.map((p) => p.at), [105.2, -2.6], [120.6, -10.2]]
  const top = THUMB.value + 26
  return geoMercator().fitExtent([[28, top], [w.value - 28, h.value - 24]], { type: 'MultiPoint', coordinates: pts })
})
const landD = computed(() => {
  if (!proj.value || !land.value) return []
  const path = geoPath(proj.value)
  return land.value.features.map((f) => ({ d: path(f) || '', indo: f.properties?.name === 'Indonesia' }))
})
const gridD = computed(() => (proj.value ? geoPath(proj.value)(geoGraticule10()) || '' : ''))

// one pin per route at its destination; pins that would overlap are nudged
// apart, with a thin line back to the real spot
const pins = computed(() => {
  const p = proj.value
  if (!p) return []
  const gap = THUMB.value * 1.08
  const ps = pinned.value.map((q, k) => {
    const [x, y] = p(q.at)!
    return { ...q, x0: x, y0: y, x: x + Math.cos(k * 2.4) * 0.5, y: y + Math.sin(k * 2.4) * 0.5 }
  })
  for (let it = 0; it < 120; it++) {
    for (let a = 0; a < ps.length; a++) for (let b = a + 1; b < ps.length; b++) {
      const A = ps[a]!, B = ps[b]!
      const dx = B.x - A.x, dy = B.y - A.y, d = Math.hypot(dx, dy) || 0.01
      if (d >= gap) continue
      const push = (gap - d) / 2, ux = dx / d, uy = dy / d
      A.x -= ux * push; A.y -= uy * push; B.x += ux * push; B.y += uy * push
    }
    // keep every photo inside the map
    for (const q of ps) {
      q.x = Math.min(Math.max(q.x, THUMB.value / 2 + 10), w.value - THUMB.value / 2 - 10)
      q.y = Math.min(Math.max(q.y, THUMB.value + 22), h.value - 12)
    }
  }
  return ps
})
const sel = ref(0)
const picked = computed(() => props.routes[pins.value[sel.value]?.i ?? 0])
const pickedIndex = computed(() => pins.value[sel.value]?.i ?? 0)
const outline = computed(() => (picked.value?.days || []).slice(0, 4).map((d, k) => ({ k: k + 1, title: d.title || '' })).filter((d) => d.title))

function choose(k: number) {
  sel.value = k
  const el = strip.value?.children[pins.value[k]?.i ?? -1] as HTMLElement | undefined
  if (el && strip.value) strip.value.scrollTo({ left: el.offsetLeft - strip.value.offsetLeft - 16, behavior: 'smooth' })
}
function slide(dir: number) {
  const s = strip.value
  if (s) s.scrollBy({ left: dir * Math.min(s.clientWidth * 0.8, 600), behavior: 'smooth' })
}

let ro: ResizeObserver | undefined
onMounted(async () => {
  ro = new ResizeObserver(([e]) => { w.value = e!.contentRect.width; h.value = e!.contentRect.height })
  if (box.value) ro.observe(box.value)
  try { land.value = await $fetch<FeatureCollection>('/geo/nusantara.json') } catch { /* pins still show */ }
})
onBeforeUnmount(() => ro?.disconnect())

const TILT = [-3, 2, -1.5, 3, -2.5, 1.5, -2, 2.5]
const TAPE = ['#F6C453', '#9ED3E6', '#F4A6A0', '#B9DCC4', '#F6E2CE']
</script>

<template>
  <div>
    <div class="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px] items-stretch">
      <div ref="box" class="rm-map" role="group" :aria-label="$t('landing.routes.mapAria')">
        <svg v-if="w" :viewBox="`0 0 ${w} ${h}`" class="absolute inset-0 w-full h-full" aria-hidden="true">
          <path :d="gridD" fill="none" stroke="rgba(255,255,255,.07)" />
          <path v-for="(l, i) in landD" :key="i" :d="l.d" :fill="l.indo ? '#1C7A7C' : '#145F63'" stroke="rgba(255,255,255,.16)" stroke-width=".7" />
          <template v-for="(q, k) in pins" :key="'d' + q.i">
            <line v-if="Math.hypot(q.x - q.x0, q.y - q.y0) > 6" :x1="q.x0" :y1="q.y0" :x2="q.x" :y2="q.y" stroke="#F6C453" stroke-width="1.5" stroke-dasharray="3 3" />
            <circle :cx="q.x0" :cy="q.y0" :r="k === sel ? 5.5 : 4" fill="#F6C453" stroke="#0A4F55" stroke-width="2" />
          </template>
        </svg>
        <button
          v-for="(q, k) in pins"
          :key="q.r.id"
          v-pop
          type="button"
          class="rm-pin"
          :class="{ on: k === sel }"
          :style="{ left: q.x + 'px', top: q.y + 'px', '--d': k * 90 + 'ms', '--s': THUMB + 'px' }"
          :aria-label="q.r.name"
          :aria-pressed="k === sel"
          @click="choose(k)"
        >
          <span class="rm-photo">
            <img v-if="q.r.cover" :src="sized(q.r.cover, 330)" alt="" loading="lazy">
            <CoreCover v-else :mat="q.r.mat" :photo-size="0" class="!absolute inset-0" />
          </span>
          <span class="rm-tag">{{ q.r.name }}</span>
        </button>
      </div>

      <!-- the picked route: always one card -->
      <Transition name="rm-swap" mode="out-in">
        <NuxtLink
          v-if="picked"
          :key="picked.id"
          :to="localePath(`/rute/${routeSlug(picked)}`)"
          class="rm-pick group"
        >
          <img v-if="picked.cover" :src="sized(picked.cover, 960)" alt="" class="rm-pick-img">
          <div class="rm-pick-body">
            <div class="flex gap-1 items-center text-[12px] font-600 text-teal-soft2"><i class="i-lucide-map-pin text-[14px]" aria-hidden="true" />{{ picked.place }}</div>
            <h3 class="font-display text-[24px] font-600 text-white mt-1">{{ picked.name }}</h3>
            <div class="flex justify-between gap-3 mt-1 text-[14px] tabular-nums text-teal-100">
              <span>{{ routeLength(picked, locale) }}</span>
              <span class="font-600 text-white">{{ $t('app.templates.perPerson', { price: rp(routePerPerson(picked)) }) }}</span>
            </div>
            <ol v-if="outline.length" class="rm-days">
              <li v-for="d in outline" :key="d.k"><span>{{ $t('landing.routes.day', { n: d.k }) }}</span>{{ d.title }}</li>
            </ol>
            <span class="rm-go">{{ $t('landing.routes.open') }} <i class="i-lucide-arrow-right text-[16px] transition-transform group-hover:translate-x-1" aria-hidden="true" /></span>
          </div>
        </NuxtLink>
      </Transition>
    </div>

    <!-- every route, as polaroids -->
    <div class="flex items-center justify-between gap-3 mt-12 mb-1">
      <h3 class="text-[14px] font-600 text-teal-soft2 uppercase tracking-[.08em]">{{ $t('landing.routes.all', { n: routes.length }) }}</h3>
      <div class="flex gap-2">
        <button type="button" class="rm-arrow" :aria-label="t('landing.carousel.prev')" @click="slide(-1)"><i class="i-lucide-chevron-left text-[18px]" aria-hidden="true" /></button>
        <button type="button" class="rm-arrow" :aria-label="t('landing.carousel.next')" @click="slide(1)"><i class="i-lucide-chevron-right text-[18px]" aria-hidden="true" /></button>
      </div>
    </div>
    <div ref="strip" class="rm-strip">
      <NuxtLink
        v-for="(r, i) in routes"
        :key="r.id"
        v-pop
        :to="localePath(`/rute/${routeSlug(r)}`)"
        class="polaroid lx-tape"
        :class="{ on: i === pickedIndex }"
        :style="{ '--r': TILT[i % TILT.length] + 'deg', '--d': (i % 4) * 90 + 'ms', '--tape': TAPE[i % TAPE.length] }"
      >
        <span class="block relative aspect-[4/3.4] overflow-hidden bg-sand-100">
          <img v-if="r.cover" :src="sized(r.cover, 500)" alt="" loading="lazy" class="absolute inset-0 w-full h-full object-cover">
          <CoreCover v-else :mat="r.mat" :photo-size="0" class="!absolute inset-0" />
          <span v-if="r.place" class="pol-place"><i class="i-lucide-map-pin text-[13px]" aria-hidden="true" />{{ r.place.split(',')[0] }}</span>
        </span>
        <h3 class="font-display text-[19px] font-600 text-ink mt-3 px-1">{{ r.name }}</h3>
        <span class="flex justify-between gap-2 px-1 mt-1 text-[13px] tabular-nums text-ink-2">
          <span>{{ routeLength(r, locale) }}</span>
          <b class="font-600 text-ink">{{ $t('app.templates.perPerson', { price: rp(routePerPerson(r)) }) }}</b>
        </span>
      </NuxtLink>
    </div>
  </div>
</template>

<style scoped>
.rm-map { position: relative; min-height: 340px; height: clamp(340px, 52vw, 540px); border-radius: 28px; overflow: hidden; background: radial-gradient(120% 90% at 30% 20%, #0F5E64 0%, #0A4F55 55%, #083F44 100%); box-shadow: inset 0 0 0 1px rgba(255, 255, 255, .08); }
.rm-pin { position: absolute; translate: -50% calc(-100% - 10px); width: var(--s); height: var(--s); padding: 0; border: 0; background: none; cursor: pointer; z-index: 1; transition: scale .25s cubic-bezier(.2, 1.4, .4, 1); }
.rm-pin:hover, .rm-pin.on { scale: 1.12; z-index: 3; }
.rm-photo { position: absolute; inset: 0; border-radius: 12px; overflow: hidden; border: 3px solid #fff; background: #0A4F55; box-shadow: 0 14px 24px -10px rgba(0, 0, 0, .55); }
.rm-photo img { width: 100%; height: 100%; object-fit: cover; display: block; }
.rm-pin::after { content: ''; position: absolute; left: 50%; bottom: -9px; translate: -50% 0; border: 7px solid transparent; border-top: 8px solid #fff; border-bottom: 0; }
.rm-pin.on .rm-photo { border-color: #F6C453; }
.rm-pin.on::after { border-top-color: #F6C453; }
.rm-tag { position: absolute; left: 50%; bottom: calc(100% + 8px); translate: -50% 0; white-space: nowrap; background: #fff; color: #10262B; font-size: 12px; font-weight: 700; border-radius: 999px; padding: 3px 10px; box-shadow: 0 8px 18px -8px rgba(0, 0, 0, .5); opacity: 0; transition: opacity .2s; pointer-events: none; }
.rm-pin:hover .rm-tag, .rm-pin.on .rm-tag { opacity: 1; }
.rm-pick { display: block; align-self: start; background: rgba(255, 255, 255, .07); border: 1px solid rgba(255, 255, 255, .12); border-radius: 22px; padding: 10px; color: #fff; transition: background .2s; }
.rm-pick:hover { background: rgba(255, 255, 255, .12); color: #fff; }
.rm-pick-img { width: 100%; height: 190px; object-fit: cover; border-radius: 14px; background: #0A4F55; }
.rm-pick-body { padding: 12px 4px 4px; }
.rm-days { margin-top: 14px; padding-top: 12px; border-top: 1px dashed rgba(255, 255, 255, .2); display: grid; gap: 7px; font-size: 14px; color: #DEEEEC; }
.rm-days li { display: grid; grid-template-columns: 58px minmax(0, 1fr); gap: 8px; }
.rm-days span { color: #F6C453; font-weight: 700; font-size: 12px; padding-top: 2px; }
.rm-swap-enter-active { transition: opacity .25s, transform .35s cubic-bezier(.2, 1.2, .4, 1); }
.rm-swap-leave-active { transition: opacity .15s; }
.rm-swap-enter-from { opacity: 0; transform: translateY(10px) rotate(-1deg); }
.rm-swap-leave-to { opacity: 0; }
.rm-go { display: inline-flex; align-items: center; gap: 6px; margin-top: 12px; background: #F6C453; color: #10262B; font-size: 14px; font-weight: 700; border-radius: 12px; padding: 8px 14px; }
.rm-arrow { width: 44px; height: 44px; border-radius: 50%; display: flex; align-items: center; justify-content: center; color: #fff; background: rgba(255, 255, 255, .1); transition: background .2s; }
.rm-arrow:hover { background: rgba(255, 255, 255, .2); }
.rm-strip { display: flex; gap: 22px; overflow-x: auto; padding: 30px 16px 34px; margin: 0 -16px; scroll-snap-type: x proximity; scroll-padding-inline: 16px; scrollbar-width: none; }
.rm-strip::-webkit-scrollbar { display: none; }
.polaroid { position: relative; flex: 0 0 236px; scroll-snap-align: start; background: #fff; padding: 10px 10px 14px; border-radius: 6px; rotate: var(--r); box-shadow: 0 22px 36px -22px rgba(0, 0, 0, .7); transition: rotate .3s, translate .3s, box-shadow .3s; }
.polaroid:hover, .polaroid.on { rotate: 0deg; translate: 0 -6px; box-shadow: 0 30px 44px -22px rgba(0, 0, 0, .8); }
.polaroid.on { outline: 3px solid #F6C453; outline-offset: 3px; }
.pol-place { position: absolute; left: 8px; bottom: 8px; display: inline-flex; gap: 4px; align-items: center; max-width: calc(100% - 16px); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; background: rgba(255, 255, 255, .94); color: #10262B; border-radius: 999px; padding: 3px 9px 3px 7px; font-size: 12px; font-weight: 600; }
@media (max-width: 559px) { .rm-pin { translate: -50% calc(-100% - 8px); } .rm-photo { border-radius: 10px; border-width: 2px; } }
@media (prefers-reduced-motion: reduce) { .rm-swap-enter-active, .rm-swap-leave-active { transition: none; } }
</style>
