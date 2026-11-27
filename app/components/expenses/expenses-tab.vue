<script setup lang="ts">
import type { Activity, ExpenseLine, ManualExpense, Trip } from '~/types/domain'
import { CATEGORIES } from '~/types/domain'
import { rp, shortRp, initials, addDays, DOW_LONG, MON_LONG } from '~/utils/format'
import { BAR_NEAR, BAR_OK, BAR_OVER, iconFor, catLabel, budgetCatOf } from '~/utils/categories'
import { budgetSummary, catColors, expenseLines, tripTiming } from '~/utils/derive'

const props = defineProps<{ trip: Trip }>()
const trips = useTripsStore()
const route = useRoute()
const router = useRouter()
const { flash } = useToast()
const { confirm } = useConfirm()
const { t } = useI18n()

type Mode = 'day' | 'cat' | 'person'
const MODES: { v: Mode, k: string }[] = [
  { v: 'day', k: 'modeDay' },
  { v: 'cat', k: 'modeCat' },
  { v: 'person', k: 'modePerson' },
]
const mode = ref<Mode>('day')
const allIds = computed(() => props.trip.members.map((m) => m.id))

const lines = computed(() => expenseLines(props.trip))
const spentTotal = computed(() => lines.value.reduce((n, l) => n + l.amount, 0))
const colors = computed(() => catColors(props.trip))
interface ExpenseGroup { key: string; label: string; sub: string; total: number; plan: number; items: ExpenseLine[] }

// categories you can log into: the active version's (custom ones included), else the defaults
const catOptions = computed(() => {
  const keys = Object.keys(budgetSummary(props.trip).alloc)
  return (keys.length ? keys : [...CATEGORIES]).map((c) => ({ value: c, label: catLabel(c) }))
})

/* ---- planned activity costs not yet recorded as spent (opt-in from here) ---- */
const unpaidPlanned = computed(() => {
  const out: { id: string; title: string; cat: string; amount: number; dayLabel: string }[] = []
  props.trip.days.forEach((d) =>
    d.acts.forEach((a) => {
      if (a.cost > 0 && !a.paid) out.push({ id: a.id, title: a.title, cat: budgetCatOf(a.cat), amount: a.cost, dayLabel: d.date })
    }),
  )
  return out
})
// popup listing the planned costs; a row can expand to record a different amount
const planOpen = ref(false)
const plannedTotal = computed(() => unpaidPlanned.value.reduce((n, a) => n + a.amount, 0))
const recordId = ref<string | null>(null)
const recordAmount = ref(0)
const recordTarget = computed(() => unpaidPlanned.value.find((a) => a.id === recordId.value) ?? null)
const recordDelta = computed(() => recordAmount.value - (recordTarget.value?.amount ?? 0))
function openRecord(a: { id: string; amount: number }) {
  recordId.value = recordId.value === a.id ? null : a.id
  recordAmount.value = a.amount
}
function confirmRecord() {
  const target = recordTarget.value
  if (!target || recordAmount.value <= 0) return
  trips.setActivityField(props.trip.id, target.id, 'actual', recordDelta.value === 0 ? undefined : recordAmount.value)
  trips.setActivityField(props.trip.id, target.id, 'paid', true)
  recordId.value = null
  flash(t('app.expenses.recorded'))
}
watch(planOpen, (v) => { if (!v) recordId.value = null })
// nothing left to record: the entry point disappears, so close the popup too
watch(() => unpaidPlanned.value.length, (n) => { if (!n) planOpen.value = false })
function record(id: string) {
  trips.setActivityField(props.trip.id, id, 'actual', undefined)
  trips.setActivityField(props.trip.id, id, 'paid', true)
  flash(t('app.expenses.recorded'))
}
/** "+200rb" / "−50rb" */
const signed = (n: number) => (n > 0 ? '+' : '−') + shortRp(Math.abs(n))

