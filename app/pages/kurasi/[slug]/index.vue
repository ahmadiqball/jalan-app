<script setup lang="ts">
import type { Destination, GuideDetail, Place } from '~/types/guide'
import { areaGroups, placeTypeLabel } from '~/utils/guide'

definePageMeta({ public: true })
const route = useRoute()
const localePath = useLocalePath()
const { flash } = useToast()
const trips = useTripsStore()
const session = useSessionStore()
const { templates } = useTemplatesList()
const { isSaved, toggle, refresh: refreshSaved } = useSaved()
const slug = computed(() => route.params.slug as string)
const { t, locale } = useI18n()
onMounted(refreshSaved)

const { data: raw, error, status } = useGuideResource<GuideDetail>(() => `/api/guides/${slug.value}`, () => `/api/member/guides/${slug.value}`, `guide-${slug.value}`)
// the destination and its places in the visitor's language (the team's English on /en)
const guide = computed<GuideDetail | null>(() => (raw.value ? localizeDestination(raw.value as GuideDetail, locale.value) : null))
useHead(() => ({ title: (guide.value?.name ?? t('app.kurasi.destination')) + ' · Kurasi Kelana' }))

// "Gunakan panduan" — clone the linked itinerary template into a new trip, or
// start a trip seeded with the destination when none is linked. Auth-gated.
// a guide can link an itinerary template (admin-set); surfaced here, templates stay their own module
const linkedTemplate = computed(() => (guide.value?.itineraryTemplateId ? (templates.value.find((t) => t.id === guide.value!.itineraryTemplateId) || null) : null))
const { requireTripSlot } = useSubscription()
const usingTemplate = ref(false)
async function useTemplate() {
  const tpl = linkedTemplate.value
  if (!tpl) return
  if (!session.authed) return navigateTo(localePath(`/masuk?next=${encodeURIComponent(route.fullPath)}`))
  if (!requireTripSlot()) return
  usingTemplate.value = true
  try {
    const owner = { name: session.name, email: session.email }
    const id = trips.cloneTrip(tpl, { owner })
    flash(t('app.kurasi.tripFromRoute'))
    await navigateTo(localePath(`/trip/${id}/days`))
  } finally {
    usingTemplate.value = false
  }
}

const savedGuide = computed(() => (guide.value ? isSaved('guide', guide.value.id) : false))
function onSaveGuide() {
  if (!guide.value) return
  if (!session.authed) return navigateTo(localePath(`/masuk?next=${encodeURIComponent(route.fullPath)}`))
  toggle('guide', guide.value.id)
}

// tab + type filter live in the query string so Back from a place, refresh and shared links keep them
const router = useRouter()
// the finder (where the map already shows every place, so no separate Lokasi
// list), who rents vehicles and runs open trips (only when there are any), and
// the overview with the destination's tips
type TabKey = 'tempat' | 'rental' | 'ringkasan'
const providers = computed(() => guide.value?.providers ?? [])
const TABS = computed(() => ([
  ['tempat', 'app.kurasi.tabPlaces'],
  ['rental', 'app.kurasi.sewa.tab'],
  ['ringkasan', 'app.kurasi.tabSummaryTips'],
] as [TabKey, string][]).filter(([k]) => k !== 'rental' || providers.value.length))
function setQuery(key: string, value: string | undefined) {
  router.replace({ query: { ...route.query, [key]: value } })
}
const tab = computed<TabKey>({
  // older links: ?tab=tips opens the overview (tips live there now), ?tab=lokasi the finder
  get: () => (route.query.tab === 'tips' ? 'ringkasan' : (TABS.value.find(([k]) => k === route.query.tab)?.[0] ?? 'tempat')),
  set: (v) => setQuery('tab', v === 'tempat' ? undefined : v),
})
const typeFilter = computed<string>({
  get: () => (typeof route.query.tipe === 'string' ? route.query.tipe : 'all'),
  set: (v) => setQuery('tipe', v === 'all' ? undefined : v),
})

