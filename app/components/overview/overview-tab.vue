<script setup lang="ts">
import type { Trip } from '~/types/domain'
import type { TripWarning } from '~/utils/derive'
import { rp, shortRp, toMin } from '~/utils/format'
import { tripTiming } from '~/utils/derive'
import { SHORT_CAT, BAR_OK, iconFor } from '~/utils/categories'

const props = defineProps<{ trip: Trip }>()
const ui = useUiStore()
const { t } = useI18n()
const { budget, categories, lines, packing, warnings } = useDerived(() => props.trip)

// ticks once a minute so "Berikutnya" moves on as the day goes
const now = ref(new Date())
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => { timer = setInterval(() => (now.value = new Date()), 60_000) })
onBeforeUnmount(() => clearInterval(timer))

const timing = computed(() => tripTiming(props.trip, now.value))
const todayIdx = computed(() => timing.value.todayIdx)

/* ---- budget ---- */
const spentLabel = computed(() => (todayIdx.value != null ? t('app.overview.spentToDate') : t('app.overview.spent')))
// categories with spending first, untouched ones at the end (order kept within each group)
const cats = computed(() => [...categories.value.filter((c) => c.spent > 0), ...categories.value.filter((c) => c.spent <= 0)])
const catOver = (c: { alloc: number, spent: number }) => c.alloc > 0 && c.spent > c.alloc
const catTitle = (c: { alloc: number, pct: number, allocRp: string }) =>
  c.alloc > 0 ? t('app.overview.ofAlloc', { pct: Math.round(c.pct), amount: c.allocRp }) : t('app.overview.noAlloc')

/* ---- warnings ---- */
function warnCopy(w: TripWarning): string {
  if (w.kind === 'packing') return t('app.overview.warnPacking', { n: w.n }, w.n)
  if (w.kind === 'unsplit') return t('app.expenses.pendingTitle', { n: w.n }, w.n)
  if (w.kind === 'joinReview') return t('app.overview.warnJoin', { names: w.names.join(', ') })
  if (w.kind === 'overCat') return t('app.overview.warnOverCat', { cat: SHORT_CAT[w.cat] || w.cat, amount: w.amount })
  return w.date
    ? t('app.overview.warnEmptyDayDate', { day: w.day, date: w.date })
    : t('app.overview.warnEmptyDay', { day: w.day })
}

/* ---- next up: today's next activity while the trip is on, the first day before it starts ---- */
const showNext = computed(() => !timing.value.ended && props.trip.days.length > 0)
const nextDayIdx = computed(() => todayIdx.value ?? 0)
const nextActs = computed(() =>
  (props.trip.days[nextDayIdx.value]?.acts || [])
    .slice()
    .sort((a, b) => (a.time || '99').localeCompare(b.time || '99')),
)
const nextAct = computed(() => {
  if (todayIdx.value == null) return nextActs.value[0] || null
  const nowMin = now.value.getHours() * 60 + now.value.getMinutes()
  return nextActs.value.find((a) => {
    const start = toMin(a.time)
    return start == null || start + (a.dur || 0) > nowMin
  }) || null
})
const nextTitle = computed(() => (todayIdx.value != null ? t('app.overview.nextUp') : t('app.overview.firstDay')))
const nextEmpty = computed(() =>
  todayIdx.value != null && nextActs.value.length ? t('app.overview.doneToday') : t('app.overview.noActs'),
)
const nextCta = computed(() =>
  todayIdx.value != null ? t('app.overview.openToday') : t('app.overview.openDay', { n: nextDayIdx.value + 1 }),
)

/* ---- recent expenses: latest trip day first; within a day, the last one added first ---- */
const recent = computed(() =>
  lines.value
    .map((l, i) => ({ l, i }))
    .sort((a, b) => b.l.dayIdx - a.l.dayIdx || b.i - a.i)
    .slice(0, 4)
    .map(({ l }) => l),
)

/* ---- packing ---- */
const packCopy = computed(() => {
  const { total, done, reqLeft } = packing.value
  if (!total) return t('app.overview.noItems')
  if (reqLeft > 0) return t('app.overview.reqLeft', { n: reqLeft }, reqLeft)
  if (done < total) return t('app.overview.left', { n: total - done }, total - done)
  return t('app.overview.allPacked')
})

// every activity that has a location, for the overview map's deep-link chips
const allPlaces = computed(() =>
  props.trip.days
    .flatMap((d) => d.acts)
    .filter((a) => a.place?.trim())
    .map((a) => ({ label: a.title || a.place, name: a.place, placeId: a.placeId })),
)
</script>

