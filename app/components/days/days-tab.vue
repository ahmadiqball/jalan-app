<script setup lang="ts">
import type { Trip } from '~/types/domain'
import { rp, shortRp, toMin, fromMin } from '~/utils/format'
import { budgetCatOf, catIcon, catLabel, tone } from '~/utils/categories'
import { planRows } from '~/utils/derive'
import { headcount } from '~/utils/transport'
import { usesAnswers } from '#shared/utils/presence'

const props = withDefaults(defineProps<{ trip: Trip; template?: boolean }>(), { template: false })
const ui = useUiStore()
const trips = useTripsStore()
const { confirm } = useConfirm()
const { t } = useI18n()
const { flash } = useToast()
const { budget } = useDerived(() => props.trip)
const catPlans = computed(() => planRows(props.trip))
const tripPlanned = computed(() => catPlans.value.reduce((n, r) => n + r.planned, 0))
const tripPlanOver = computed(() => tripPlanned.value > budget.value.plan)
const tripPlanPct = computed(() => (budget.value.plan ? (tripPlanned.value / budget.value.plan) * 100 : 0))
const sumView = ref<'trip' | 'today'>('trip')
// headcount per day in the rail, once the trip collects answers
const railCounts = computed(() => (!props.template && usesAnswers(props.trip) ? props.trip.days.map((_, i) => {
  const c = headcount(props.trip, i)
  return `${c.in} orang${c.maybe ? ` · ${c.maybe} mungkin` : ''}`
}) : undefined))

/* keep the day rail + header pinned below the app's sticky top bar and the
 * sticky trip header. Both heights vary (the top bar grows by the safe-area
 * inset on notched phones; the trip header with content) — measure them. */
const stickyTop = ref(68 + 168)
let ro: ResizeObserver | null = null
function measureSticky() {
  const topbar = (document.querySelector('[data-topbar]') as HTMLElement | null)?.offsetHeight ?? 68
  // mobile: the trip header is static (scrolls away), so day controls pin right
  // under the app bar. desktop: the trip header is sticky, so pin below it.
  if (!window.matchMedia('(min-width: 768px)').matches) { stickyTop.value = topbar; return }
  const el = document.querySelector('[data-trip-header]') as HTMLElement | null
  // it reaches up under the top bar, so its height already includes the bar.
  // No trip header (the Rute Kelana editor in admin): pin right under the bar.
  stickyTop.value = el?.offsetHeight ?? topbar
}
onMounted(() => {
  measureSticky()
  const el = document.querySelector('[data-trip-header]')
  if (el && 'ResizeObserver' in window) { ro = new ResizeObserver(measureSticky); ro.observe(el) }
  window.addEventListener('resize', measureSticky)
})
onBeforeUnmount(() => {
  ro?.disconnect()
  window.removeEventListener('resize', measureSticky)
})

const dayIdx = computed(() => Math.min(ui.dayIdx, Math.max(0, props.trip.days.length - 1)))
const day = computed(() => props.trip.days[dayIdx.value])
// treat the legacy auto-placeholder as "no name"
const dayName = computed(() => {
  const t = day.value?.title || ''
  return t === 'Belum diberi nama' ? '' : t
})
const sortedActs = computed(() =>
  (day.value?.acts || []).slice().sort((a, b) => (a.time || '99').localeCompare(b.time || '99')),
)
// activity stops with a location, in time order — feeds the day route map
const dayPlaces = computed(() =>
  sortedActs.value
    .filter((a) => a.place?.trim())
    .map((a) => ({ label: a.title || a.place, name: a.place, placeId: a.placeId, lat: a.lat, lng: a.lng })),
)
// default start for a new activity = end of the day's last (latest) activity
const nextStart = computed(() => {
  const timed = sortedActs.value.filter((a) => a.time)
  const last = timed[timed.length - 1]
  if (!last) return ''
  return fromMin((toMin(last.time) || 0) + (last.dur || 0))
})
const dayPlanned = computed(() => (day.value?.acts || []).reduce((n, a) => n + a.cost, 0))
const daySpent = computed(
  () =>
    (day.value?.acts || []).reduce((n, a) => n + (a.paid ? (a.actual ?? a.cost) : 0), 0) +
    (props.trip.manual || []).filter((m) => m.dayIdx === dayIdx.value).reduce((n, m) => n + m.amount, 0),
)
const dayOver = computed(() => daySpent.value > dayPlanned.value && dayPlanned.value > 0)
/** the day's planned activity costs grouped by budget category */
const dayCatRows = computed(() => {
  const map = new Map<string, number>()
  for (const a of day.value?.acts || []) {
    if (!a.cost) continue
    const k = budgetCatOf(a.cat)
    map.set(k, (map.get(k) || 0) + a.cost)
  }
  return [...map.entries()]
    .map(([name, planned]) => ({ name, planned, icon: catIcon(props.trip.catIcons, name), tone: tone(name) }))
    .sort((a, b) => b.planned - a.planned)
})