/* ---- groups ---- */
// full "Jumat, 14 Oktober 2026" for a day index (falls back to the stored long label)
function dayDateFull(i: number): string {
  if (props.trip.startIso) {
    const d = addDays(props.trip.startIso, i)
    return `${DOW_LONG[d.getDay()]}, ${d.getDate()} ${MON_LONG[d.getMonth()]} ${d.getFullYear()}`
  }
  return props.trip.days[i]?.long || ''
}
// a day's plan is every activity cost that day, recorded or not
function dayPlan(i: number): number {
  return (props.trip.days[i]?.acts || []).reduce((n, a) => n + (a.cost || 0), 0)
}
const byDay = computed(() => {
  const map: Record<number, ExpenseGroup & { dayIdx: number }> = {}
  for (const l of lines.value) {
    const g = (map[l.dayIdx] ||= { key: 'd' + l.dayIdx, dayIdx: l.dayIdx, label: t('app.expenses.dayN', { n: l.dayIdx + 1 }), sub: dayDateFull(l.dayIdx), total: 0, plan: dayPlan(l.dayIdx), items: [] })
    g.total += l.amount
    g.items.push(l)
  }
  return Object.values(map).sort((a, b) => a.dayIdx - b.dayIdx)
})
// group by category, compared against the active budget's allocation
const byCat = computed(() => {
  const { alloc } = budgetSummary(props.trip)
  const map: Record<string, ExpenseGroup> = {}
  for (const l of lines.value) {
    const g = (map[l.cat] ||= { key: l.cat, label: catLabel(l.cat), sub: '', total: 0, plan: alloc[l.cat] || 0, items: [] })
    g.total += l.amount
    g.items.push(l)
  }
  return Object.values(map)
    .map((g) => ({ ...g, sub: t('app.expenses.count', { n: g.items.length }, g.items.length) }))
    .sort((a, b) => b.total - a.total)
})
const groups = computed(() => (mode.value === 'cat' ? byCat.value : byDay.value))
function barColor(g: ExpenseGroup): string {
  const pct = (g.total / g.plan) * 100
  return pct > 100 ? BAR_OVER : pct >= 80 ? BAR_NEAR : BAR_OK
}
// verdict against the plan; a group without a plan has no verdict
function verdict(g: ExpenseGroup): { copy: string, over: boolean } | null {
  if (!g.plan) return null
  if (g.total > g.plan) return { copy: t('app.expenses.over', { amount: shortRp(g.total - g.plan) }), over: true }
  if (g.total < g.plan) return { copy: t('app.expenses.left', { amount: shortRp(g.plan - g.total) }), over: false }
  return { copy: t('app.expenses.exact'), over: false }
}
// accordion: groups start collapsed so the page stays a scannable summary
const openGroups = ref(new Set<string>())
function toggleGroup(key: string) {
  if (!openGroups.value.delete(key)) openGroups.value.add(key)
}

/* ---- per person: only what has been recorded, so the shares add up to the total.
   A recorded activity is split across its participants; a manual expense across everyone. ---- */
const actById = computed(() => {
  const m: Record<string, Activity> = {}
  for (const d of props.trip.days) for (const a of d.acts) m[a.id] = a
  return m
})
const byPerson = computed(() => {
  const ids = allIds.value
  if (!ids.length) return []
  const totals: Record<string, number> = Object.fromEntries(ids.map((id) => [id, 0]))
  for (const l of lines.value) {
    const parts = l.derived ? (actById.value[l.id]?.participants || []).filter((id) => id in totals) : []
    const who = parts.length ? parts : ids
    for (const id of who) totals[id]! += l.amount / who.length
  }
  return props.trip.members
    .map((m) => ({ member: m, total: totals[m.id] || 0 }))
    .sort((a, b) => b.total - a.total)
})
const sharePct = (n: number) => (spentTotal.value ? Math.round((n / spentTotal.value) * 100) : 0)

