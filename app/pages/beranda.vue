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
    <header class="flex justify-between items-end gap-4 flex-wrap">
      <div>
        <h1 class="font-display text-[28px] sm:text-[32px] font-600 leading-[1.15]">{{ greeting }}</h1>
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
          <h2 id="home-list-title" class="font-display text-[20px] font-600">{{ listTitle }}</h2>
          <span class="text-[14px] text-muted tabular-nums">{{ listCount }}</span>
        </div>

        <p v-if="emptyCopy" class="text-[14px] text-ink-2 bg-paper border border-sand-line rounded-card px-5 py-4" role="status">
          {{ emptyCopy }}
        </p>

        <div class="grid gap-5" style="grid-template-columns:repeat(auto-fill,minmax(min(300px,100%),1fr))">
          <DashboardTripCard v-for="tr in cards" :key="tr.id" :trip="tr" />
          <button
            type="button"
            class="border border-dashed border-sand-line3 rounded-[20px] aspect-[3/2] p-6 flex flex-col items-center justify-center gap-3 text-ink-2 transition-colors hover:border-teal-600 hover:text-teal-700 hover:bg-white"
            @click="ui.showNewTrip = true"
          >
            <span class="w-12 h-12 rounded-full bg-teal-100 flex items-center justify-center text-teal-700" aria-hidden="true">
              <i class="i-lucide-plus text-[24px]" />
            </span>
            <span class="text-[16px] font-600">{{ $t('app.home.newTrip') }}</span>
            <span class="text-[14px] text-muted max-w-[224px] text-center leading-[1.5]">{{ $t('app.home.newTripHint') }}</span>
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