/** timeline: activities with gap markers between them */
const timeline = computed(() => {
  const items: ({ type: 'act'; act: (typeof sortedActs.value)[number] } | { type: 'gap'; from: string; to: string } | { type: 'link' })[] = []
  const acts = sortedActs.value
  acts.forEach((a, i) => {
    items.push({ type: 'act', act: a })
    const next = acts[i + 1]
    if (!next) return
    const end = a.time ? (toMin(a.time) || 0) + (a.dur || 0) : null
    const start = next.time ? toMin(next.time) : null
    if (end != null && start != null && start - end >= 15) {
      items.push({ type: 'gap', from: fromMin(end), to: fromMin(start) })
    } else {
      items.push({ type: 'link' })
    }
  })
  return items
})

function selectDay(i: number) {
  ui.dayIdx = i
}
function addDay() {
  ui.dayIdx = trips.addDay(props.trip.id)
}
function setTitle(v: string) {
  trips.setDayTitle(props.trip.id, dayIdx.value, v)
}
// Rute Kelana: most stops come from Kurasi Kelana, so that is the main way to add
const kurasiOpen = ref(false)
/** create a blank activity and open the slide-over to edit it */
function addAndOpen(time = '') {
  const id = trips.addActivity(props.trip.id, dayIdx.value, {
    time, title: '', cat: 'Transport', place: '', cost: 0, dur: 60, note: '',
  })
  ui.selectActivity(id)
}
/** move a day's plan to another date (the days between shift by one); the open
 *  day stays open, wherever its plan lands */
function moveDay(from: number, to: number) {
  if (to < 0 || to >= props.trip.days.length || to === from) return
  const open = dayIdx.value
  trips.moveDay(props.trip.id, from, to)
  if (open === from) ui.dayIdx = to
  else if (from < open && to >= open) ui.dayIdx = open - 1
  else if (from > open && to <= open) ui.dayIdx = open + 1
}
/** delete the current day — confirm only when it already has activities */
async function removeCurrentDay() {
  if (props.trip.days.length <= 1) return
  const d = day.value
  const n = d?.acts.length || 0
  if (n > 0) {
    const ok = await confirm({
      title: t('confirm.delDayTitle'),
      message: t('confirm.delDayMsg', { day: d?.long || d?.date || '', n }),
      confirmLabel: t('confirm.delDayCta'),
      danger: true,
    })
    if (!ok) return
  }
  const idx = dayIdx.value
  trips.removeDay(props.trip.id, idx)
  ui.dayIdx = Math.min(idx, props.trip.days.length - 1)
  flash('Hari dihapus')
}
</script>

