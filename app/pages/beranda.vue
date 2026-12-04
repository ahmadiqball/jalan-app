<script setup lang="ts">
const { t } = useI18n()
useHead({ title: () => t('nav.home') + ' · Kelana' })

const trips = useTripsStore()
const ui = useUiStore()
const session = useSessionStore()

const firstName = computed(() => session.name.trim().split(/\s+/)[0] || '')
const greeting = computed(() => (firstName.value ? t('app.home.hello', { name: firstName.value }) : t('app.home.helloAnon')))
const live = computed(() => trips.liveTrip)

const homeSub = computed(() => {
  const n = trips.userTrips.length
  if (!n) return t('app.home.subEmpty')
  if (!live.value) return t('app.home.subCount', { n }, n)
  return n > 1 ? t('app.home.subLive', { n: n - 1 }, n - 1) : t('app.home.subLiveOnly')
})

// The hero already shows the live trip, so the list never repeats it.
const showHero = computed(() => !!live.value && ui.homeFilter !== 'Rencana')
// soonest first: the live trip, then by start date, undated plans and drafts last
const rank = (tr: { status: string, startIso?: string }) =>
  (tr.status === 'live' ? '0' : tr.status === 'draft' ? '3' : tr.startIso ? '1' : '2') + (tr.startIso || '')
const cards = computed(() =>
  trips.userTrips
    .filter((tr) => {
      if (tr.status === 'live') return !showHero.value && ui.homeFilter !== 'Rencana'
      return ui.homeFilter !== 'Sedang jalan'
    })
    .slice()
    .sort((a, b) => rank(a).localeCompare(rank(b))),
)
const showList = computed(() => ui.homeFilter !== 'Sedang jalan' || !showHero.value)
const listTitle = computed(() => (ui.homeFilter === 'Sedang jalan' ? t('app.home.liveTitle') : t('app.home.next')))
const listCount = computed(() => t('app.home.count', { n: cards.value.length }, cards.value.length))
const emptyCopy = computed(() => {
  if (!trips.userTrips.length) return ''
  if (ui.homeFilter === 'Sedang jalan') return t('app.home.emptyLive')
  if (ui.homeFilter === 'Rencana') return t('app.home.emptyPlan')
  return ''
})
</script>

<template>
  <div class="flex-1 w-full max-w-[1400px] mx-auto p-[32px_20px_64px] md:p-[32px_32px_64px] flex flex-col gap-6 anim-rise">
    <header class="app-sky flex justify-between items-end gap-4 flex-wrap pb-2">
      <!-- a balloon drifting over the greeting -->
      <svg class="home-balloon" viewBox="0 0 80 120" aria-hidden="true">
        <path d="M40 4 C18 4 4 20 4 40 C4 62 26 76 34 88 L46 88 C54 76 76 62 76 40 C76 20 62 4 40 4 Z" fill="#F6C453" />
        <path d="M40 4 C30 4 24 22 24 40 C24 60 32 74 36 88 L44 88 C48 74 56 60 56 40 C56 22 50 4 40 4 Z" fill="#B8521F" />
        <path d="M40 4 C37 4 35 22 35 40 C35 60 38 74 39 88 L41 88 C42 74 45 60 45 40 C45 22 43 4 40 4 Z" fill="#FFF6E5" />
        <path d="M34 88 L36 100 M46 88 L44 100" stroke="#10262B" stroke-width="1.4" />
        <rect x="34" y="100" width="12" height="10" rx="2" fill="#8A5A2B" />
      </svg>
      <div>
        <h1 class="font-display text-[30px] sm:text-[40px] font-700 leading-[1.1] tracking-[-.02em]">{{ greeting }}</h1>
        <ClientOnly>
          <p class="text-[16px] text-ink-2 mt-1">{{ homeSub }}</p>
          <template #fallback><p class="h-[24px] mt-1" /></template>
        </ClientOnly>
      </div>
      <DashboardFilterChips />
    </header>

    <ClientOnly>
      <section v-if="showHero && live" :aria-label="$t('app.home.liveTitle')">
        <DashboardHero :trip="live" />
      </section>

      <section v-if="showList" aria-labelledby="home-list-title" class="flex flex-col gap-5">
        <div class="flex justify-between items-baseline mt-1">
          <h2 id="home-list-title" class="font-display text-[22px] font-700">{{ listTitle }}</h2>
          <span class="text-[14px] text-muted tabular-nums">{{ listCount }}</span>
        </div>

        <p v-if="emptyCopy" class="text-[14px] text-ink-2 bg-paper border border-sand-line rounded-card px-5 py-4" role="status">
          {{ emptyCopy }}
        </p>

        <div class="grid gap-x-7 gap-y-8 sm:gap-y-10 pt-3" style="grid-template-columns:repeat(auto-fill,minmax(min(300px,100%),1fr))">
          <DashboardTripCard v-for="tr in cards" :key="tr.id" :trip="tr" />
          <!-- a new trip is a blank sticky note pinned next to the others -->
          <button
            type="button"
            class="note-card lx-pin min-h-[150px] sm:min-h-[260px] p-5 sm:p-6 flex flex-col items-center justify-center gap-3 text-ink transition-[rotate,translate] duration-300 hover:rotate-0 hover:-translate-y-1"
            style="--r: 1.5deg; --pin: #0E6E76"
            @click="ui.showNewTrip = true"
          >
            <span class="w-12 h-12 rounded-full bg-white/70 flex items-center justify-center text-primary" aria-hidden="true">
              <i class="i-lucide-plus text-[24px]" />
            </span>
            <span class="font-display text-[20px] font-700">{{ $t('app.home.newTrip') }}</span>
            <span class="text-[14px] text-ink-2 max-w-[224px] text-center leading-[1.5]">{{ $t('app.home.newTripHint') }}</span>
          </button>
        </div>
      </section>

      <DashboardTemplates />

      <template #fallback>
        <div class="flex flex-col gap-5" role="status" :aria-label="$t('app.home.loading')">
          <div class="h-[300px] rounded-hero bg-sand-100 animate-pulse motion-reduce:animate-none" />
          <div class="h-[24px] w-[200px] rounded-pill bg-sand-100 animate-pulse motion-reduce:animate-none" />
          <div class="grid gap-5" style="grid-template-columns:repeat(auto-fill,minmax(min(300px,100%),1fr))">
            <div v-for="i in 3" :key="i" class="aspect-[3/2] rounded-[20px] bg-sand-100 animate-pulse motion-reduce:animate-none" />
          </div>
        </div>
      </template>
    </ClientOnly>

    <OverlayNewTrip />
  </div>
</template>

<style scoped>
.home-balloon { position: absolute; left: 46%; top: -14px; width: 54px; animation: bob 7s ease-in-out infinite; pointer-events: none; }
@media (max-width: 640px) { .home-balloon { width: 36px; left: auto; right: 4%; top: -6px; } }
@keyframes bob { 0%, 100% { transform: translateY(0) rotate(-2deg); } 50% { transform: translateY(-10px) rotate(2deg); } }
@media (prefers-reduced-motion: reduce) { .home-balloon { animation: none; } }
</style>
