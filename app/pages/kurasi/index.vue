<script setup lang="ts">
import type { Destination, GuideDetail, Place } from '~/types/guide'
import type { MapPin } from '~/components/maps/maps-canvas.vue'
import { PLACE_TYPES, placeTypeColor, placeTypeIcon } from '~/utils/guide'
import { placeAt } from '~/utils/places-geo'
import { bookIndex, bookLook, bookNo, sizedPhoto } from '~/utils/route-book'

/**
 * Kurasi Kelana, zoomed out: where the curated destinations are. A teal map
 * with each destination pinned as its photo stamp and its number of places,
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

// each destination's places, for the counts, the search and the map spot. Members
// get the members' copy: a members-only destination (like Lombok) 404s publicly
const { sub } = useSubscription()
const { apiFetch } = useApi()
const details = shallowRef<Record<string, GuideDetail>>({})
watch([destinations, () => !!sub.value.guides], async ([list, member]) => {
  const one = (slug: string) => (member ? apiFetch<GuideDetail>(`/api/member/guides/${slug}`) : $fetch<GuideDetail>(`/api/guides/${slug}`)).catch(() => null)
  const got = await Promise.all(list.map((d) => one(d.slug)))
  details.value = Object.fromEntries(got.filter(Boolean).map((g) => [g!.slug, g!]))
}, { immediate: import.meta.client })

const q = ref('')
const region = ref('')
const session = useSessionStore()
const route = useRoute()
const { isSaved, toggle: toggleSaved, refresh: refreshSaved } = useSaved()
onMounted(refreshSaved)
function onSaveDest(d: Destination) {
  if (!session.authed) return navigateTo(localePath(`/masuk?next=${encodeURIComponent(route.fullPath)}`))
  toggleSaved('guide', d.id)
}

// one search for everything: every curated place in every destination, by name,
// area, kind, tags, and also its longer texts ("sunset", "gudeg", "avocado").
// Each word must turn up somewhere; a word in the name counts most, one only in the
// long description least, so the closest places come first.
const term = computed(() => q.value.trim().toLowerCase())
type Hit = { p: Place, d: Destination, score: number }
const hits = computed<Hit[]>(() => {
  if (term.value.length < 2) return []
  // from the start of a word: "pala" finds "Kebun Pala", not "kepala"
  const words = term.value.split(/\s+/).map((w) => new RegExp(`(^|[^\\p{L}\\p{N}])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'u'))
  const out: Hit[] = []
  for (const d of destinations.value) for (const p of placesOf(d)) {
    const raw = rawPlace(d, p.id)
    const join = (...xs: (string | string[] | undefined)[]) => xs.flat().filter(Boolean).join(' ').toLowerCase()
    const name = join(p.name, raw?.name)
    const near = join(p.area, p.shortDesc, raw?.shortDesc, p.tags, raw?.tags, t('app.kurasi.types.' + p.type), d.name)
    const far = join(p.longDesc, raw?.longDesc, p.tips, p.goodToKnow, raw?.tips, raw?.goodToKnow)
    let score = 0
    for (const w of words) {
      const s = w.test(name) ? 3 : w.test(near) ? 2 : w.test(far) ? 1 : 0
      if (!s) { score = 0; break }
      score += s
    }
    if (score) out.push({ p, d, score: score + (p.featured ? 0.5 : 0) })
  }
  return out.sort((a, b) => b.score - a.score || a.p.name.localeCompare(b.p.name))
})
const hitLimit = ref(24)
watch(term, () => { hitLimit.value = 24 })
const hitsShown = computed(() => hits.value.slice(0, hitLimit.value))
/** "dan N lainnya" scrolls down to every matching place */
function toResults() {
  document.getElementById('kurasi-hits')?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })
}
const hotPlace = ref<string | null>(null)
// the paper card sits over the map's left side on wide screens: frame around it
const wide = ref(false)
onMounted(() => { const m = window.matchMedia('(min-width: 900px)'); wide.value = m.matches; m.addEventListener('change', (e) => { wide.value = e.matches }) })
const pad = computed(() => (wide.value ? { top: 150, bottom: 60, left: 520, right: 80 } : { top: 120, bottom: 70, left: 50, right: 50 }))
const regions = computed<string[]>(() => ['', ...new Set(destinations.value.map((d) => d.region).filter(Boolean))])
const shown = computed(() => destinations.value.filter((d) => {
  if (region.value && d.region !== region.value) return false
  if (!term.value) return true
  // a destination stays when its name matches or any of its places do
  return (d.name + ' ' + d.region + ' ' + (d.aliases || []).join(' ')).toLowerCase().includes(term.value) || hits.value.some((h) => h.d.id === d.id)
}))