<template>
  <div class="flex flex-wrap gap-5">
    <DaysRail :days="trip.days" :selected="dayIdx" :counts="railCounts" :sticky-top="stickyTop" @select="selectDay" @add="addDay" @move="moveDay" />

    <div class="flex-1 min-w-0 flex flex-col gap-3">
      <!-- pinned on laptops in a trip; on phones only the slim day button stays pinned (DaysRail);
           not pinned in the Rute Kelana editor, which has no trip header to sit under -->
      <div :class="template ? '' : 'md:sticky'" class="z-20 bg-[var(--sheet,#FBFAF5)] -mx-1 px-1 pt-1 pb-[10px] flex items-center justify-between gap-3 flex-wrap border-b border-transparent" :style="{ top: stickyTop + 'px' }">
        <div class="min-w-0">
          <div class="font-display text-[24px] font-600">{{ day?.long }}</div>
          <input
            :value="dayName"
            placeholder="Beri nama hari (opsional)"
            class="mt-[3px] text-[14px] font-600 text-ink-2 bg-transparent border-b border-transparent hover:border-sand-line focus:border-teal-600 outline-none w-full max-w-[300px] placeholder:font-500 placeholder:text-muted"
            @input="setTitle(($event.target as HTMLInputElement).value)"
          >
          <div class="text-[14px] text-muted mt-[2px]">
            {{ (day?.acts.length || 0) }} aktivitas
          </div>
        </div>
        <div class="flex items-center gap-2 shrink min-w-0 justify-end flex-wrap">
          <!-- today's money at a glance, kept visible while the list scrolls -->
          <div
            v-if="dayPlanned > 0 || daySpent > 0"
            class="flex items-baseline gap-[6px] rounded-pill bg-white border border-sand-line px-[11px] py-[7px] min-w-0"
            title="Biaya hari ini"
          >
            <i class="i-lucide-wallet text-[14px] shrink-0 self-center" :class="dayOver ? 'text-warn-fg' : 'text-teal-700'" />
            <span class="money text-[14px] font-700" :class="dayOver ? 'text-warn-fg' : 'text-ink'">{{ rp(daySpent) }}</span>
            <span class="money text-[12px] text-muted">/ {{ rp(dayPlanned) }}</span>
          </div>
          <button
            v-if="trip.days.length > 1"
            class="w-[38px] h-[38px] shrink-0 rounded-full border border-sand-line2 text-muted hover:text-warn-fg hover:border-warn-fg flex items-center justify-center transition-colors"
            title="Hapus hari ini"
            aria-label="Hapus hari ini"
            @click="removeCurrentDay"
          >
            <i class="i-lucide-trash-2 text-[16px]" />
          </button>
        </div>
      </div>

      <!-- Rute Kelana: the day's story, shown under the day on the route's story page -->
      <label v-if="template && day" class="bg-teal-100/60 rounded-card p-[14px_16px] flex flex-col gap-[6px]">
        <span class="text-[12px] text-teal-700 font-600 flex items-center gap-[6px]"><i class="i-lucide-book-open text-[14px]" aria-hidden="true" /> Cerita hari ini</span>
        <textarea
          :value="day.story || ''"
          rows="2"
          placeholder="Kenapa hari ini disusun begini? mis. Sengaja santai setelah perjalanan panjang: pagi ke air terjun sebelum panas, sore istirahat."
          class="field resize-none bg-white"
          @input="trips.setDayStory(trip.id, dayIdx, ($event.target as HTMLTextAreaElement).value)"
        />
      </label>

      <DaysPresence v-if="!template && trip.members.length > 1" :trip="trip" :day-idx="dayIdx" />

      <template v-if="sortedActs.length">
        <div class="flex flex-col gap-2">
          <template v-for="(it, i) in timeline" :key="i">
            <DaysActivityRow
              v-if="it.type === 'act'"
              :act="it.act"
              :trip="trip"
              :day-idx="dayIdx"
              :trip-id="trip.id"
              :people="trip.people"
              :selected="ui.activityId === it.act.id"
              :template="template"
            />
            <!-- connector -->
            <div v-else-if="it.type === 'link'" class="ml-[26px] h-[10px] w-0 border-l-2 border-sand-line" />
            <!-- empty time-gap -->
            <button
              v-else
              class="ml-[10px] flex items-center gap-3 text-left group"
              @click="addAndOpen(it.from)"
            >
              <span class="w-[32px] border-l-2 border-dashed border-sand-line3 h-[34px]" />
              <span class="flex items-center gap-2 rounded-field border border-dashed border-sand-line3 px-[13px] py-[9px] text-[12px] text-muted group-hover:border-teal-600 group-hover:text-teal-700 transition-colors">
                <span class="money">{{ it.from }}–{{ it.to }}</span> waktu kosong
                <span class="font-600 text-teal-600 group-hover:text-teal-700">Isi</span>
              </span>
            </button>
          </template>
          <!-- add right where the day's plan ends -->
          <div class="ml-[26px] h-[10px] w-0 border-l-2 border-dashed border-sand-line3" aria-hidden="true" />
          <div class="flex gap-2 flex-wrap">
            <button type="button" class="add-act flex-1" @click="addAndOpen(nextStart)">
              <span class="add-act-ico"><i class="i-lucide-plus text-[18px]" aria-hidden="true" /></span>
              <span class="text-left">
                <span class="block text-[14px] font-700">{{ template ? 'Tambah manual' : 'Tambah aktivitas' }}</span>
                <span v-if="nextStart" class="block money text-[12px] text-muted font-500">mulai {{ nextStart }}</span>
              </span>
            </button>
            <button v-if="template" type="button" class="add-act flex-1" @click="kurasiOpen = true">
              <span class="add-act-ico"><i class="i-lucide-library text-[17px]" aria-hidden="true" /></span>
              <span class="text-[14px] font-700">Dari Kurasi</span>
            </button>
          </div>
        </div>
      </template>
      <DaysEmpty v-else :kurasi="template" @add="addAndOpen(nextStart)" @kurasi="kurasiOpen = true" />
      <DaysKurasiPicker v-if="template" v-model:open="kurasiOpen" :trip="trip" :day-idx="dayIdx" :start-time="nextStart" />
    </div>

    <div v-if="!template" class="days-side w-full lg:w-[300px] lg:shrink-0 flex flex-col gap-4">
      <div class="flat flex flex-col gap-3">
        <div class="flex items-center justify-between gap-2 flex-wrap">
          <div class="font-display text-[16px] font-600">Ringkasan anggaran</div>
          <div class="flex items-center gap-[2px] bg-sand-100 rounded-pill p-[3px] text-[12px] font-700 shrink-0">
            <button class="rounded-pill px-[11px] py-[5px] transition-colors" :class="sumView === 'today' ? 'bg-white text-ink shadow-[0_1px_3px_rgba(16,38,43,.14)]' : 'text-muted'" @click="sumView = 'today'">Harian</button>
            <button class="rounded-pill px-[11px] py-[5px] transition-colors" :class="sumView === 'trip' ? 'bg-teal-600 text-white' : 'text-muted'" @click="sumView = 'trip'">Total trip</button>
          </div>
        </div>

        <!-- TOTAL TRIP -->
        <template v-if="sumView === 'trip'">
          <div class="grid grid-cols-3 gap-2">
            <div><div class="text-[12px] text-muted">Direncanakan</div><div class="money text-[14px] font-700" :class="tripPlanOver ? 'text-warn-fg' : ''">{{ shortRp(tripPlanned) }}</div></div>
            <div><div class="text-[12px] text-muted">Anggaran</div><div class="money text-[14px] font-700">{{ shortRp(budget.plan) }}</div></div>
            <div><div class="text-[12px] text-muted">{{ tripPlanOver ? 'Lewat' : 'Sisa' }}</div><div class="money text-[14px] font-700" :class="tripPlanOver ? 'text-warn-fg' : 'text-teal-700'">{{ shortRp(Math.abs(budget.plan - tripPlanned)) }}</div></div>
          </div>
          <div v-if="budget.plan">
            <CoreBar :pct="tripPlanPct" :over="tripPlanOver" />
            <div class="text-[12px] text-muted mt-1 text-right money">{{ Math.round(tripPlanPct) }}% dari anggaran</div>
          </div>

          <div v-if="catPlans.length" class="flex flex-col gap-[10px] pt-1">
            <div class="text-[14px] text-muted">Rencana per kategori</div>
            <div v-for="c in catPlans" :key="c.name" class="flex items-start gap-2">
              <span class="w-[22px] h-[22px] rounded-[7px] flex items-center justify-center shrink-0" :style="{ background: tone(c.name)[0], color: tone(c.name)[1] }"><i :class="catIcon(trip.catIcons, c.name)" class="text-[12px]" /></span>
              <div class="flex-1 min-w-0">
                <div class="flex items-center justify-between gap-2">
                  <span class="text-[12px] text-ink-2 truncate">{{ catLabel(c.name) }}</span>
                  <span class="money text-[12px] font-600 shrink-0">{{ rp(c.planned) }}</span>
                </div>
                <div v-if="c.alloc" class="h-[5px] rounded-pill bg-sand-100 mt-[3px] overflow-hidden"><div class="h-full rounded-pill" :style="{ width: c.pct + '%', background: c.barColor }" /></div>
                <div class="flex items-center justify-between gap-2 mt-[3px] text-[12px] leading-tight">
                  <span class="text-muted"><template v-if="c.alloc">dari <span class="money">{{ rp(c.alloc) }}</span></template></span>
                  <span class="font-600 shrink-0" :class="c.over || !c.alloc ? 'text-warn-fg' : 'text-teal-700'">{{ c.leftCopy }}</span>
                </div>
              </div>
            </div>
          </div>

          <div class="border-t border-sand-100 pt-3 mt-1">
            <div class="flex items-center justify-between gap-2">
              <span class="text-[12px] font-700 truncate">{{ day?.long }}<span v-if="dayName" class="text-muted font-500"> · {{ dayName }}</span></span>
              <button class="text-[12px] font-600 text-teal-600 hover:text-teal-700 flex items-center gap-1 shrink-0" @click="sumView = 'today'">Lihat detail harian <i class="i-lucide-arrow-right text-[14px]" /></button>
            </div>
            <div class="flex items-baseline justify-between mt-2">
              <span class="text-[12px] text-muted">Biaya hari ini</span>
              <span class="money text-[14px] font-600">{{ rp(dayPlanned) }}</span>
            </div>
          </div>
        </template>

        <!-- HARI INI -->
        <template v-else>
          <div class="flex items-baseline justify-between">
            <span class="text-[14px] text-muted">Biaya hari ini</span>
            <span class="money text-[20px] font-600">{{ rp(dayPlanned) }}</span>
          </div>
          <div v-if="dayCatRows.length" class="border-t border-sand-100 pt-2 flex flex-col">
            <div v-for="c in dayCatRows" :key="c.name" class="flex items-center gap-2 py-[5px]">
              <span class="w-[22px] h-[22px] rounded-[7px] flex items-center justify-center shrink-0" :style="{ background: c.tone[0], color: c.tone[1] }"><i :class="c.icon" class="text-[12px]" /></span>
              <span class="text-[12px] text-ink-2 flex-1 truncate">{{ catLabel(c.name) }}</span>
              <span class="money text-[12px] font-600">{{ rp(c.planned) }}</span>
            </div>
          </div>
          <div v-else class="text-[12px] text-muted">Belum ada biaya di hari ini</div>
        </template>
      </div>

      <MapsPanel
        heading="Peta hari ini"
        :stops="dayPlaces"
        :single="{ name: trip.place, placeId: trip.placeId }"
        :context="trip.place"
      />

      <DaysOutfitCard :trip="trip" :day-idx="dayIdx" />
    </div>
  </div>
</template>

<style scoped>
.add-act { display: flex; align-items: center; gap: 12px; min-height: 58px; padding: 10px 14px; border-radius: 16px; border: 1.5px dashed #D9D1BE; color: #0E6E76; background: transparent; transition: border-color .15s, background .15s; }
.add-act:hover { border-color: #0E6E76; background: #F4FAF9; }
.add-act:focus-visible { outline: 2px solid #0E6E76; outline-offset: 2px; }
.add-act-ico { width: 36px; height: 36px; flex-shrink: 0; border-radius: 11px; display: flex; align-items: center; justify-content: center; background: #DEEEEC; }
</style>