/* ---- edit manual entry ---- */
const editing = ref<ManualExpense | null>(null)
const editOpen = computed({ get: () => !!editing.value, set: (v) => { if (!v) editing.value = null } })
const editAmount = ref(0)
const editError = ref(false)
// an older expense may sit in a category this version no longer has; keep it pickable
const editCatOptions = computed(() => {
  const c = editing.value?.cat
  return c && !catOptions.value.some((o) => o.value === c) ? [...catOptions.value, { value: c, label: catLabel(c) }] : catOptions.value
})
function openEdit(l: ExpenseLine) {
  const m = props.trip.manual.find((x) => x.id === l.id)
  if (!m) return
  editing.value = { ...m }
  editAmount.value = m.amount
  editError.value = false
}
function saveEdit() {
  if (!editing.value) return
  if (editAmount.value <= 0) { editError.value = true; return }
  trips.updateManual(props.trip.id, editing.value.id, {
    title: editing.value.title.trim() || catLabel(editing.value.cat),
    cat: editing.value.cat,
    dayIdx: editing.value.dayIdx,
    amount: editAmount.value,
    note: editing.value.note,
  })
  editing.value = null
  flash(t('app.expenses.updated'))
}
/* ---- edit a recorded planned activity: only the actual changes, never the plan ---- */
const actualLine = ref<ExpenseLine | null>(null)
const actualOpen = computed({ get: () => !!actualLine.value, set: (v) => { if (!v) actualLine.value = null } })
const actualAmount = ref(0)
const actualDelta = computed(() => actualAmount.value - (actualLine.value?.planned ?? 0))
function openActual(l: ExpenseLine) {
  actualLine.value = l
  actualAmount.value = l.amount
}
function saveActual() {
  const l = actualLine.value
  if (!l || actualAmount.value <= 0) return
  trips.setActivityField(props.trip.id, l.id, 'actual', actualDelta.value === 0 ? undefined : actualAmount.value)
  actualLine.value = null
  flash(t('app.expenses.updated'))
}
async function removeLine(line: ExpenseLine) {
  const ok = await confirm({
    title: t('confirm.delExpTitle'),
    message: t(line.derived ? 'confirm.delPlannedExpMsg' : 'confirm.delExpMsg', { title: line.title, amount: rp(line.amount) }),
    confirmLabel: t('confirm.delExpCta'),
    danger: true,
  })
  if (!ok) return
  if (line.derived) {
    // the activity stays: it just goes back to the not-yet-recorded list
    trips.setActivityField(props.trip.id, line.id, 'paid', false)
    trips.setActivityField(props.trip.id, line.id, 'actual', undefined)
    flash(t('app.expenses.unrecorded'))
  } else {
    trips.deleteManual(props.trip.id, line.id)
    flash(t('app.expenses.deleted'))
  }
}

/* ---- pete-pete split / settle-up — embedded inside jalan (no leaving the app) ---- */
const pete = usePetePete()
const splitOpen = ref(false)
const splitUrl = computed(() => (props.trip.splitBillId ? pete.billUrl(props.trip.splitBillId) : ''))
async function bagiRata() {
  try {
    const isNew = !props.trip.splitBillId
    // create the bill on first use; either way reconcile the latest spending
    const res = await pete.sync(props.trip)
    if (!res) return
    // persist the id (it may differ if the bill was recreated in pete-pete)
    if (res.id !== props.trip.splitBillId) trips.setSplitBill(props.trip.id, res.id)
    trips.setSplitMap(props.trip.id, res.map)
    flash(isNew ? t('app.expenses.splitCreated') : t('app.expenses.splitSynced'))
    splitOpen.value = true
  } catch {
    flash(t('app.expenses.splitFailed'))
  }
}
async function newSplit() {
  const ok = await confirm({
    title: t('confirm.newSplitTitle'),
    message: t('confirm.newSplitMsg'),
    confirmLabel: t('confirm.newSplitCta'),
  })
  if (!ok) return
  trips.setSplitBill(props.trip.id, '')
  bagiRata()
}