// places in the visitor's language (English copy where it's written)
const localDetails = computed(() => Object.fromEntries(Object.entries(details.value).map(([k, g]) => [k, localizeDestination(g, locale.value)])))
function placesOf(d: Destination): Place[] { return localDetails.value[d.slug]?.places || [] }
function rawPlace(d: Destination, id: string): Place | undefined { return details.value[d.slug]?.places?.find((p) => p.id === id) }
function spotOf(d: Destination): [number, number] | null {
  const pts = placesOf(d).filter((p) => p.lat != null)
  if (pts.length) return [pts.reduce((n, p) => n + p.lng!, 0) / pts.length, pts.reduce((n, p) => n + p.lat!, 0) / pts.length]
  return placeAt(`${d.name} ${(d.aliases || []).join(' ')}`)
}
const mix = (d: Destination) => PLACE_TYPES.map((pt) => ({ ...pt, n: placesOf(d).filter((p) => p.type === pt.id).length })).filter((x) => x.n)
// the Rute Kelana that go there: by name, or a route stop inside the destination
const routesOf = (d: Destination) => {
  const names = [d.name, ...(d.aliases || [])].map((s) => s.toLowerCase())
  return templates.value.filter((r) => names.some((n) => `${r.name} ${r.place || ''}`.toLowerCase().includes(n)))
}