// roving arrow-key navigation between tabs (WAI-ARIA tabs pattern)
function onTabKey(e: KeyboardEvent, i: number) {
  const n = TABS.value.length
  const next = e.key === 'ArrowRight' ? (i + 1) % n : e.key === 'ArrowLeft' ? (i - 1 + n) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1
  if (next < 0) return
  e.preventDefault()
  const k = TABS.value[next]![0]
  tab.value = k
  document.getElementById(`tab-${k}`)?.focus()
}

const places = computed(() => guide.value?.places ?? [])

// the strip in the place list that points to the rental tab
const stripText = computed(() => {
  const kinds = new Set(providers.value.map((p) => p.kind))
  const key = kinds.size > 1 ? 'stripBoth' : kinds.has('rental') ? 'stripRental' : 'stripTrip'
  return t(`app.kurasi.sewa.${key}`, { name: guide.value?.name ?? '' })
})
async function openRental() {
  tab.value = 'rental'
  await nextTick()
  // the strip sits below the map: start the new tab from its top
  tabSentinel.value?.scrollIntoView({ block: 'start' })
  document.getElementById('tab-rental')?.focus({ preventScroll: true })
}

// the destination as a stamp: one photo, its number in the collection, the other destinations beside it
const { data: listRaw } = useGuideResource<Destination[]>(() => '/api/guides', () => '/api/member/guides', 'guides-list')
const allDests = computed<Destination[]>(() => ((listRaw.value ?? []) as Destination[]).map((d) => localizeDestination(d, locale.value)))
const photo = computed(() => guide.value?.cardImage || guide.value?.heroImage || '')
const destNo = computed(() => {
  const i = allDests.value.findIndex((d) => d.slug === slug.value)
  return i < 0 ? '' : String(i + 1).padStart(2, '0')
})
const typeMix = computed(() => {
  const n: Record<string, number> = {}
  for (const p of places.value) n[p.type] = (n[p.type] || 0) + 1
  return Object.entries(n).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${v} ${t('app.kurasi.types.' + k, placeTypeLabel(k as Place['type']))}`)
})
const areas = computed(() => {
  const n: Record<string, number> = {}
  // the same tidy groups as the finder's area chips (typos and "X, Y" folded in)
  for (const g of areaGroups(places.value.map((p) => p.area))) if (g) n[g] = (n[g] || 0) + 1
  return Object.entries(n).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k]) => k)
})

// the tab bar sticks under the floating top bar; once stuck, paper fills the
// strip above it so the page doesn't show through around the pill
const tabSentinel = ref<HTMLElement | null>(null)
const stuck = ref(false)
let io: IntersectionObserver | undefined
watch(tabSentinel, (el) => {
  io?.disconnect()
  if (!el) return
  const top = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--topbar-h')) || 68
  io = new IntersectionObserver(([e]) => { stuck.value = !!e && !e.isIntersecting && e.boundingClientRect.top < top + 1 }, { rootMargin: `-${top + 1}px 0px 0px 0px` })
  io.observe(el)
})
onBeforeUnmount(() => io?.disconnect())

const facts = computed(() => {
  const g = guide.value
  if (!g) return []
  return [
    ['i-lucide-calendar', t('app.kurasi.bestTime'), g.bestTime],
    ['i-lucide-clock', t('app.kurasi.idealDuration'), g.idealDuration],
    ['i-lucide-users', t('app.kurasi.goodFor'), (g.goodFor || []).join(', ')],
    ['i-lucide-compass', t('app.kurasi.tripTypes'), (g.tripTypes || []).join(', ')],
  ].filter((x) => x[2]) as [string, string, string][]
})
</script>

<template>
  <div class="flex-1 w-full anim-rise">
    <div v-if="status === 'pending' && !guide">
      <div class="h-[230px] md:h-[280px] bg-sand-line animate-pulse" />
      <div class="max-w-[1000px] mx-auto p-[26px_20px_64px] md:p-[30px_32px_72px] flex flex-col gap-4">
        <CoreSkeleton class="h-7 w-1/3" />
        <CoreSkeleton class="h-4 w-1/2" />
        <SkeletonCards :count="6" />
      </div>
    </div>
    <div v-else-if="error || !guide" class="max-w-[700px] mx-auto p-16 text-center text-muted">
      {{ $t('app.kurasi.destNotFound') }} <NuxtLink :to="localePath('/kurasi')" class="text-teal-600 font-600">{{ $t('app.kurasi.backToKurasi') }}</NuxtLink>
    </div>

    <template v-else>
      <!-- hero: the destination as one big stamp with cancel lines across the page, its catalogue card beside it -->
      <div class="bg-paper overflow-x-clip">
        <div class="dhero max-w-[1160px] mx-auto px-[20px] md:px-[32px]">
          <svg class="cancel-waves dhero-waves" viewBox="0 0 1200 150" preserveAspectRatio="none" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="5"><path v-for="y in [25, 75, 125]" :key="y" :d="`M0 ${y}` + 'c50-18 100 18 150 0s100 18 150 0 100 18 150 0 100 18 150 0 100 18 150 0 100 18 150 0 100 18 150 0 100 18 150 0'" /></g></svg>
          <div class="dhero-stamp">
            <GuideStamp :src="photo" :alt="guide.name" size="lg" :label="guide.region" :value="places.length" :unit="$t('app.kurasi.stampPlaces', places.length)" icon="i-lucide-image" color="#0E6E76" />
            <GuidePostmark :top="guide.name" :lines="destNo ? ['Kurasi Kelana', 'No. ' + destNo] : ['Kurasi Kelana']" class="dhero-pm" />
          </div>
          <div class="dhero-t">
            <NuxtLink :to="localePath('/kurasi')" class="inline-flex items-center gap-1 text-[12px] font-600 text-muted hover:text-teal-700"><i class="i-lucide-chevron-left text-[16px]" /> {{ $t('app.kurasi.allDestinations') }}</NuxtLink>
            <div v-if="destNo" class="dhero-cat">{{ $t('app.kurasi.catalogNo', { n: destNo }) }}</div>
            <h1 class="font-display text-[clamp(40px,7vw,68px)] font-800 text-ink leading-[.95] mt-1">{{ guide.name }}</h1>
            <dl class="dhero-meta">
              <dt>{{ $t('app.kurasi.metaPlaces') }}</dt>
              <dd>{{ $t('app.kurasi.placeCount', { n: places.length }, places.length) }}<template v-if="typeMix.length"> · {{ typeMix.join(' · ') }}</template></dd>
              <template v-if="areas.length"><dt>{{ $t('app.kurasi.metaArea') }}</dt><dd>{{ areas.join(', ') }}</dd></template>
              <template v-if="linkedTemplate"><dt>{{ $t('app.kurasi.metaRoute') }}</dt><dd><NuxtLink :to="localePath(`/rute/${routeSlug(linkedTemplate)}`)" class="dhero-link">{{ linkedTemplate.name }}</NuxtLink></dd></template>
            </dl>
            <div class="flex gap-2 flex-wrap">
              <CoreButton v-if="linkedTemplate" variant="primary" class="!px-[16px] !py-[11px] !text-[14px]" :disabled="usingTemplate" @click="useTemplate">
                <i class="i-lucide-wand-sparkles text-[16px]" /> {{ usingTemplate ? $t('app.kurasi.creating') : $t('app.kurasi.fromRoute') }}
              </CoreButton>
              <CoreButton variant="ghost" class="!px-[15px] !py-[11px] !text-[14px]" @click="onSaveGuide">
                <i :class="savedGuide ? 'i-lucide-bookmark-check text-teal-700' : 'i-lucide-bookmark'" class="text-[16px]" /> {{ savedGuide ? $t('app.kurasi.saved') : $t('app.kurasi.save') }}
              </CoreButton>
            </div>
            <nav v-if="allDests.length > 1" class="dhero-shelf" :aria-label="$t('app.kurasi.otherDests')">
              <div class="dhero-shelf-h">{{ $t('app.kurasi.otherDests') }}</div>
              <div class="dhero-shelf-row">
                <NuxtLink v-for="d in allDests" :key="d.id" :to="localePath(`/kurasi/${d.slug}`)" class="dhero-mini" :class="{ on: d.slug === slug }" :aria-current="d.slug === slug ? 'page' : undefined">
                  <GuideStamp :src="d.cardImage || d.heroImage" size="xs" color="#0E6E76" lazy />
                  <span>{{ d.name }}</span>
                </NuxtLink>
              </div>
            </nav>
          </div>
        </div>
      </div>

      <!-- tabs -->
      <div ref="tabSentinel" class="ktabs-top" aria-hidden="true" />
      <div class="ktabs border-b border-sand-line sticky top-[var(--topbar-h)] bg-paper z-20" :class="{ stuck }">
        <div class="max-w-[1000px] mx-auto px-[20px] md:px-[32px] flex gap-[2px] overflow-x-auto" role="tablist" :aria-label="$t('app.kurasi.sections')">
          <button
            v-for="([k, label], i) in TABS"
            :id="`tab-${k}`"
            :key="k"
            type="button"
            role="tab"
            :aria-selected="tab === k"
            aria-controls="kurasi-panel"
            :tabindex="tab === k ? 0 : -1"
            class="px-4 pt-[13px] pb-[13px] text-[14px] whitespace-nowrap border-b-[2.5px] transition-colors"
            :class="tab === k ? 'border-teal-600 text-ink font-700' : 'border-transparent text-muted font-500 hover:text-ink-2'"
            @click="tab = k"
            @keydown="onTabKey($event, i)"
          ><template v-if="k === 'tempat' && providers.length"><span class="sm:hidden">{{ $t('app.kurasi.sewa.tabPlacesShort') }}</span><span class="hidden sm:inline">{{ $t(label) }}</span></template><template v-else>{{ $t(label) }}</template></button>
        </div>
      </div>

      <div id="kurasi-panel" role="tabpanel" :aria-labelledby="`tab-${tab}`" class="mx-auto p-[26px_20px_64px] md:p-[30px_32px_72px]" :class="tab === 'tempat' ? 'max-w-[1320px]' : tab === 'rental' ? 'max-w-[1160px]' : 'max-w-[1000px]'">
        <!-- Ringkasan & tips: what it's like, when to go, and what we learned -->
        <div v-if="tab === 'ringkasan'" class="grid gap-8 md:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] items-start anim-rise-fast">
          <div class="flex flex-col gap-6">
            <div>
              <h2 class="font-display text-[26px] md:text-[30px] font-700 leading-tight tracking-[-.01em]">{{ $t('app.kurasi.about', { name: guide.name }) }}</h2>
              <p class="text-[16px] text-ink-2 leading-[1.65] mt-3 max-w-[62ch]">{{ guide.summary }}</p>
            </div>
            <!-- the facts as a ticket stub -->
            <dl v-if="facts.length" class="kfacts">
              <div v-for="f in facts" :key="f[1]" class="kfact">
                <dt><i :class="f[0]" aria-hidden="true" />{{ f[1] }}</dt>
                <dd>{{ f[2] }}</dd>
              </div>
            </dl>
            <!-- the Rute Kelana for this destination -->
            <div v-if="linkedTemplate" class="kroute">
              <NuxtLink :to="localePath(`/rute/${routeSlug(linkedTemplate)}`)" class="kroute-book">
                <span class="text-[11px] font-800 uppercase tracking-[.12em] opacity-80">{{ $t('app.kurasi.routeLabel') }}</span>
                <span class="font-display text-[22px] font-700 leading-tight mt-1">{{ linkedTemplate.name }}</span>
                <span class="text-[13px] mt-1 tabular-nums opacity-85">{{ $t('app.kurasi.routeDays', { n: linkedTemplate.days.length }) }}</span>
              </NuxtLink>
              <CoreButton variant="primary" class="!px-[16px] !py-[11px] !text-[14px]" :disabled="usingTemplate" @click="useTemplate">
                <i class="i-lucide-wand-sparkles text-[16px]" aria-hidden="true" /> {{ usingTemplate ? $t('app.kurasi.creating') : $t('app.kurasi.createSimilar') }}
              </CoreButton>
            </div>
          </div>
          <!-- tips on a sticky note -->
          <aside class="knote" :aria-label="$t('app.kurasi.tipsTitle')">
            <h3 class="font-display text-[20px] font-700 flex items-center gap-2"><i class="i-lucide-lightbulb text-[18px]" aria-hidden="true" />{{ $t('app.kurasi.tipsTitle') }}</h3>
            <ol v-if="guide.tips?.length" class="mt-3 flex flex-col gap-3">
              <li v-for="(tip, i) in guide.tips" :key="i" class="flex gap-3 text-[15px] leading-[1.55] text-ink">
                <span class="knote-n">{{ i + 1 }}</span><span>{{ tip }}</span>
              </li>
            </ol>
            <p v-else class="mt-3 text-[14px] text-ink-2">{{ $t('app.kurasi.noTips') }}</p>
          </aside>
        </div>

        <!-- Rental & open trip: who to chat with, with their own pricelist or poster -->
        <GuideProviders v-else-if="tab === 'rental'" :providers="providers" :destination="guide.name" class="anim-rise-fast" />

        <!-- Rekomendasi Tempat: the finder, list and map in step -->
        <div v-else class="anim-rise-fast">
          <GuideFinder v-model:type="typeFilter" :places="places" :slug="guide.slug">
            <template v-if="providers.length" #lead>
              <button type="button" class="kstrip" @click="openRental">
                <i class="i-lucide-motorbike text-[22px] shrink-0" aria-hidden="true" />
                <span class="flex-1 text-[15px] leading-[1.35]">{{ stripText }}</span>
                <span class="kstrip-go">{{ $t('app.kurasi.sewa.stripGo') }}</span>
              </button>
            </template>
          </GuideFinder>
        </div>

      </div>
    </template>
  </div>
</template>

<style scoped>
.dhero { position: relative; display: grid; grid-template-columns: minmax(0, 400px) minmax(0, 1fr); gap: 48px; align-items: center; padding-top: 34px; padding-bottom: 40px; }
.dhero-waves { left: -40px; width: calc(100% + 80px); top: 130px; height: 150px; }
.dhero-stamp { position: relative; width: min(350px, 100%); justify-self: center; rotate: -3deg; }
.dhero-pm { right: -62px; top: 26px; width: 160px; height: 114px; rotate: -7deg; }
.dhero-t { position: relative; min-width: 0; }
.dhero-cat { margin-top: 12px; font-size: 11.5px; font-weight: 800; letter-spacing: .14em; text-transform: uppercase; color: #5E6E71; }
.dhero-meta { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 5px 16px; margin: 16px 0 20px; font-size: 14px; color: #10262B; }
.dhero-meta dt { color: #5E6E71; }
.dhero-meta dd { margin: 0; }
.dhero-link { font-weight: 700; color: #0A4F55; text-decoration: underline; text-decoration-thickness: 1.5px; text-underline-offset: 3px; }
.dhero-link:hover { color: #10262B; }
.dhero-shelf { margin-top: 26px; margin-bottom: -14px; }
.dhero-shelf-h { font-size: 11.5px; font-weight: 800; letter-spacing: .12em; text-transform: uppercase; color: #5E6E71; }
.dhero-shelf-row { display: flex; gap: 14px; margin: 2px -16px 0; overflow-x: auto; padding: 10px 16px 22px; scrollbar-width: none; }
.dhero-mini { flex: 0 0 76px; display: flex; flex-direction: column; gap: 6px; text-align: center; font-size: 12.5px; font-weight: 600; color: #33474C; transition: translate .2s; }
.dhero-mini:hover { translate: 0 -3px; color: #10262B; }
.dhero-mini.on { color: #0E6E76; font-weight: 800; }
.dhero-mini.on .pstamp-sh { filter: drop-shadow(0 0 0 #0E6E76) drop-shadow(0 8px 10px rgba(16, 38, 43, .22)); }
.dhero-mini:focus-visible { outline: 3px solid #0E6E76; outline-offset: 3px; border-radius: 4px; }
@media (max-width: 767px) {
  .dhero { grid-template-columns: minmax(0, 1fr); gap: 14px; padding-top: 18px; padding-bottom: 20px; }
  .dhero-stamp { width: min(280px, 76%); }
  .dhero-waves { top: 80px; height: 110px; }
  .dhero-pm { right: -30px; top: 8px; width: 116px; height: 82px; }
  .dhero-t > a { margin-bottom: 0; }
}
/* where "start from the top of the tab" lands: right under the floating top bar */
.ktabs-top { scroll-margin-top: var(--topbar-h); }
.kstrip { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 60px; margin-bottom: 14px; padding: 10px 16px; border-radius: 14px; background: #DEEEEC; color: #0A4F55; font-weight: 700; text-align: left; transition: background .15s; }
.kstrip:hover { background: #CFE3E1; }
.kstrip:focus-visible { outline: 3px solid #0E6E76; outline-offset: 2px; }
.kstrip-go { font-size: 14px; text-decoration: underline; text-underline-offset: 3px; white-space: nowrap; }
.ktabs::before { content: ''; position: absolute; left: 0; right: 0; bottom: 100%; height: var(--topbar-h); background: inherit; opacity: 0; pointer-events: none; transition: opacity .15s; }
.ktabs.stuck::before { opacity: 1; }
.ktabs.stuck { box-shadow: 0 10px 18px -16px rgba(16, 38, 43, .5); }
.kfacts { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(150px, 100%), 1fr)); background: #fff; border-radius: 16px; box-shadow: 0 18px 30px -26px rgba(16, 38, 43, .7), inset 0 0 0 1px rgba(16, 38, 43, .07); overflow: hidden; }
.kfact { padding: 14px 18px; border-bottom: 2px dashed #ECE5D4; }
.kfact dt { display: flex; align-items: center; gap: 6px; font-size: 11.5px; font-weight: 800; letter-spacing: .1em; text-transform: uppercase; color: #5E6E71; }
.kfact dt i { color: #0E6E76; font-size: 14px; }
.kfact dd { margin: 4px 0 0; font-size: 15px; font-weight: 600; color: #10262B; }
.kroute { display: flex; align-items: center; gap: 16px; flex-wrap: wrap; }
.kroute-book { display: flex; flex-direction: column; min-width: 220px; padding: 16px 20px 16px 26px; border-radius: 4px 12px 12px 4px; background: #0E6E76; color: #fff; box-shadow: inset 8px 0 0 rgba(0, 0, 0, .18), 0 18px 28px -20px rgba(16, 38, 43, .8); transition: translate .2s; }
.kroute-book:hover { translate: 0 -2px; color: #fff; }
.knote { position: relative; background: #FFE9A8; padding: 26px 22px 24px; rotate: 1deg; box-shadow: 0 22px 30px -24px rgba(16, 38, 43, .7); border-radius: 2px 2px 14px 2px; }
.knote::before { content: ''; position: absolute; top: -10px; left: 50%; width: 92px; height: 22px; margin-left: -46px; rotate: -3deg; background: rgba(158, 211, 230, .85); }
.knote-n { flex: none; width: 24px; height: 24px; border-radius: 999px; display: grid; place-items: center; background: #10262B; color: #FFE9A8; font-size: 12px; font-weight: 800; margin-top: 1px; }
@media (prefers-reduced-motion: reduce) { .ktabs::before, .dhero-mini { transition: none; } }
</style>