<template>
  <div class="flex flex-wrap gap-5">
    <!-- main -->
    <div class="flex-1 min-w-0 flex flex-col gap-5">
      <section class="flat" :aria-label="spentLabel">
        <div class="flex items-start justify-between gap-3">
          <div class="text-[14px] text-ink-2">{{ spentLabel }}</div>
          <span class="rounded-pill px-3 py-1 text-[12px] font-600 money" :style="{ background: budget.statusBg, color: budget.statusFg }">{{ budget.statusCopy }}</span>
        </div>
        <div class="money text-[32px] sm:text-[32px] font-600 mt-1 leading-tight" :style="{ color: budget.statusFg }">{{ rp(budget.spent) }}</div>
        <div class="mt-3"><CoreBar :pct="budget.pct" :over="budget.over" /></div>
        <div class="flex items-center justify-between mt-2 text-[14px]">
          <span class="money" :style="{ color: budget.statusFg }">{{ $t('app.overview.used', { pct: Math.round(budget.pct) }) }}</span>
          <span v-if="budget.over" class="flex items-center gap-1 text-warn-fg font-600">
            <i class="i-lucide-alert-triangle text-[14px]" aria-hidden="true" /> {{ $t('app.overview.over') }}
          </span>
        </div>
        <div class="grid grid-cols-2 gap-2 mt-4">
          <div class="bg-paper rounded-field px-3 py-[10px]">
            <div class="text-[12px] text-muted">{{ $t('app.overview.plan') }}</div>
            <div class="money text-[16px] font-600">{{ rp(budget.plan) }}</div>
          </div>
          <div class="bg-paper rounded-field px-3 py-[10px]">
            <div class="text-[12px] text-muted">{{ $t('app.overview.perPerson') }}</div>
            <div class="money text-[16px] font-600">{{ rp(budget.perPerson) }}</div>
          </div>
        </div>

        <div class="grid gap-2 mt-4" style="grid-template-columns:repeat(auto-fill,minmax(min(160px,100%),1fr))">
          <NuxtLink
            v-for="c in cats"
            :key="c.name"
            :to="{ path: `/trip/${trip.id}/budget`, query: { cat: c.name } }"
            :title="catTitle(c)"
            class="bg-paper rounded-field px-3 py-3 hover:bg-sand-100 transition-colors block"
          >
            <div class="flex items-center justify-between gap-1">
              <span class="text-[14px] text-muted truncate">{{ SHORT_CAT[c.name] || c.name }}</span>
              <span class="money text-[12px]" :class="catOver(c) ? 'text-warn-fg font-600' : 'text-muted'">
                {{ c.alloc > 0 ? Math.round(c.pct) + '%' : '' }}
                <span class="sr-only">{{ catTitle(c) }}</span>
              </span>
            </div>
            <div class="money text-[16px] font-600 mt-1 truncate" :style="{ color: c.spent > 0 ? c.spentFg : undefined }" :class="c.spent > 0 ? '' : 'text-muted'">{{ rp(c.spent) }}</div>
            <div class="mt-2"><CoreBar :pct="c.pct" :color="c.barColor" :height="6" /></div>
          </NuxtLink>
        </div>
      </section>

      <section v-if="warnings.length" class="flat" aria-labelledby="ov-attention">
        <h2 id="ov-attention" class="font-display text-[20px] font-600">{{ $t('app.overview.attention') }}</h2>
        <ul class="flex flex-col gap-2 mt-3">
          <li v-for="(w, i) in warnings" :key="i" class="flex items-start gap-2 text-[14px] text-ink-2">
            <i class="i-lucide-alert-circle text-warn-fg text-[16px] mt-[2px] shrink-0" aria-hidden="true" />
            <!-- unsplit expenses: the fix is one tap away -->
            <NuxtLink v-if="w.kind === 'unsplit' || w.kind === 'joinReview'" :to="`/trip/${trip.id}/expenses`" class="text-ink-2 underline decoration-sand-line3 underline-offset-2 hover:text-teal-700">{{ warnCopy(w) }}</NuxtLink>
            <span v-else>{{ warnCopy(w) }}</span>
          </li>
        </ul>
      </section>

      <section class="flat" aria-labelledby="ov-days">
        <div class="flex items-center justify-between gap-3">
          <h2 id="ov-days" class="font-display text-[20px] font-600">{{ $t('app.overview.days') }}</h2>
          <NuxtLink :to="`/trip/${trip.id}/days`" class="min-h-11 inline-flex items-center text-[14px] font-600 text-teal-700 hover:text-teal-600">{{ $t('app.overview.planDays') }}</NuxtLink>
        </div>
        <div class="grid gap-2 mt-2" style="grid-template-columns:repeat(auto-fill,minmax(min(160px,100%),1fr))">
          <NuxtLink
            v-for="(d, i) in trip.days"
            :key="i"
            :to="`/trip/${trip.id}/days`"
            class="rounded-field px-3 py-[10px] border transition-colors"
            :class="i === todayIdx ? 'border-teal-600 bg-teal-100' : 'border-sand-line hover:bg-sand-100'"
            :aria-current="i === todayIdx ? 'date' : undefined"
            @click="ui.dayIdx = i"
          >
            <div class="flex items-center justify-between gap-2">
              <span class="money text-[12px] text-muted">{{ d.date }}</span>
              <span v-if="i === todayIdx" class="text-[12px] font-600 text-teal-700">{{ $t('app.overview.today') }}</span>
            </div>
            <div class="text-[14px] font-600 truncate mt-1">{{ d.title || $t('app.overview.untitled') }}</div>
            <div class="text-[12px] text-muted mt-1">{{ $t('app.overview.acts', { n: d.acts.length }, d.acts.length) }}</div>
          </NuxtLink>
        </div>
      </section>
    </div>

    <!-- rail -->
    <div class="w-full lg:w-[340px] lg:shrink-0 flex flex-col gap-4">
      <section v-if="showNext" class="flat" aria-labelledby="ov-next">
        <h2 id="ov-next" class="font-display text-[20px] font-600">{{ nextTitle }}</h2>
        <div v-if="nextAct" class="mt-2">
          <div class="text-[16px] font-600">{{ [nextAct.time, nextAct.title].filter(Boolean).join(' · ') }}</div>
          <div class="text-[14px] text-muted mt-1 money">{{ [nextAct.cost ? shortRp(nextAct.cost) : '', nextAct.place].filter(Boolean).join(' · ') }}</div>
        </div>
        <div v-else class="text-[14px] text-muted mt-2">{{ nextEmpty }}</div>
        <NuxtLink
          :to="`/trip/${trip.id}/days`"
          class="mt-4 min-h-11 flex items-center justify-center bg-teal-100 text-teal-700 rounded-field text-[14px] font-600 transition-colors hover:bg-teal-deep"
          @click="ui.dayIdx = nextDayIdx"
        >
          {{ nextCta }}
        </NuxtLink>
      </section>

      <PresenceSummary v-if="trip.members.length > 1 && trip.status !== 'template'" :trip="trip" />

      <section class="flat" aria-labelledby="ov-recent">
        <div class="flex items-center justify-between gap-3">
          <h2 id="ov-recent" class="font-display text-[20px] font-600">{{ $t('app.overview.recent') }}</h2>
          <NuxtLink :to="`/trip/${trip.id}/expenses`" class="min-h-11 inline-flex items-center text-[14px] font-600 text-teal-700 hover:text-teal-600">{{ $t('app.overview.seeAll') }}</NuxtLink>
        </div>
        <ul class="flex flex-col mt-1">
          <li v-for="l in recent" :key="l.id">
            <NuxtLink
              :to="`/trip/${trip.id}/expenses`"
              class="flex items-center gap-3 min-h-11 -mx-2 px-2 rounded-field hover:bg-paper transition-colors"
            >
              <i :class="iconFor(l.cat)" class="text-[16px] text-muted shrink-0" aria-hidden="true" />
              <span class="text-[14px] text-ink-2 truncate flex-1">{{ l.title }}</span>
              <span class="money text-[14px] font-600 shrink-0">{{ rp(l.amount) }}</span>
            </NuxtLink>
          </li>
          <li v-if="!recent.length" class="text-[14px] text-muted py-2">{{ $t('app.overview.noExpenses') }}</li>
        </ul>
      </section>

      <NuxtLink :to="`/trip/${trip.id}/packing`" class="card p-5 block transition-colors hover:border-sand-line3">
        <div class="flex items-center justify-between">
          <h2 class="font-display text-[20px] font-600">{{ $t('app.overview.packing') }}</h2>
          <span class="flex items-center gap-1 money text-[14px] text-muted">{{ packing.done }} / {{ packing.total }} <i class="i-lucide-arrow-up-right text-[16px]" aria-hidden="true" /></span>
        </div>
        <div class="mt-3"><CoreBar :pct="packing.total ? (packing.done / packing.total) * 100 : 0" :color="BAR_OK" /></div>
        <div class="text-[14px] mt-2" :class="packing.reqLeft > 0 ? 'text-warn-fg font-600' : 'text-muted'">{{ packCopy }}</div>
      </NuxtLink>
    </div>

    <!-- map: full-width, below everything (on mobile it falls under "Berikutnya") -->
    <MapsPanel
      class="w-full"
      :heading="$t('app.overview.map')"
      :single="{ name: trip.place, placeId: trip.placeId }"
      :stops="allPlaces"
      :context="trip.place"
      :height="260"
    />
  </div>
</template>