const hot = ref<string | null>(null)
const pins = computed<MapPin[]>(() => {
  const out: MapPin[] = []
  shown.value.forEach((d, di) => {
    const at = spotOf(d)
    if (at) out.push({ id: 'd' + d.id, at, kind: 'dest', d, i: di, anchor: 'bottom', offset: [0, -6], z: hot.value === d.id ? 5 : 3 })
  })
  // search hits: their own pins, in their kind's colour
  hits.value.forEach(({ p, d }, i) => { if (p.lat != null) out.push({ id: 'h' + p.id, at: [p.lng!, p.lat!], kind: 'hit', p, d, i, z: hotPlace.value === p.id ? 6 : 4 }) })
  return out
})
const fit = computed<[number, number][]>(() => {
  const hp = hits.value.filter((h) => h.p.lat != null).map((h) => [h.p.lng!, h.p.lat!] as [number, number])
  if (hp.length > 1) return hp
  if (hp.length === 1) return [[hp[0]![0] - 0.03, hp[0]![1] - 0.03], [hp[0]![0] + 0.03, hp[0]![1] + 0.03]]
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
  <div class="flex-1 w-full anim-rise">
    <!-- the map is the page's front: destinations pinned as photos, and a paper card to search with -->
    <section class="khero" :aria-label="$t('app.kurasi.title')">
      <ClientOnly>
        <MapsCanvas variant="teal" :pins="pins" :fit="fit" :pad="pad" :max-zoom="hits.length ? 14 : 9" :label="t('app.kurasi.mapAria')" class="kmap">
          <template #pin="{ pin }">
            <NuxtLink
              v-if="pin.kind === 'hit'"
              :to="localePath(`/kurasi/${(pin.d as Destination).slug}/${(pin.p as any).id}`)"
              class="khit pin-drop"
              :class="{ hot: hotPlace === (pin.p as any).id }"
              :style="{ '--c': placeTypeColor((pin.p as any).type), '--d': Math.min(pin.i as number, 12) * 50 + 'ms' }"
              :aria-label="(pin.p as any).name"
              @mouseenter="hotPlace = (pin.p as any).id"
              @mouseleave="hotPlace = null"
            ><i :class="placeTypeIcon((pin.p as any).type)" aria-hidden="true" /><span class="khit-tag">{{ (pin.p as any).name }}</span></NuxtLink>
            <NuxtLink
              v-else
              :to="localePath(`/kurasi/${(pin.d as Destination).slug}`)"
              class="kpin pin-drop"
              :class="{ hot: hot === (pin.d as Destination).id, dim: hits.length > 0 }"
              :style="{ '--d': 200 + (pin.i as number) * 140 + 'ms' }"
              :aria-label="$t('app.kurasi.openDest', { name: (pin.d as Destination).name })"
              @mouseenter="hot = (pin.d as Destination).id"
              @mouseleave="hot = null"
            >
              <GuideStamp :src="(pin.d as Destination).cardImage || (pin.d as Destination).heroImage" size="sm" color="#0E6E76" />
              <span class="kpin-name">{{ (pin.d as Destination).name }}</span>
              <span class="kpin-n">{{ placesOf(pin.d as Destination).length || '' }}</span>
            </NuxtLink>
          </template>
        </MapsCanvas>
        <template #fallback><div class="kmap" /></template>
      </ClientOnly>

      <div class="kcard">
        <span class="kcard-stamp" aria-hidden="true"><i class="i-lucide-compass" /></span>
        <h1 class="font-display text-[26px] md:text-[32px] font-800 leading-[1.05] tracking-[-.025em] pr-10">{{ $t('app.kurasi.title') }}</h1>
        <p class="ksub text-[14px] text-ink-2 leading-[1.45] mt-1">{{ $t('app.kurasi.heroSub') }}</p>
        <label class="ksearch mt-3">
          <i class="i-lucide-search text-[16px] text-muted" aria-hidden="true" />
          <span class="sr-only">{{ $t('app.kurasi.search') }}</span>
          <input v-model="q" type="search" :placeholder="$t('app.kurasi.searchAllPh')" autocomplete="off">
          <button v-if="q" type="button" class="ksearch-x" :aria-label="$t('app.templates.clearSearch')" @click="q = ''"><i class="i-lucide-x text-[16px]" aria-hidden="true" /></button>
        </label>
        <!-- what turned up: places across every destination -->
        <div v-if="term.length >= 2" class="kres" aria-live="polite">
          <p class="text-[13px] font-700 text-muted">{{ $t('app.kurasi.hitCount', { n: hits.length }, hits.length) }}</p>
          <ul v-if="hits.length" class="kres-list">
            <li v-for="h in hits.slice(0, 4)" :key="h.p.id" @mouseenter="hotPlace = h.p.id" @mouseleave="hotPlace = null">
              <NuxtLink :to="localePath(`/kurasi/${h.d.slug}/${h.p.id}`)" class="kres-row" :class="{ hot: hotPlace === h.p.id }">
                <span class="kres-ic" :style="{ '--c': placeTypeColor(h.p.type) }"><img v-if="h.p.gallery?.[0]" :src="sizedPhoto(h.p.gallery[0], 120)" alt=""><i v-else :class="placeTypeIcon(h.p.type)" aria-hidden="true" /></span>
                <span class="min-w-0"><span class="block font-700 text-[14px] truncate text-ink">{{ h.p.name }}</span><span class="block text-[12px] text-muted truncate">{{ $t('app.kurasi.types.' + h.p.type) }} · {{ h.d.name }}<template v-if="h.p.area"> · {{ h.p.area }}</template></span></span>
              </NuxtLink>
            </li>
          </ul>
          <button v-if="hits.length > 4" type="button" class="kres-more" @click="toResults">{{ $t('app.kurasi.moreHits', { n: hits.length - 4 }) }} <i class="i-lucide-arrow-down text-[14px]" aria-hidden="true" /></button>
        </div>
        <div v-else class="ksugs">
          <button v-for="s in t('app.kurasi.suggest').split(',')" :key="s" type="button" class="ksug" @click="q = s">{{ s }}</button>
        </div>
      </div>
    </section>

    <div class="w-full max-w-[1280px] mx-auto p-[28px_20px_72px] md:p-[36px_32px_80px] flex flex-col gap-5">
      <!-- while searching: every matching place, closest first, before the destinations -->
      <section v-if="hits.length" id="kurasi-hits" class="flex flex-col gap-4 scroll-mt-[calc(var(--topbar-h)+16px)]" aria-labelledby="kurasi-hits-h">
        <h2 id="kurasi-hits-h" class="font-display text-[24px] md:text-[28px] font-700 tracking-[-.01em]">{{ $t('app.kurasi.hitsTitle', { n: hits.length, q: q.trim() }, hits.length) }}</h2>
        <div class="grid gap-4" style="grid-template-columns:repeat(auto-fill,minmax(min(330px,100%),1fr))">
          <div v-for="h in hitsShown" :key="h.p.id" class="flex flex-col gap-1">
            <GuidePlaceCard :place="h.p" :slug="h.d.slug" />
            <span class="text-[12.5px] font-600 text-muted flex items-center gap-1 px-1"><i class="i-lucide-map-pin text-[13px]" aria-hidden="true" />{{ h.d.name }}</span>
          </div>
        </div>
        <button v-if="hits.length > hitsShown.length" type="button" class="btn-ghost self-center" @click="hitLimit += 24">{{ $t('app.kurasi.showMoreHits', { n: hits.length - hitsShown.length }) }}</button>
      </section>

      <div class="flex items-end justify-between gap-3 flex-wrap" :class="{ 'mt-4': hits.length }">
        <h2 class="font-display text-[24px] md:text-[28px] font-700 tracking-[-.01em]">{{ $t('app.kurasi.destTitle') }}</h2>
        <div v-if="regions.length > 2" class="flex gap-2 flex-wrap" role="group" :aria-label="$t('app.kurasi.regionFilter')">
          <button v-for="r in regions" :key="r" type="button" class="min-h-11" :class="region === r ? 'chip-active' : 'chip-idle'" :aria-pressed="region === r" @click="region = r">{{ r || $t('app.kurasi.all') }}</button>
        </div>
      </div>

      <!-- what's inside each -->
      <SkeletonCards v-if="loading" :count="2" />
      <div v-else-if="shown.length" class="grid gap-x-7 gap-y-8" style="grid-template-columns:repeat(auto-fill,minmax(min(540px,100%),1fr))">
        <article
          v-for="(d, di) in shown"
          :key="d.id"
          class="dcard lx-tape"
          :class="{ hot: hot === d.id }"
          :style="{ '--r': (di % 2 ? .6 : -.6) + 'deg', '--tape': di % 2 ? '#9ED3E6' : '#F6C453' }"
          @mouseenter="hot = d.id"
          @mouseleave="hot = null"
        >
          <div class="dcard-photo">
            <img v-if="d.cardImage || d.heroImage" :src="d.cardImage || d.heroImage" alt="" loading="lazy">
            <span class="pol-place"><i class="i-lucide-map-pin text-[13px]" aria-hidden="true" />{{ d.region }}</span>
          </div>
          <div class="dcard-body">
            <div class="flex items-start justify-between gap-2">
              <h3 class="font-display text-[24px] md:text-[26px] font-700 leading-none tracking-[-.02em] pt-1">
                <NuxtLink :to="localePath(`/kurasi/${d.slug}`)" class="dcard-link text-ink hover:text-ink after:content-[''] after:absolute after:inset-0 after:z-[1]">{{ d.name }}</NuxtLink>
              </h3>
              <button
                type="button"
                class="dsave"
                :class="{ saved: isSaved('guide', d.id) }"
                :aria-pressed="isSaved('guide', d.id)"
                :aria-label="$t(isSaved('guide', d.id) ? 'app.kurasi.unsaveAria' : 'app.kurasi.saveAria', { name: d.name })"
                @click="onSaveDest(d)"
              ><i :class="isSaved('guide', d.id) ? 'i-lucide-bookmark-check' : 'i-lucide-bookmark'" aria-hidden="true" /></button>
            </div>
            <p v-if="placesOf(d).length" class="text-[13px] font-700 text-muted tabular-nums -mt-1">{{ $t('app.kurasi.destPlaces', { n: placesOf(d).length }) }}</p>
            <p v-if="d.summary" class="dcard-sum">{{ d.summary }}</p>
            <ul v-if="mix(d).length" class="flex flex-wrap gap-[6px]" :aria-label="$t('app.kurasi.typeMix')">
              <li v-for="m in mix(d)" :key="m.id" class="dmix" :style="{ '--c': placeTypeColor(m.id) }"><i :class="m.icon" aria-hidden="true" />{{ m.n }} {{ $t('app.kurasi.types.' + m.id) }}</li>
            </ul>
            <div v-if="routesOf(d).length" class="relative z-[2] flex flex-wrap items-center gap-2 mt-auto pt-1">
              <span class="text-[11px] font-800 uppercase tracking-[.1em] text-muted">{{ $t('app.kurasi.routesHere') }}</span>
              <NuxtLink
                v-for="r in routesOf(d)"
                :key="r.id"
                :to="localePath(`/rute/${routeSlug(r)}`)"
                class="dbook"
                :style="{ '--bg': bookLook(bookIndex(templates, r)).bg, '--fg': bookLook(bookIndex(templates, r)).fg, '--cap': bookLook(bookIndex(templates, r)).cap, '--cap-fg': bookLook(bookIndex(templates, r)).capFg }"
              ><span class="dbook-cap">{{ bookNo(bookIndex(templates, r)) }}</span>{{ r.name }}</NuxtLink>
            </div>
          </div>
        </article>
      </div>
      <div v-else class="card p-10 text-center text-muted text-[14px]">
        {{ destinations.length ? $t('app.kurasi.noMatch') : $t('app.kurasi.comingSoon') }}
      </div>
    </div>
  </div>
</template>

<style scoped>
.khero { position: relative; margin-top: calc(-1 * var(--topbar-h)); height: clamp(440px, 66vh, 620px); }
.kmap { position: absolute; inset: 0; background: #1C7A7C; }
/* the map runs under the floating top bar: keep its zoom buttons below it */
.kmap :deep(.maplibregl-ctrl-top-right) { top: calc(var(--topbar-h) + 10px); right: 14px; }
.kpin.dim { opacity: .45; scale: .8; pointer-events: none; }
.khero::after { content: ''; position: absolute; left: 0; right: 0; bottom: -1px; height: 26px; background: var(--paper, #FBFAF5); border-radius: 26px 26px 0 0; pointer-events: none; z-index: 2; }
.kcard { position: absolute; z-index: 3; left: max(32px, calc((100vw - 1280px) / 2 + 32px)); top: calc(var(--topbar-h) + 24px); width: 340px; background: #FBFAF5; border-radius: 18px; padding: 18px 20px 16px; box-shadow: 0 40px 60px -30px rgba(8, 30, 33, .75); rotate: -1deg; }
.kcard-stamp { position: absolute; top: -12px; right: 16px; width: 40px; height: 40px; border-radius: 999px; display: grid; place-items: center; background: #F6C453; color: #10262B; font-size: 19px; rotate: 12deg; box-shadow: 0 10px 18px -10px rgba(0, 0, 0, .5); border: 3px dashed rgba(16, 38, 43, .25); }
.ksearch { display: flex; align-items: center; gap: 8px; height: 42px; padding: 0 6px 0 14px; border-radius: 999px; background: #fff; box-shadow: inset 0 0 0 1.5px rgba(16, 38, 43, .14); }
.ksearch:focus-within { box-shadow: inset 0 0 0 2px #0E6E76; }
.ksearch input { flex: 1; min-width: 0; border: 0; outline: 0; background: transparent; font-size: 15px; color: #10262B; }
.ksearch input::-webkit-search-cancel-button { display: none; }
.ksearch-x { width: 32px; height: 32px; border-radius: 999px; display: grid; place-items: center; color: #5E6E71; }
.ksugs { display: flex; gap: 6px; margin-top: 10px; overflow-x: auto; scrollbar-width: none; }
.ksugs::-webkit-scrollbar { display: none; }
.ksug { flex: none; padding: 5px 11px; border-radius: 999px; font-size: 12.5px; font-weight: 700; color: #0A4F55; background: #DCEFEF; transition: background .15s; }
.ksug:hover { background: #C5E5E5; }
.kres { margin-top: 10px; }
.kres-list { margin-top: 6px; display: grid; gap: 2px; max-height: 240px; overflow: auto; }
.kres-more { display: inline-flex; align-items: center; gap: 4px; margin-top: 4px; font-size: 13px; font-weight: 700; color: var(--teal-700); }
.kres-more:hover { text-decoration: underline; text-underline-offset: 3px; }
.kres-row { display: grid; grid-template-columns: 40px minmax(0, 1fr); gap: 10px; align-items: center; padding: 6px 8px; margin: 0 -8px; border-radius: 12px; transition: background .15s; }
.kres-row:hover, .kres-row.hot { background: #F1ECDF; }
.kres-ic { width: 40px; height: 40px; border-radius: 10px; overflow: hidden; display: grid; place-items: center; color: #fff; background: var(--c); font-size: 16px; }
.kres-ic img { width: 100%; height: 100%; object-fit: cover; }
.khit { position: relative; width: 32px; height: 32px; border-radius: 999px; display: grid; place-items: center; background: var(--c); color: #fff; font-size: 15px; border: 2.5px solid #fff; box-shadow: 0 8px 14px -6px rgba(0, 0, 0, .6); transition: scale .2s; }
.khit:hover, .khit.hot { scale: 1.25; color: #fff; }
.khit-tag { position: absolute; left: 50%; bottom: calc(100% + 6px); translate: -50% 0; white-space: nowrap; background: #fff; color: #10262B; font-size: 12px; font-weight: 700; border-radius: 999px; padding: 3px 10px; box-shadow: 0 8px 18px -8px rgba(0, 0, 0, .5); opacity: 0; transition: opacity .15s; pointer-events: none; }
.khit:hover .khit-tag, .khit.hot .khit-tag, .khit:focus-visible .khit-tag { opacity: 1; }
@media (max-width: 899px) {
  .khero { height: auto; display: flex; flex-direction: column; }
  .kmap { position: relative; inset: auto; height: 40vh; min-height: 260px; max-height: 360px; }
  .khero::after { display: none; }
  .kcard { position: relative; left: auto; top: auto; width: auto; margin: -44px 14px 0; rotate: 0deg; padding: 16px 16px 14px; }
  .ksub { display: none; }
}
.kpin { position: relative; display: flex; flex-direction: column; align-items: center; width: 104px; rotate: -4deg; transition: rotate .3s, scale .3s; }
.kpin::after { content: ''; width: 10px; height: 10px; margin-top: 5px; border-radius: 50%; background: #fff; box-shadow: 0 0 0 3px rgba(255, 255, 255, .35); }
.kpin .pstamp-sh { width: 100%; }
.kpin-name { margin-top: 6px; padding: 2px 10px; border-radius: 999px; background: #fff; box-shadow: 0 4px 8px -4px rgba(0, 0, 0, .4); font-family: 'Bricolage Grotesque', 'Plus Jakarta Sans', system-ui, sans-serif; font-size: 14px; font-weight: 700; color: #10262B; white-space: nowrap; rotate: 4deg; }
.kpin:hover, .kpin.hot, .kpin:focus-visible { rotate: 0deg; scale: 1.08; }
.kpin:focus-visible { outline: 3px solid #F6C453; outline-offset: 3px; }
.kpin-n { position: absolute; z-index: 2; top: -10px; right: -10px; min-width: 26px; height: 26px; padding: 0 6px; border-radius: 999px; background: #F0713A; color: #fff; font-size: 12px; font-weight: 800; display: grid; place-items: center; border: 2px solid #fff; }
.kpin-n:empty { display: none; }

.dcard { position: relative; display: grid; grid-template-columns: minmax(0, 42%) minmax(0, 1fr); gap: 16px; background: #fff; padding: 10px; border-radius: 8px; rotate: var(--r); box-shadow: 0 26px 40px -28px rgba(16, 38, 43, .7); transition: rotate .3s, translate .3s, box-shadow .3s; }
.dcard:hover, .dcard.hot { rotate: 0deg; translate: 0 -5px; box-shadow: 0 34px 50px -28px rgba(16, 38, 43, .75); }
.dcard:has(.dcard-link:focus-visible) { box-shadow: 0 0 0 2px #fff, 0 0 0 5px #0E6E76; }
.dcard-photo { position: relative; min-height: 210px; overflow: hidden; border-radius: 4px; background: #DEEEEC; }
.dcard-photo img { position: absolute; inset: 0; }
.dcard-body { display: flex; flex-direction: column; gap: 10px; padding: 8px 6px 6px 0; min-width: 0; }
.dcard-sum { font-size: 14px; line-height: 1.5; color: #3E5156; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.dsave { position: relative; z-index: 2; flex: none; width: 38px; height: 38px; border-radius: 999px; display: grid; place-items: center; font-size: 17px; color: #5E6E71; box-shadow: inset 0 0 0 1.5px rgba(16, 38, 43, .14); transition: background .15s, color .15s; }
.dsave:hover { background: #F2EEE4; color: #10262B; }
.dsave.saved { background: #10262B; color: #F6C453; box-shadow: none; }
@media (max-width: 520px) {
  .dcard { grid-template-columns: 112px minmax(0, 1fr); gap: 12px; padding: 8px; }
  .dcard-photo { min-height: 0; }
  .dcard-photo .pol-place { display: none; }
  .dcard-sum { display: none; }
  .dcard-body { gap: 8px; padding: 4px 2px 2px 0; }
}
.dcard-photo img { width: 100%; height: 100%; object-fit: cover; }
.dmix { display: inline-flex; align-items: center; gap: 5px; padding: 3px 9px; border-radius: 999px; font-size: 12.5px; font-weight: 700; color: var(--c); background: color-mix(in srgb, var(--c) 12%, #fff); }
.dbook { position: relative; z-index: 2; display: inline-flex; align-items: center; gap: 8px; padding: 0 12px 0 0; min-height: 32px; border-radius: 4px 8px 8px 4px; background: var(--bg); color: var(--fg); font-size: 13px; font-weight: 700; overflow: hidden; box-shadow: 0 8px 16px -10px rgba(16, 38, 43, .6); transition: translate .2s; }
.dbook:hover { translate: 0 -2px; color: var(--fg); }
.dbook-cap { align-self: stretch; display: grid; place-items: center; padding: 0 8px; background: var(--cap); color: var(--cap-fg); font-size: 11px; font-weight: 800; font-variant-numeric: tabular-nums; }
@media (prefers-reduced-motion: reduce) { .dcard, .kpin { transition: none; } }
</style>
