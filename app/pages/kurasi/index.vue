<script setup lang="ts">
import type { Destination, GuideDetail } from '~/types/guide'
import type { MapPin } from '~/components/maps/maps-canvas.vue'
import { PLACE_TYPES, areaGroups, placeTypeColor } from '~/utils/guide'
import { placeAt } from '~/utils/places-geo'
import { bookIndex, bookLook, bookNo } from '~/utils/route-book'

/**
 * Kurasi Kelana, zoomed out: where the curated destinations are. A teal map
 * with each destination pinned as its photo (and its places as small dots),
 * then a card per destination saying what's inside it: how many places of
 * each kind, its areas, and the Rute Kelana that pass through.
 */
definePageMeta({ public: true })
useHead({ title: 'Kurasi Kelana' })
const { locale, t } = useI18n()
const localePath = useLocalePath()

const { data, status } = useGuideResource<Destination[]>(() => '/api/guides', () => '/api/member/guides', 'guides-list')
const destinations = computed<Destination[]>(() => ((data.value ?? []) as Destination[]).map((d) => localizeDestination(d, locale.value)))
const loading = computed(() => status.value === 'pending')
const { templates } = useTemplatesList()

// each destination's places, for the counts and dots (public guides only)
const details = shallowRef<Record<string, GuideDetail>>({})
watch(destinations, async (list) => {
  const got = await Promise.all(list.map((d) => $fetch<GuideDetail>(`/api/guides/${d.slug}`).catch(() => null)))
  details.value = Object.fromEntries(got.filter(Boolean).map((g) => [g!.slug, g!]))
}, { immediate: import.meta.client })

const q = ref('')
const region = ref('')
const regions = computed<string[]>(() => ['', ...new Set(destinations.value.map((d) => d.region).filter(Boolean))])
const shown = computed(() => {
  const term = q.value.trim().toLowerCase()
  return destinations.value.filter((d) => {
    if (region.value && d.region !== region.value) return false
    if (!term) return true
    return (d.name + ' ' + d.region + ' ' + (d.aliases || []).join(' ')).toLowerCase().includes(term)
  })
})

function placesOf(d: Destination) { return details.value[d.slug]?.places || [] }
function spotOf(d: Destination): [number, number] | null {
  const pts = placesOf(d).filter((p) => p.lat != null)
  if (pts.length) return [pts.reduce((n, p) => n + p.lng!, 0) / pts.length, pts.reduce((n, p) => n + p.lat!, 0) / pts.length]
  return placeAt(`${d.name} ${(d.aliases || []).join(' ')}`)
}
const mix = (d: Destination) => PLACE_TYPES.map((pt) => ({ ...pt, n: placesOf(d).filter((p) => p.type === pt.id).length })).filter((x) => x.n)
const areasOf = (d: Destination) => {
  const c = new Map<string, number>()
  for (const a of areaGroups(placesOf(d).map((p) => p.area))) if (a) c.set(a, (c.get(a) || 0) + 1)
  return [...c.entries()].sort((x, y) => y[1] - x[1]).slice(0, 4)
}
// the Rute Kelana that go there: by name, or a route stop inside the destination
const routesOf = (d: Destination) => {
  const names = [d.name, ...(d.aliases || [])].map((s) => s.toLowerCase())
  return templates.value.filter((r) => names.some((n) => `${r.name} ${r.place || ''}`.toLowerCase().includes(n)))
}

const hot = ref<string | null>(null)
const pins = computed<MapPin[]>(() => {
  const out: MapPin[] = []
  shown.value.forEach((d, di) => {
    for (const p of placesOf(d)) if (p.lat != null) out.push({ id: 'p' + p.id, at: [p.lng!, p.lat!], kind: 'dot', color: placeTypeColor(p.type), z: 1 })
    const at = spotOf(d)
    if (at) out.push({ id: 'd' + d.id, at, kind: 'dest', d, i: di, anchor: 'bottom', offset: [0, -6], z: hot.value === d.id ? 5 : 3 })
  })
  return out
})
const fit = computed<[number, number][]>(() => {
  const pts = shown.value.map(spotOf).filter((x): x is [number, number] => !!x)
  if (!pts.length) return [[105, -9], [131, 1]]
  // breathing room around the outermost destinations, so their polaroids never sit on the map's edge
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1])
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const mx = Math.max(3, (x1 - x0) * 0.18), my = Math.max(2, (y1 - y0) * 0.18)
  return [[x0 - mx, y0 - my], [x1 + mx, y1 + my]]
})
</script>