/* ---- log form (in a popup) ---- */
const logOpen = ref(false)
const amount = ref(0)
const amountError = ref(false)
const cat = ref<string>('Makan & minum')
const dayIdx = ref('0')
const note = ref('')
const dayOptions = computed(() => props.trip.days.map((d, i) => ({ value: String(i), label: d.date })))
// opening the form starts on today's day while the trip is on, and a category that exists
watch(logOpen, (o) => {
  if (!o) return
  amountError.value = false
  const today = tripTiming(props.trip).todayIdx
  if (today != null) dayIdx.value = String(today)
  if (!catOptions.value.some((c) => c.value === cat.value)) cat.value = catOptions.value[0]?.value || 'Lain'
})
watch(amount, (v) => { if (v > 0) amountError.value = false })
function log() {
  if (amount.value <= 0) { amountError.value = true; return }
  trips.addManual(props.trip.id, { title: note.value.trim() || catLabel(cat.value), cat: cat.value, dayIdx: parseInt(dayIdx.value, 10), amount: amount.value, note: note.value.trim() })
  amount.value = 0
  note.value = ''
  logOpen.value = false
  flash(t('app.expenses.logged'))
}
// "Catat pengeluaran" elsewhere links here with ?log=1 and lands straight in the form
// (also when already on this tab, so it watches the query instead of running once)
onMounted(() => {
  watch(() => route.query.log, (v) => {
    if (v == null) return
    logOpen.value = true
    const { log: _drop, ...rest } = route.query
    router.replace({ query: rest })
  }, { immediate: true })
})
</script>

