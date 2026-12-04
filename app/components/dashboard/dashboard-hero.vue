<script setup lang="ts">
import type { Trip } from '~/types/domain'
import { matKey } from '~/utils/motifs'
import { tripCover } from '~/utils/categories'
import { rp, shortRp, toMin } from '~/utils/format'
import { tripTiming } from '~/utils/derive'

const props = defineProps<{ trip: Trip }>()
const ui = useUiStore()
const { t } = useI18n()
const { budget, packing } = useDerived(() => props.trip)

// ticks once a minute so "Berikutnya" moves on as the day goes
const now = ref(new Date())
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => { timer = setInterval(() => (now.value = new Date()), 60_000) })
onBeforeUnmount(() => clearInterval(timer))

const typeLabel = computed(() => `${t('cat.' + matKey(props.trip.mat))} · ${t('app.hero.people', { n: props.trip.people }, props.trip.people)}`)

const dayCount = computed(() => (props.trip.days || []).length)
const timing = computed(() => tripTiming(props.trip, now.value))
// today's day when the dates cover today; otherwise the day last opened in the trip
const dayIdx = computed(() => timing.value.todayIdx ?? Math.min(ui.dayIdx, Math.max(0, dayCount.value - 1)))
const isToday = computed(() => timing.value.todayIdx != null)
const dayLabel = computed(() => t('app.hero.dayLabel', { i: dayIdx.value + 1, n: dayCount.value }))

// two-tone progress: within-plan vs over
const bars = computed(() => {
  const { spent, plan } = budget.value
  const denom = Math.max(spent, plan, 1)
  const within = Math.min(spent, plan)
  const over = Math.max(0, spent - plan)
  return { a: (within / denom) * 100, b: (over / denom) * 100 }
})
const pctCopy = computed(() => Math.round(budget.value.pct) + '%')
const perHead = computed(() => rp(budget.value.perPerson))

// the next activity that has not finished yet (today), or the day's first one
const acts = computed(() =>
  (props.trip.days[dayIdx.value]?.acts || [])
    .slice()
    .sort((a, b) => (a.time || '99').localeCompare(b.time || '99')),
)
const nextAct = computed(() => {
  if (!isToday.value) return acts.value[0] || null
  const nowMin = now.value.getHours() * 60 + now.value.getMinutes()
  return acts.value.find((a) => {
    const start = toMin(a.time)
    return start == null || start + (a.dur || 0) > nowMin
  }) || null
})
const nextActCopy = computed(() => {
  if (nextAct.value) return [nextAct.value.time, nextAct.value.title].filter(Boolean).join(' · ')
  return acts.value.length ? t('app.hero.doneToday') : t('app.hero.noAct')
})
const nextActSub = computed(() =>
  nextAct.value ? [nextAct.value.cost ? shortRp(nextAct.value.cost) : '', nextAct.value.place].filter(Boolean).join(' · ') : '',
)

function open(tab: string) {
  navigateTo(`/trip/${props.trip.id}/${tab}`)
}
</script>