<template>
  <div class="flex-1 w-full max-w-[1280px] mx-auto p-[30px_20px_72px] md:p-[30px_32px_80px] flex flex-col gap-6 anim-rise">
    <header class="app-sky flex justify-between items-end gap-4 flex-wrap pb-2">
      <div>
        <h1 class="font-display text-[32px] sm:text-[40px] font-700 tracking-[-.02em] leading-[1.1]">{{ $t('app.kurasi.title') }}</h1>
        <p class="text-[16px] text-ink-2 mt-[5px] max-w-[56ch]">{{ $t('app.kurasi.areasSub') }}</p>
      </div>
      <div class="relative w-full sm:w-[280px]">
        <label for="kurasi-search" class="sr-only">{{ $t('app.kurasi.search') }}</label>
        <i class="i-lucide-search absolute left-[14px] top-1/2 -translate-y-1/2 text-[16px] text-muted" aria-hidden="true" />
        <input id="kurasi-search" v-model="q" type="search" :placeholder="$t('app.kurasi.searchPh')" class="field !pl-[40px] !py-[11px] !rounded-pill bg-white w-full">
      </div>
    </header>

    <!-- where they are -->
    <ClientOnly>
      <MapsCanvas variant="teal" :pins="pins" :fit="fit" :pad="{ top: 150, bottom: 50, left: 70, right: 70 }" :max-zoom="9" :label="t('app.kurasi.mapAria')" class="kmap">
        <template #pin="{ pin }">
          <span v-if="pin.kind === 'dot'" class="kdot" :style="{ background: pin.color as string }" aria-hidden="true" />
          <NuxtLink
            v-else
            :to="localePath(`/kurasi/${(pin.d as Destination).slug}`)"
            class="kpin pin-drop"
            :class="{ hot: hot === (pin.d as Destination).id }"
            :style="{ '--d': 200 + (pin.i as number) * 140 + 'ms' }"
            :aria-label="$t('app.kurasi.openDest', { name: (pin.d as Destination).name })"
            @mouseenter="hot = (pin.d as Destination).id"
            @mouseleave="hot = null"
          >
            <img v-if="(pin.d as Destination).cardImage || (pin.d as Destination).heroImage" :src="(pin.d as Destination).cardImage || (pin.d as Destination).heroImage" alt="">
            <span class="kpin-name">{{ (pin.d as Destination).name }}</span>
            <span class="kpin-n">{{ placesOf(pin.d as Destination).length || '' }}</span>
          </NuxtLink>
        </template>
      </MapsCanvas>
      <template #fallback><div class="kmap" /></template>
    </ClientOnly>

    <div v-if="regions.length > 2" class="flex gap-2 flex-wrap" role="group" :aria-label="$t('app.kurasi.regionFilter')">
      <button v-for="r in regions" :key="r" type="button" class="min-h-11" :class="region === r ? 'chip-active' : 'chip-idle'" :aria-pressed="region === r" @click="region = r">{{ r || $t('app.kurasi.all') }}</button>
    </div>

    <!-- what's inside each -->
    <SkeletonCards v-if="loading" :count="2" />
    <div v-else-if="shown.length" class="grid gap-x-7 gap-y-9 pt-3" style="grid-template-columns:repeat(auto-fill,minmax(min(380px,100%),1fr))">
      <article
        v-for="(d, di) in shown"
        :key="d.id"
        class="dcard lx-tape"
        :class="{ hot: hot === d.id }"
        :style="{ '--r': (di % 2 ? 1 : -1) + 'deg', '--tape': di % 2 ? '#9ED3E6' : '#F6C453' }"
        @mouseenter="hot = d.id"
        @mouseleave="hot = null"
      >
        <div class="dcard-photo">
          <img v-if="d.cardImage || d.heroImage" :src="d.cardImage || d.heroImage" alt="" loading="lazy">
          <span class="pol-place"><i class="i-lucide-map-pin text-[13px]" aria-hidden="true" />{{ d.region }}</span>
        </div>
        <div class="px-2 pt-4 pb-1 flex flex-col gap-3">
          <div class="flex items-baseline justify-between gap-3">
            <h2 class="font-display text-[28px] font-700 leading-none tracking-[-.02em]">
              <NuxtLink :to="localePath(`/kurasi/${d.slug}`)" class="dcard-link text-ink hover:text-ink after:content-[''] after:absolute after:inset-0 after:z-[1]">{{ d.name }}</NuxtLink>
            </h2>
            <span v-if="placesOf(d).length" class="text-[13px] font-700 text-muted tabular-nums">{{ $t('app.kurasi.destPlaces', { n: placesOf(d).length }) }}</span>
          </div>
          <p v-if="d.summary" class="text-[14px] text-ink-2 leading-[1.55] line-clamp-2">{{ d.summary }}</p>
          <ul v-if="mix(d).length" class="flex flex-wrap gap-2" :aria-label="$t('app.kurasi.typeMix')">
            <li v-for="m in mix(d)" :key="m.id" class="dmix" :style="{ '--c': placeTypeColor(m.id) }"><i :class="m.icon" aria-hidden="true" />{{ m.n }} {{ $t('app.kurasi.types.' + m.id) }}</li>
          </ul>
          <div v-if="areasOf(d).length > 1" class="flex flex-wrap gap-x-3 gap-y-1 text-[13px] text-ink-2">
            <span v-for="[a, n] in areasOf(d)" :key="a"><i class="i-lucide-map-pin text-[12px] text-muted" aria-hidden="true" /> {{ a }} <span class="text-muted">{{ n }}</span></span>
          </div>
          <div v-if="routesOf(d).length" class="relative z-[2] border-t border-dashed border-sand-line3 pt-3">
            <div class="text-[11px] font-800 uppercase tracking-[.1em] text-muted">{{ $t('app.kurasi.routesHere') }}</div>
            <div class="flex flex-wrap gap-2 mt-2">
              <NuxtLink
                v-for="r in routesOf(d)"
                :key="r.id"
                :to="localePath(`/rute/${routeSlug(r)}`)"
                class="dbook"
                :style="{ '--bg': bookLook(bookIndex(templates, r)).bg, '--fg': bookLook(bookIndex(templates, r)).fg, '--cap': bookLook(bookIndex(templates, r)).cap, '--cap-fg': bookLook(bookIndex(templates, r)).capFg }"
              ><span class="dbook-cap">{{ bookNo(bookIndex(templates, r)) }}</span>{{ r.name }}</NuxtLink>
            </div>
          </div>
        </div>
      </article>
    </div>
    <div v-else class="card p-10 text-center text-muted text-[14px]">
      {{ destinations.length ? $t('app.kurasi.noMatch') : $t('app.kurasi.comingSoon') }}
    </div>
  </div>