<template>
  <div class="flex flex-wrap gap-5">
    <div class="flex-1 min-w-0 flex flex-col gap-4">
      <div class="flex items-center justify-between gap-3">
        <h2 class="font-display text-[24px] font-600">{{ $t('app.expenses.title') }}</h2>
        <CoreButton variant="primary" class="!min-h-11 !px-4 !py-2 !text-[14px]" @click="logOpen = true">
          <i class="i-lucide-plus" aria-hidden="true" /> {{ $t('app.expenses.log') }}
        </CoreButton>
      </div>
      <!-- view -->
      <div class="flex items-center gap-2 flex-wrap" role="group" :aria-label="$t('app.expenses.show')">
        <span class="text-[13px] text-muted mr-1" aria-hidden="true">{{ $t('app.expenses.show') }}</span>
        <button
          v-for="m in MODES"
          :key="m.v"
          type="button"
          :class="mode === m.v ? 'chip-active' : 'chip-idle'"
          class="min-h-10 !px-3 !py-2"
          :aria-pressed="mode === m.v"
          @click="mode = m.v"
        >
          {{ $t('app.expenses.' + m.k) }}
        </button>
      </div>

      <!-- planned costs waiting to be recorded as spent: the list lives in a popup -->
      <button
        v-if="unpaidPlanned.length"
        type="button"
        class="card border-dashed px-4 py-3 flex items-center gap-3 text-left transition-colors hover:border-teal-600"
        @click="planOpen = true"
      >
        <i class="i-lucide-clock text-ink-2 text-[18px] shrink-0" aria-hidden="true" />
        <span class="flex-1 min-w-0">
          <span class="block text-[14px] font-600 leading-tight">{{ $t('app.expenses.unpaid', { n: unpaidPlanned.length }, unpaidPlanned.length) }}</span>
          <span class="block money text-[13px] text-muted mt-1">{{ rp(plannedTotal) }}</span>
        </span>
        <span class="rounded-pill bg-teal-100 text-teal-700 px-3 py-[6px] text-[13px] font-600 shrink-0" aria-hidden="true">{{ $t('app.expenses.recordCta') }}</span>
      </button>

      <!-- by person -->
      <div v-if="mode === 'person'" class="card px-5 py-1">
        <div v-for="p in byPerson" :key="p.member.id" class="flex items-center gap-3 py-3 border-b border-sand-line last:border-0">
          <span class="w-9 h-9 rounded-full bg-sand-100 text-ink-2 flex items-center justify-center text-[12px] font-600 shrink-0" aria-hidden="true">{{ initials(p.member.name) }}</span>
          <div class="flex-1 min-w-0">
            <div class="text-[14px] font-600 truncate">{{ p.member.name }}</div>
            <div class="text-[13px] text-muted money">{{ $t('app.expenses.share', { pct: sharePct(p.total) }) }}</div>
          </div>
          <div class="money text-[14px] font-600">{{ rp(p.total) }}</div>
        </div>
        <p v-if="!byPerson.length" class="text-[14px] text-muted py-4">{{ $t('app.expenses.noMembers') }}</p>
      </div>

      <!-- by day / category -->
      <template v-else>
        <section v-for="(g, gi) in groups" :key="g.key" class="card overflow-hidden" :aria-label="g.label">
          <button
            type="button"
            class="w-full flex flex-col gap-2 px-4 py-4 md:px-5 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-600"
            :aria-expanded="openGroups.has(g.key)"
            :aria-controls="'grp-' + gi"
            @click="toggleGroup(g.key)"
          >
            <span class="w-full flex items-center gap-2">
              <span v-if="mode === 'cat'" class="w-2 h-2 rounded-full shrink-0" :style="{ background: colors[g.key] }" aria-hidden="true" />
              <span class="flex-1 min-w-0">
                <span class="block text-[14px] font-600 leading-tight truncate">{{ g.label }}</span>
                <span class="block text-[13px] text-muted leading-tight truncate mt-1">{{ g.sub }}</span>
              </span>
              <span class="money text-[14px] font-600 shrink-0">{{ rp(g.total) }}</span>
              <i class="i-lucide-chevron-down text-[16px] text-muted shrink-0 transition-transform duration-200 motion-reduce:transition-none" :class="openGroups.has(g.key) ? 'rotate-180' : ''" aria-hidden="true" />
            </span>
            <!-- progress against the day's plan / the category's allocation -->
            <span v-if="g.plan" class="block w-full h-[6px] rounded-full bg-sand-100 overflow-hidden" aria-hidden="true">
              <span class="block h-full rounded-full" :style="{ width: Math.min(100, (g.total / g.plan) * 100) + '%', background: barColor(g) }" />
            </span>
            <span class="w-full flex items-center justify-between gap-2 text-[12px] leading-none money">
              <template v-if="verdict(g)">
                <span class="font-600" :class="verdict(g)!.over ? 'text-warn-fg' : 'text-teal-700'">{{ verdict(g)!.copy }}</span>
                <span class="text-muted">{{ $t('app.expenses.of', { amount: rp(g.plan) }) }}</span>
              </template>
              <span v-else class="text-muted">{{ mode === 'cat' ? $t('app.expenses.noBudget') : $t('app.expenses.noPlan') }}</span>
            </span>
          </button>
          <ul v-if="openGroups.has(g.key)" :id="'grp-' + gi" class="px-4 md:px-5 pb-2 border-t border-sand-line">
            <li v-for="l in g.items" :key="l.id" class="flex items-center gap-3 py-2 border-b border-sand-line last:border-0">
              <i :class="iconFor(l.cat)" class="text-[16px] text-muted shrink-0" aria-hidden="true" />
              <div class="flex-1 min-w-0">
                <div class="text-[14px] font-600 truncate">{{ l.title }}</div>
                <div class="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0 mt-1 text-[12px] text-muted">
                  <span>{{ mode === 'cat' ? trip.days[l.dayIdx]?.date : catLabel(l.cat) }}</span>
                  <span v-if="l.derived">· {{ $t('app.expenses.planned') }}</span>
                </div>
              </div>
              <div class="flex flex-col items-end shrink-0">
                <div class="money text-[14px] font-600">{{ rp(l.amount) }}</div>
                <!-- actual differs from the planned activity cost: show the plan and the gap -->
                <div v-if="l.planned != null && l.amount !== l.planned" class="money text-[12px] mt-1">
                  <span class="text-muted">{{ $t('app.expenses.plannedWas', { amount: shortRp(l.planned) }) }}</span>
                  <span class="font-600 ml-1" :class="l.amount > l.planned ? 'text-warn-fg' : 'text-teal-700'">{{ signed(l.amount - l.planned) }}</span>
                </div>
              </div>
              <div class="flex items-center shrink-0">
                <button
                  type="button"
                  class="w-11 h-11 flex items-center justify-center rounded-full text-muted transition-colors hover:text-teal-700 hover:bg-teal-100"
                  :aria-label="$t('app.expenses.edit', { title: l.title })"
                  @click="l.derived ? openActual(l) : openEdit(l)"
                >
                  <i class="i-lucide-pencil text-[16px]" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  class="w-11 h-11 flex items-center justify-center rounded-full text-muted transition-colors hover:text-warn-fg hover:bg-warn-bg"
                  :aria-label="$t('app.expenses.del', { title: l.title })"
                  @click="removeLine(l)"
                >
                  <i class="i-lucide-trash-2 text-[16px]" aria-hidden="true" />
                </button>
              </div>
            </li>
          </ul>
        </section>
      </template>

      <div v-if="!lines.length && mode !== 'person'" class="card p-8 flex flex-col items-center gap-3 text-center">
        <p class="text-[14px] text-muted">{{ $t('app.expenses.empty') }}</p>
        <CoreButton variant="ghost" class="!min-h-11 !px-4 !py-2 !text-[14px]" @click="logOpen = true">{{ $t('app.expenses.emptyCta') }}</CoreButton>
      </div>
    </div>

    <div class="w-full lg:w-[340px] lg:shrink-0 flex flex-col gap-4">
      <div class="card p-5 text-[13px] text-ink-2 leading-[1.5]">
        <h3 class="text-[14px] font-600 text-ink mb-1">{{ $t('app.expenses.howTitle') }}</h3>
        <p>{{ $t('app.expenses.how') }}</p>
      </div>

      <!-- pete-pete handoff -->
      <div v-if="pete.enabled.value" class="card p-5">
        <div class="flex items-center gap-2">
          <i class="i-lucide-split text-ink-2 text-[16px]" aria-hidden="true" />
          <h3 class="font-display text-[16px] font-600">{{ $t('app.expenses.splitTitle') }}</h3>
        </div>
        <p class="text-[13px] text-ink-2 leading-[1.5] mt-1">{{ $t('app.expenses.splitBody') }}</p>
        <template v-if="trip.splitBillId">
          <CoreButton variant="teal" block class="mt-3" @click="splitOpen = true">
            <i class="i-lucide-split text-[16px]" aria-hidden="true" /> {{ $t('app.expenses.openSplit') }}
          </CoreButton>
          <button type="button" class="w-full min-h-11 text-[13px] font-600 text-muted mt-1 transition-colors hover:text-teal-700 disabled:opacity-50" :disabled="pete.busy.value" @click="newSplit">{{ $t('app.expenses.newSplit') }}</button>
        </template>
        <CoreButton v-else variant="ghost" block class="mt-3" :disabled="pete.busy.value" @click="bagiRata">
          {{ pete.busy.value ? $t('app.expenses.preparing') : $t('app.expenses.splitCta') }}
        </CoreButton>
      </div>
    </div>

    <ExpensesSplitEmbed v-model:open="splitOpen" :url="splitUrl" />

    <!-- planned costs: record as planned, or expand a row for a different amount -->
    <CoreDialog v-model:open="planOpen" side="center" :width="520" :title="$t('app.expenses.planTitle')">
      <p class="text-[13px] text-muted mb-1">{{ $t('app.expenses.planHint') }}</p>
      <ul>
        <li v-for="a in unpaidPlanned" :key="a.id" class="py-2 border-b border-sand-line last:border-0">
          <div class="flex items-center gap-3">
            <i :class="iconFor(a.cat)" class="text-[16px] text-muted shrink-0" aria-hidden="true" />
            <div class="flex-1 min-w-0">
              <div class="text-[14px] font-600 truncate">{{ a.title }}</div>
              <div class="text-[12px] text-muted truncate">{{ a.dayLabel }} · <span class="money">{{ rp(a.amount) }}</span></div>
            </div>
            <button
              type="button"
              class="w-11 h-11 rounded-full text-muted flex items-center justify-center shrink-0 transition-colors hover:text-teal-700 hover:bg-teal-100"
              :aria-label="$t('app.expenses.recordOther', { title: a.title })"
              :aria-expanded="recordId === a.id"
              @click="openRecord(a)"
            >
              <i class="i-lucide-pencil text-[16px]" aria-hidden="true" />
            </button>
            <button
              type="button"
              class="min-h-10 rounded-pill bg-teal-100 text-teal-700 px-4 text-[13px] font-600 shrink-0 transition-colors hover:bg-teal-deep"
              :aria-label="$t('app.expenses.recordOne', { title: a.title })"
              @click="record(a.id)"
            >
              {{ $t('app.expenses.recordCta') }}
            </button>
          </div>
          <div v-if="recordId === a.id" class="mt-3 flex flex-col gap-2">
            <label class="flex flex-col gap-2"><span class="text-[13px] font-600 text-ink-2">{{ $t('app.expenses.actual') }}</span><CoreMoneyInput :model-value="recordAmount" @update:model-value="recordAmount = $event" @keydown.enter="confirmRecord" /></label>
            <div class="flex items-center justify-between gap-2">
              <span v-if="recordDelta !== 0" class="text-[13px] font-600 money" :class="recordDelta > 0 ? 'text-warn-fg' : 'text-teal-700'">
                {{ $t('app.expenses.fromPlan', { delta: signed(recordDelta) }) }}
              </span>
              <CoreButton variant="primary" class="ml-auto !min-h-10 !px-4 !py-2 !text-[14px]" :disabled="recordAmount <= 0" @click="confirmRecord">{{ $t('app.expenses.save') }}</CoreButton>
            </div>
          </div>
        </li>
      </ul>
    </CoreDialog>

    <!-- edit the amount recorded for a planned activity -->
    <CoreDialog v-if="actualLine" v-model:open="actualOpen" side="center" :width="420" :title="$t('app.expenses.editTitle')">
      <div class="flex flex-col gap-3">
        <div class="text-[14px] font-600">{{ actualLine.title }}</div>
        <label class="flex flex-col gap-2"><span class="text-[13px] font-600 text-ink-2">{{ $t('app.expenses.actual') }}</span><CoreMoneyInput :model-value="actualAmount" @update:model-value="actualAmount = $event" @keydown.enter="saveActual" /></label>
        <div class="flex items-center gap-2 text-[13px] money">
          <span class="text-muted">{{ $t('app.expenses.plan', { amount: rp(actualLine.planned ?? 0) }) }}</span>
          <span v-if="actualDelta !== 0" class="font-600" :class="actualDelta > 0 ? 'text-warn-fg' : 'text-teal-700'">{{ signed(actualDelta) }}</span>
        </div>
      </div>
      <template #footer>
        <div class="flex justify-end gap-3">
          <CoreButton variant="ghost" class="!px-4 !py-[10px] !text-[14px]" @click="actualLine = null">{{ $t('app.expenses.cancel') }}</CoreButton>
          <CoreButton variant="primary" class="!px-5 !py-[10px] !text-[14px]" :disabled="actualAmount <= 0" @click="saveActual">{{ $t('app.expenses.save') }}</CoreButton>
        </div>
      </template>
    </CoreDialog>

    <!-- log expense (popup) -->
    <CoreDialog v-model:open="logOpen" side="center" :width="440" :title="$t('app.expenses.logTitle')">
      <div class="flex flex-col gap-3">
        <label class="flex flex-col gap-2">
          <span class="text-[13px] font-600 text-ink-2">{{ $t('app.expenses.amount') }}</span>
          <CoreMoneyInput
            :model-value="amount"
            :aria-invalid="amountError || undefined"
            :aria-describedby="amountError ? 'log-amount-error' : undefined"
            @update:model-value="amount = $event"
            @keydown.enter="log"
          />
          <span v-if="amountError" id="log-amount-error" class="text-[13px] text-warn-fg" role="alert">{{ $t('app.expenses.amountError') }}</span>
        </label>
        <label class="flex flex-col gap-2"><span class="text-[13px] font-600 text-ink-2">{{ $t('app.expenses.cat') }}</span><CoreSelect v-model="cat" :options="catOptions" /></label>
        <label class="flex flex-col gap-2"><span class="text-[13px] font-600 text-ink-2">{{ $t('app.expenses.day') }}</span><CoreSelect v-model="dayIdx" :options="dayOptions" /></label>
        <CoreInput v-model="note" :label="$t('app.expenses.note')" :placeholder="$t('app.expenses.notePh')" @keydown.enter="log" />
      </div>
      <template #footer>
        <div class="flex justify-end gap-3">
          <CoreButton variant="ghost" class="!px-4 !py-[10px] !text-[14px]" @click="logOpen = false">{{ $t('app.expenses.cancel') }}</CoreButton>
          <CoreButton variant="primary" class="!px-5 !py-[10px] !text-[14px]" @click="log">{{ $t('app.expenses.log') }}</CoreButton>
        </div>
      </template>
    </CoreDialog>

    <!-- edit manual entry -->
    <CoreDialog v-if="editing" v-model:open="editOpen" side="center" :width="440" :title="$t('app.expenses.editTitle')">
      <div class="flex flex-col gap-3">
        <CoreInput v-model="editing.title" :label="$t('app.expenses.titleLabel')" :placeholder="$t('app.expenses.notePh')" />
        <label class="flex flex-col gap-2">
          <span class="text-[13px] font-600 text-ink-2">{{ $t('app.expenses.amount') }}</span>
          <CoreMoneyInput :model-value="editAmount" :aria-invalid="editError || undefined" @update:model-value="editAmount = $event; editError = false" />
          <span v-if="editError" class="text-[13px] text-warn-fg" role="alert">{{ $t('app.expenses.amountError') }}</span>
        </label>
        <label class="flex flex-col gap-2"><span class="text-[13px] font-600 text-ink-2">{{ $t('app.expenses.cat') }}</span><CoreSelect v-model="editing.cat" :options="editCatOptions" /></label>
        <label class="flex flex-col gap-2"><span class="text-[13px] font-600 text-ink-2">{{ $t('app.expenses.day') }}</span><CoreSelect :model-value="String(editing.dayIdx)" :options="dayOptions" @update:model-value="editing.dayIdx = parseInt($event, 10)" /></label>
        <CoreInput v-model="editing.note" :label="$t('app.expenses.note')" />
      </div>
      <template #footer>
        <div class="flex justify-end gap-3">
          <CoreButton variant="ghost" class="!px-4 !py-[10px] !text-[14px]" @click="editing = null">{{ $t('app.expenses.cancel') }}</CoreButton>
          <CoreButton variant="primary" class="!px-5 !py-[10px] !text-[14px]" @click="saveEdit">{{ $t('app.expenses.save') }}</CoreButton>
        </div>
      </template>
    </CoreDialog>
  </div>
</template>