<template>
  <div class="bg-white border border-sand-line rounded-hero flex flex-wrap overflow-hidden shadow-card">
    <!-- media -->
    <div class="w-full sm:w-[392px] sm:flex-[1_0_340px] min-h-[220px] sm:min-h-[300px] relative">
      <CoreCover :mat="trip.mat" :photo="tripCover(trip)" :photo-size="184" :photo-border="8">
        <template #badge>
          <span class="bg-white rounded-pill px-3 py-[6px] text-[14px] font-600 text-teal-700 tabular-nums">
            {{ dayLabel }}
          </span>
        </template>
      </CoreCover>
    </div>

    <!-- content -->
    <div class="flex-1 min-w-0 p-6 flex flex-col gap-5">
      <div class="flex justify-between items-start gap-x-5 gap-y-3 flex-wrap">
        <div class="min-w-0">
          <div class="flex gap-2 items-center flex-wrap">
            <CoreStatusPill status="live" />
            <span class="text-[14px] text-muted">{{ typeLabel }}</span>
          </div>
          <h2 class="font-display text-[24px] sm:text-[32px] font-600 leading-[1.15] mt-2">{{ trip.name }}</h2>
          <div class="text-[14px] text-ink-2 mt-1">{{ [trip.place, trip.dates].filter(Boolean).join(" · ") }}</div>
        </div>
        <!-- the one budget verdict on the card -->
        <div
          class="rounded-pill px-4 py-2 text-[14px] font-600 whitespace-nowrap money"
          :style="{ background: budget.statusBg, color: budget.statusFg }"
        >
          {{ budget.statusCopy }}
        </div>
      </div>

      <!-- budget: figure + bar together -->
      <div class="bg-paper rounded-card p-4">
        <div class="flex items-baseline justify-between gap-x-3 gap-y-1 flex-wrap">
          <div class="flex items-baseline gap-2 flex-wrap min-w-0">
            <span class="text-[14px] text-muted">{{ $t('app.hero.used') }}</span>
            <span class="money text-[24px] sm:text-[24px] font-600" :style="{ color: budget.statusFg }">{{ rp(budget.spent) }}</span>
            <span class="text-[14px] text-muted money">/ {{ rp(budget.plan) }}</span>
          </div>
          <span class="money text-[14px] text-muted">{{ pctCopy }}</span>
        </div>
        <div
          class="h-[8px] rounded-pill bg-sand-100 overflow-hidden flex mt-3"
          role="progressbar"
          :aria-label="$t('app.hero.used')"
          aria-valuemin="0"
          :aria-valuemax="100"
          :aria-valuenow="Math.min(100, Math.round(budget.pct))"
          :aria-valuetext="`${rp(budget.spent)} / ${rp(budget.plan)} (${pctCopy})`"
        >
          <div class="bg-brand-orange" :style="{ width: bars.a + '%' }" />
          <div class="bg-warn-fg" :style="{ width: bars.b + '%' }" />
        </div>
      </div>

      <!-- compact secondary stats -->
      <div class="flex gap-3 flex-wrap">
        <div class="flex-1 min-w-[148px] bg-paper rounded-field px-4 py-3 flex items-center justify-between gap-2">
          <span class="text-[14px] text-muted">{{ $t('app.hero.perPerson') }}</span>
          <span class="money text-[16px] font-600">{{ perHead }}</span>
        </div>
        <div class="flex-1 min-w-[148px] bg-paper rounded-field px-4 py-3 flex items-center justify-between gap-2">
          <span class="text-[14px] text-muted">{{ $t('app.hero.packing') }}</span>
          <span class="money text-[16px] font-600">{{ packing.done }} / {{ packing.total }}</span>
        </div>
      </div>

      <!-- next activity on its own line -->
      <div class="mt-auto border-t border-sand-line pt-4 flex items-center gap-3">
        <div class="w-10 h-10 shrink-0 rounded-full bg-paper flex items-center justify-center text-ink-2">
          <i class="i-lucide-clock text-[20px]" aria-hidden="true" />
        </div>
        <div class="flex-1 min-w-0">
          <div class="text-[14px] text-muted">{{ $t('app.hero.nextUp') }}</div>
          <div class="text-[16px] font-600 truncate">{{ nextActCopy }}</div>
          <div v-if="nextActSub" class="text-[14px] text-muted money truncate">{{ nextActSub }}</div>
        </div>
      </div>

      <!-- buttons on their own line -->
      <div class="flex gap-3 flex-wrap">
        <CoreButton variant="primary" class="flex-1 min-w-[160px] !py-3 !text-[14px]" @click="open('expenses?log=1')">{{ $t('app.hero.logExpense') }}</CoreButton>
        <CoreButton variant="ghost" class="flex-1 min-w-[128px] !py-3 !text-[14px]" @click="open('overview')">{{ $t('app.hero.openTrip') }}</CoreButton>
      </div>
    </div>
  </div>
</template>