</template>

<style scoped>
.kmap { height: clamp(320px, 46vw, 520px); border-radius: 26px; background: #1C7A7C; box-shadow: 0 30px 50px -36px rgba(16, 38, 43, .8); }
.kdot { display: block; width: 7px; height: 7px; border-radius: 999px; box-shadow: 0 0 0 1.5px rgba(255, 255, 255, .85); }
.kpin { position: relative; display: block; width: 118px; padding: 6px 6px 8px; background: #fff; border-radius: 6px; rotate: -3deg; box-shadow: 0 18px 30px -14px rgba(0, 0, 0, .6); transition: rotate .3s, scale .3s; }
.kpin:hover, .kpin.hot, .kpin:focus-visible { rotate: 0deg; scale: 1.08; }
.kpin:focus-visible { outline: 3px solid #F6C453; outline-offset: 3px; }
.kpin::after { content: ''; position: absolute; left: 50%; bottom: -8px; translate: -50% 0; border: 7px solid transparent; border-top: 8px solid #fff; border-bottom: 0; }
.kpin img { width: 100%; height: 76px; object-fit: cover; border-radius: 2px; display: block; }
.kpin-name { display: block; padding-top: 6px; text-align: center; font-family: 'Bricolage Grotesque', 'Plus Jakarta Sans', system-ui, sans-serif; font-size: 15px; font-weight: 700; color: #10262B; }
.kpin-n { position: absolute; top: -10px; right: -10px; min-width: 26px; height: 26px; padding: 0 6px; border-radius: 999px; background: #F0713A; color: #fff; font-size: 12px; font-weight: 800; display: grid; place-items: center; border: 2px solid #fff; }
.kpin-n:empty { display: none; }

.dcard { position: relative; background: #fff; padding: 10px 10px 16px; border-radius: 8px; rotate: var(--r); box-shadow: 0 26px 40px -28px rgba(16, 38, 43, .7); transition: rotate .3s, translate .3s, box-shadow .3s; }
.dcard:hover, .dcard.hot { rotate: 0deg; translate: 0 -5px; box-shadow: 0 34px 50px -28px rgba(16, 38, 43, .75); }
.dcard:has(.dcard-link:focus-visible) { box-shadow: 0 0 0 2px #fff, 0 0 0 5px #0E6E76; }
.dcard-photo { position: relative; aspect-ratio: 16 / 9; overflow: hidden; border-radius: 4px; background: #DEEEEC; }
.dcard-photo img { width: 100%; height: 100%; object-fit: cover; }
.dmix { display: inline-flex; align-items: center; gap: 5px; padding: 4px 10px; border-radius: 999px; font-size: 13px; font-weight: 700; color: var(--c); background: color-mix(in srgb, var(--c) 12%, #fff); }
.dbook { display: inline-flex; align-items: center; gap: 8px; padding: 0 12px 0 0; min-height: 34px; border-radius: 4px 8px 8px 4px; background: var(--bg); color: var(--fg); font-size: 13px; font-weight: 700; overflow: hidden; box-shadow: 0 8px 16px -10px rgba(16, 38, 43, .6); transition: translate .2s; }
.dbook:hover { translate: 0 -2px; color: var(--fg); }
.dbook-cap { align-self: stretch; display: grid; place-items: center; padding: 0 8px; background: var(--cap); color: var(--cap-fg); font-size: 11px; font-weight: 800; font-variant-numeric: tabular-nums; }
@media (prefers-reduced-motion: reduce) { .dcard, .kpin { transition: none; } }
</style>
