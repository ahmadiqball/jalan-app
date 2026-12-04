<script setup lang="ts">
import type { GuideDetail } from '~/types/guide'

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
// two tabs: the finder (where the map already shows every place, so no
// separate Lokasi list) and the overview with the destination's tips
const TABS = [
  ['tempat', 'app.kurasi.tabPlaces'],
  ['ringkasan', 'app.kurasi.tabSummaryTips'],
] as const
type TabKey = (typeof TABS)[number][0]
const TAB_KEYS = TABS.map((t) => t[0]) as readonly TabKey[]
function setQuery(key: string, value: string | undefined) {
  router.replace({ query: { ...route.query, [key]: value } })
}
const tab = computed<TabKey>({
  // older links: ?tab=tips opens the overview (tips live there now), ?tab=lokasi the finder
  get: () => (route.query.tab === 'tips' ? 'ringkasan' : TAB_KEYS.includes(route.query.tab as TabKey) ? (route.query.tab as TabKey) : 'tempat'),
  set: (v) => setQuery('tab', v === 'tempat' ? undefined : v),
})
const typeFilter = computed<string>({
  get: () => (typeof route.query.tipe === 'string' ? route.query.tipe : 'all'),
  set: (v) => setQuery('tipe', v === 'all' ? undefined : v),
})

// roving arrow-key navigation between tabs (WAI-ARIA tabs pattern)
function onTabKey(e: KeyboardEvent, i: number) {
  const n = TABS.length
  const next = e.key === 'ArrowRight' ? (i + 1) % n : e.key === 'ArrowLeft' ? (i - 1 + n) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1
  if (next < 0) return
  e.preventDefault()
  const k = TABS[next]![0]
  tab.value = k
  document.getElementById(`tab-${k}`)?.focus()
}

const places = computed(() => guide.value?.places ?? [])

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
      <!-- hero: destination art blended into the page; title left, big, in-flow so never clipped -->
      <div class="bg-paper overflow-x-clip">
        <div class="max-w-[1160px] mx-auto px-[20px] md:px-[32px] flex flex-col md:flex-row md:items-center">
          <div class="relative z-[2] md:w-[40%] md:shrink-0 pt-[24px] pb-3 md:py-[64px]">
            <NuxtLink :to="localePath('/kurasi')" class="inline-flex items-center gap-1 text-[12px] font-600 text-muted mb-3 hover:text-teal-700"><i class="i-lucide-chevron-left text-[16px]" /> {{ $t('app.kurasi.allDestinations') }}</NuxtLink>
            <h1 class="font-display text-[clamp(34px,7vw,56px)] font-800 text-ink leading-[1.0]">{{ guide.name }}</h1>
            <div class="text-[14px] text-ink-2 mt-2">{{ guide.region }} · {{ $t('app.kurasi.placeCount', { n: places.length }, places.length) }}</div>
            <div class="flex gap-2 mt-5 flex-wrap">
              <CoreButton v-if="linkedTemplate" variant="primary" class="!px-[16px] !py-[11px] !text-[14px]" :disabled="usingTemplate" @click="useTemplate">
                <i class="i-lucide-wand-sparkles text-[16px]" /> {{ usingTemplate ? $t('app.kurasi.creating') : $t('app.kurasi.fromRoute') }}
              </CoreButton>
              <CoreButton variant="ghost" class="!px-[15px] !py-[11px] !text-[14px]" @click="onSaveGuide">
                <i :class="savedGuide ? 'i-lucide-bookmark-check text-teal-700' : 'i-lucide-bookmark'" class="text-[16px]" /> {{ savedGuide ? $t('app.kurasi.saved') : $t('app.kurasi.save') }}
              </CoreButton>
            </div>
          </div>
          <div class="md:flex-1 md:min-w-0 flex justify-center md:justify-end pb-4 md:pb-0">
            <img v-if="guide.heroImage" :src="guide.heroImage" alt="" style="mix-blend-mode:multiply" class="w-full max-w-[680px] h-auto object-contain select-none pointer-events-none">
            <div v-else class="w-full max-w-[460px] h-[180px] md:h-[240px] rounded-card bg-sand-100 flex items-center justify-center text-muted"><i class="i-lucide-image text-[28px]" /></div>
          </div>
        </div>
      </div>

      <!-- tabs -->
      <div ref="tabSentinel" aria-hidden="true" />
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
          >{{ $t(label) }}</button>
        </div>
      </div>

      <div id="kurasi-panel" role="tabpanel" :aria-labelledby="`tab-${tab}`" class="mx-auto p-[26px_20px_64px] md:p-[30px_32px_72px]" :class="tab === 'tempat' ? 'max-w-[1320px]' : 'max-w-[1000px]'">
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

        <!-- Rekomendasi Tempat: the finder, list and map in step -->
        <div v-else class="anim-rise-fast">
          <GuideFinder v-model:type="typeFilter" :places="places" :slug="guide.slug" />
        </div>

      </div>
    </template>
  </div>
</template>

<style scoped>
.ktabs::before { content: ''; position: absolute; left: 0; right: 0; bottom: 100%; height: var(--topbar-h); background: inherit; opacity: 0; pointer-events: none; transition: opacity .15s; }
.ktabs.stuck::before { opacity: 1; }
.ktabs.stuck { box-shadow: 0 10px 18px -16px rgba(16, 38, 43, .5); }
.kfacts { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(200px, 100%), 1fr)); background: #fff; border-radius: 16px; box-shadow: 0 18px 30px -26px rgba(16, 38, 43, .7), inset 0 0 0 1px rgba(16, 38, 43, .07); overflow: hidden; }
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
@media (prefers-reduced-motion: reduce) { .ktabs::before { transition: none; } }
</style>
