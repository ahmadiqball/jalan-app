<script setup lang="ts">
import type { Activity, ExpenseLine, ManualExpense, Payer, Trip } from '~/types/domain'
import { CATEGORIES } from '~/types/domain'
import { rp, shortRp, addDays, DOW_LONG, MON_LONG } from '~/utils/format'
import { BAR_NEAR, BAR_OK, BAR_OVER, iconFor, catLabel, budgetCatOf } from '~/utils/categories'
import { budgetSummary, catColors, expenseLines, tripTiming } from '~/utils/derive'
import { balances, currentPayers, defaultPayerId, joinReviewOf, newSettlement, pendingLines, shareFields, shareStateOf, sharesOk, splitLines, suggestTransfers, type ShareState, type Transfer } from '#shared/utils/split'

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

/* ---- split bill: who paid, who it's for (only once the trip has 2+ people) ---- */
const session = useSessionStore()
const isGroup = computed(() => props.trip.members.length > 1)
const meId = computed(() => defaultPayerId(props.trip, session.email))
const mePays = (amount: number): Payer[] => [{ id: meId.value, amount }]
// form state is reactive; the store deep-clones trips, so only plain copies may go in
const plainPayers = (p: Payer[]): Payer[] => p.map(({ id, amount }) => ({ id, amount }))
const payersOk = (p: Payer[], total: number) => !isGroup.value || p.reduce((n, x) => n + x.amount, 0) === total
/** payers add up and, for a Beda-beda split, so do the shares */
const splitOk = (p: Payer[], s: ShareState, total: number) => payersOk(p, total) && (!isGroup.value || sharesOk(s, total))
const allIds = computed(() => props.trip.members.map((m) => m.id))
/** the stored split fields for a form state */
const splitOf = (s: ShareState) => shareFields(s, allIds.value)
/** activity fields in one write (one undo-able change, one sync) */
function patchAct(id: string, fields: Partial<Activity>) {
  trips.patchTrip(props.trip.id, (t) => {
    t.days.forEach((d) => d.acts.forEach((a) => { if (a.id === id) Object.assign(a, fields) }))
    return t
  })
}
const memberName = (id: string) => props.trip.members.find((m) => m.id === id)?.name || ''
const firstName = (id: string) => (id === meId.value ? t('app.expenses.you') : memberName(id).split(' ')[0] || '')
const payersById = computed(() => Object.fromEntries(splitLines(props.trip).map((l) => [l.id, l.payers])))

// a solo trip has nobody to split with: no Orang view, no split fields
const visibleModes = computed(() => (isGroup.value ? MODES : MODES.filter((m) => m.v !== 'person')))
watch(isGroup, (g) => { if (!g && mode.value === 'person') mode.value = 'day' })
function paidByText(id: string): string {
  const p = payersById.value[id] || []
  if (!p.length) return ''
  return p.length === 1 ? t('app.expenses.lineBy', { name: firstName(p[0]!.id) }) : t('app.expenses.lineByMany', { n: p.length })
}

const lines = computed(() => expenseLines(props.trip))

/* ---- "bagi nanti": recorded but not split yet; the Orang view reminds about them ---- */
const pendingIds = computed(() => new Set(pendingLines(props.trip).map((l) => l.id)))
const pending = computed(() => lines.value.filter((l) => pendingIds.value.has(l.id)))
const pendingTotal = computed(() => pending.value.reduce((n, l) => n + l.amount, 0))
/* ---- someone joined after expenses were recorded: share the older ones too? ---- */
const { canEdit } = useTripAccess()
const review = computed(() => joinReviewOf(props.trip))
/** "Aldo" · "Aldo dan Aldi" · "Aldo, Aldi, dan Budi" */
function nameList(names: string[]): string {
  if (names.length < 2) return names[0] || ''
  return `${names.slice(0, -1).join(', ')} ${t('app.expenses.and')} ${names[names.length - 1]}`
}
const joinNames = computed(() => nameList((review.value?.members || []).map((m) => m.name.split(' ')[0] || m.name)))
// the people who joined don't decide what they'll owe; owner/editors do
const iJoined = computed(() => !!review.value?.members.some((m) => m.email && m.email.toLowerCase() === (session.email || '').toLowerCase()))
const canAnswer = computed(() => canEdit(props.trip) && !iJoined.value)
const ownerFirst = computed(() => (props.trip.members.find((m) => m.role === 'Pemilik')?.name || '').split(' ')[0] || '')
function answerJoin(include: string[], msg: string) {
  trips.answerJoinReview(props.trip.id, include)
  pickOpen.value = false
  flash(t(msg))
}
// "Rincian": which member's breakdown sheet is open
const detailId = ref<string | null>(null)
const pickOpen = ref(false)
const picked = ref(new Set<string>())
function openPick() {
  picked.value = new Set(review.value?.lines.map((l) => l.id))
  pickOpen.value = true
}
function togglePick(id: string) {
  if (!picked.value.delete(id)) picked.value.add(id)
}
const lineById = computed(() => Object.fromEntries(lines.value.map((l) => [l.id, l])))

// opened from the reminder: land straight on "Untuk siapa"
const openShare = ref(false)
function splitNow(l: ExpenseLine) {
  openShare.value = true
  if (l.derived) openActual(l)
  else openEdit(l)
}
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
const recordPayers = ref<Payer[]>([])
const recordShare = ref<ShareState>({ mode: 'even' })
const recordTarget = computed(() => unpaidPlanned.value.find((a) => a.id === recordId.value) ?? null)
const recordDelta = computed(() => recordAmount.value - (recordTarget.value?.amount ?? 0))
const recordOk = computed(() => recordAmount.value > 0 && splitOk(recordPayers.value, recordShare.value, recordAmount.value))
function openRecord(a: { id: string; amount: number }) {
  recordId.value = recordId.value === a.id ? null : a.id
  recordAmount.value = a.amount
  recordPayers.value = mePays(a.amount)
  recordShare.value = shareStateOf(actById.value[a.id])
}
function confirmRecord() {
  const target = recordTarget.value
  if (!target || !recordOk.value) return
  patchAct(target.id, {
    paid: true,
    actual: recordDelta.value === 0 ? undefined : recordAmount.value,
    payers: plainPayers(recordPayers.value),
    ...(isGroup.value ? splitOf(recordShare.value) : {}),
  })
  recordId.value = null
  flash(t('app.expenses.recorded'))
}
watch(planOpen, (v) => { if (!v) recordId.value = null })
// nothing left to record: the entry point disappears, so close the popup too
watch(() => unpaidPlanned.value.length, (n) => { if (!n) planOpen.value = false })
// one tap: recorded as planned, paid by whoever is recording, for the activity's participants
function record(id: string) {
  const a = actById.value[id]
  patchAct(id, { paid: true, actual: undefined, payers: mePays(a?.cost || 0) })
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

/* ---- per person: balances (paid − share ± paybacks) and who should pay whom ---- */
const actById = computed(() => {
  const m: Record<string, Activity> = {}
  for (const d of props.trip.days) for (const a of d.acts) m[a.id] = a
  return m
})
// gets-back first, then even, then owes
const bal = computed(() => balances(props.trip).sort((a, b) => b.net - a.net))
const transfers = computed(() => suggestTransfers(bal.value))
const history = computed(() => [...(props.trip.settlements || [])].reverse().filter((s) => memberName(s.from) && memberName(s.to)))
function settle(tr: Transfer) {
  trips.addSettlement(props.trip.id, newSettlement(tr))
  flash(t('app.expenses.settled'))
}
function unsettle(id: string) {
  trips.deleteSettlement(props.trip.id, id)
  flash(t('app.expenses.unsettled'))
}
// a plain-text summary to paste into the group chat
async function copySummary() {
  const rows = transfers.value.map((x) => `${memberName(x.from)} → ${memberName(x.to)}: ${rp(x.amount)}`)
  // say the numbers aren't final while something is still waiting to be split
  const tail = pending.value.length ? ['', t('app.expenses.copyPending', { n: pending.value.length }, pending.value.length)] : []
  const text = [t('app.expenses.copyHead', { trip: props.trip.name }), '', ...(rows.length ? rows : [t('app.expenses.allSettled')]), ...tail].join('\n')
  try {
    await navigator.clipboard.writeText(text)
    flash(t('app.expenses.copied'))
  } catch {
    flash(t('app.expenses.copyFailed'))
  }
}

/* ---- edit manual entry ---- */
const editing = ref<ManualExpense | null>(null)
const editOpen = computed({ get: () => !!editing.value, set: (v) => { if (!v) editing.value = null } })
watch(editing, (v) => { if (!v) openShare.value = false })
const editAmount = ref(0)
const editError = ref(false)
const editPayers = ref<Payer[]>([])
const editShare = ref<ShareState>({ mode: 'even' })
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
  editPayers.value = currentPayers(props.trip, m.payers, m.amount)
  editShare.value = shareStateOf(m)
}
function saveEdit() {
  if (!editing.value) return
  if (editAmount.value <= 0) { editError.value = true; return }
  if (!splitOk(editPayers.value, editShare.value, editAmount.value)) return
  trips.updateManual(props.trip.id, editing.value.id, {
    title: editing.value.title.trim() || catLabel(editing.value.cat),
    cat: editing.value.cat,
    dayIdx: editing.value.dayIdx,
    amount: editAmount.value,
    note: editing.value.note,
    ...(isGroup.value ? { payers: plainPayers(editPayers.value), ...splitOf(editShare.value) } : {}),
  })
  editing.value = null
  flash(t('app.expenses.updated'))
}
/* ---- edit a recorded planned activity: only the actual changes, never the plan ---- */
const actualLine = ref<ExpenseLine | null>(null)
const actualOpen = computed({ get: () => !!actualLine.value, set: (v) => { if (!v) actualLine.value = null } })
watch(actualLine, (v) => { if (!v) openShare.value = false })
const actualAmount = ref(0)
const actualPayers = ref<Payer[]>([])
const actualShare = ref<ShareState>({ mode: 'even' })
const actualDelta = computed(() => actualAmount.value - (actualLine.value?.planned ?? 0))
function openActual(l: ExpenseLine) {
  const a = actById.value[l.id]
  actualLine.value = l
  actualAmount.value = l.amount
  actualPayers.value = currentPayers(props.trip, a?.payers, l.amount)
  actualShare.value = shareStateOf(a)
}
function saveActual() {
  const l = actualLine.value
  if (!l || actualAmount.value <= 0 || !splitOk(actualPayers.value, actualShare.value, actualAmount.value)) return
  patchAct(l.id, {
    actual: actualDelta.value === 0 ? undefined : actualAmount.value,
    ...(isGroup.value ? { payers: plainPayers(actualPayers.value), ...splitOf(actualShare.value) } : {}),
  })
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
    patchAct(line.id, { paid: false, actual: undefined, payers: undefined, shares: undefined, splitLater: undefined })
    flash(t('app.expenses.unrecorded'))
  } else {
    trips.deleteManual(props.trip.id, line.id)
    flash(t('app.expenses.deleted'))
  }
}

/* ---- log form (in a popup) ---- */
const logOpen = ref(false)
const amount = ref(0)
const amountError = ref(false)
const cat = ref<string>('Makan & minum')
const dayIdx = ref('0')
const note = ref('')
const logPayers = ref<Payer[]>([])
const logShare = ref<ShareState>({ mode: 'even' })
const dayOptions = computed(() => props.trip.days.map((d, i) => ({ value: String(i), label: d.date })))
// opening the form starts on today's day while the trip is on, and a category that exists
watch(logOpen, (o) => {
  if (!o) return
  amountError.value = false
  logPayers.value = mePays(amount.value)
  logShare.value = { mode: 'even' }
  const today = tripTiming(props.trip).todayIdx
  if (today != null) dayIdx.value = String(today)
  if (!catOptions.value.some((c) => c.value === cat.value)) cat.value = catOptions.value[0]?.value || 'Lain'
})
watch(amount, (v) => { if (v > 0) amountError.value = false })
function log() {
  if (amount.value <= 0) { amountError.value = true; return }
  if (!splitOk(logPayers.value, logShare.value, amount.value)) return
  trips.addManual(props.trip.id, {
    title: note.value.trim() || catLabel(cat.value),
    cat: cat.value,
    dayIdx: parseInt(dayIdx.value, 10),
    amount: amount.value,
    note: note.value.trim(),
    payers: isGroup.value ? plainPayers(logPayers.value) : mePays(amount.value),
    ...(isGroup.value ? splitOf(logShare.value) : {}),
  })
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
      <!-- someone joined after expenses were recorded: ask once whether to share the older ones -->
      <section v-if="review" class="card border-teal-600/40 bg-teal-100/40 px-4 md:px-5 py-4" aria-labelledby="join-h">
        <div class="flex items-start gap-3">
          <i class="i-lucide-user-plus text-teal-700 text-[18px] shrink-0 mt-[2px]" aria-hidden="true" />
          <div class="min-w-0 flex-1">
            <h3 id="join-h" class="text-[15px] font-700 leading-snug">{{ iJoined ? $t('app.expenses.joinTitleMe') : $t('app.expenses.joinTitle', { names: joinNames }) }}</h3>
            <p class="text-[13px] text-ink-2 leading-[1.5] mt-1">
              <template v-if="canAnswer">{{ $t('app.expenses.joinBody', { n: review.lines.length, names: joinNames, amount: rp(review.total) }, review.lines.length) }}</template>
              <template v-else-if="iJoined">{{ $t('app.expenses.joinWaitMe', { n: review.lines.length, owner: ownerFirst }, review.lines.length) }}</template>
              <template v-else>{{ $t('app.expenses.joinWait', { owner: ownerFirst }) }}</template>
            </p>
          </div>
        </div>
        <div v-if="canAnswer" class="flex flex-wrap items-center gap-2 mt-3 pl-[30px]">
          <CoreButton variant="primary" class="!min-h-11 !px-4 !py-2 !text-[14px]" @click="answerJoin(review.lines.map((l) => l.id), 'app.expenses.joinDoneAll')">{{ $t('app.expenses.joinAll') }}</CoreButton>
          <CoreButton variant="ghost" class="!min-h-11 !px-4 !py-2 !text-[14px]" @click="openPick">{{ $t('app.expenses.joinPick') }}</CoreButton>
          <button type="button" class="min-h-11 px-3 rounded-pill text-[14px] font-600 text-ink-2 transition-colors hover:bg-sand-100" @click="answerJoin([], 'app.expenses.joinDoneNone')">{{ $t('app.expenses.joinNone') }}</button>
        </div>
      </section>

      <!-- view -->
      <div class="flex items-center gap-2 flex-wrap" role="group" :aria-label="$t('app.expenses.show')">
        <span class="text-[13px] text-muted mr-1" aria-hidden="true">{{ $t('app.expenses.show') }}</span>
        <button
          v-for="m in visibleModes"
          :key="m.v"
          type="button"
          :class="mode === m.v ? 'chip-active' : 'chip-idle'"
          class="min-h-10 !px-3 !py-2"
          :aria-pressed="mode === m.v"
          @click="mode = m.v"
        >
          {{ $t('app.expenses.' + m.k) }}
          <!-- Orang carries the count of expenses still waiting to be split -->
          <span
            v-if="m.v === 'person' && pending.length"
            class="min-w-5 h-5 px-[6px] rounded-full bg-ink text-white text-[11px] font-700 leading-5 text-center"
            :aria-label="$t('app.expenses.pendingBadge', { n: pending.length }, pending.length)"
          >{{ pending.length }}</span>
        </button>
      </div>

      <!-- something is still "bagi nanti": nudge toward splitting it (the Orang view lists them) -->
      <button
        v-if="pending.length && mode !== 'person'"
        type="button"
        class="card border-warn-fg/40 bg-warn-bg px-4 py-3 flex items-center gap-3 text-left transition-colors hover:border-warn-fg"
        @click="mode = 'person'"
      >
        <i class="i-lucide-split text-warn-fg text-[18px] shrink-0" aria-hidden="true" />
        <span class="flex-1 min-w-0">
          <span class="block text-[14px] font-600 leading-tight">{{ $t('app.expenses.pendingTitle', { n: pending.length }, pending.length) }}</span>
          <span class="block text-[13px] text-ink-2 mt-1">{{ $t('app.expenses.pendingShort', { amount: rp(pendingTotal) }) }}</span>
        </span>
        <span class="rounded-pill bg-white text-ink px-3 py-[6px] text-[13px] font-600 shrink-0" aria-hidden="true">{{ $t('app.expenses.pendingCta') }}</span>
      </button>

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

      <!-- by person: balances and paybacks -->
      <template v-if="mode === 'person'">
        <p v-if="!isGroup" class="card p-5 text-[14px] text-muted leading-[1.5]">{{ $t('app.expenses.soloNote') }}</p>
        <template v-else>
          <!-- "bagi nanti" expenses: listed first, because the numbers below wait on them -->
          <section v-if="pending.length" class="card border-warn-fg/40 bg-warn-bg px-4 md:px-5 py-4" aria-labelledby="pend-h">
            <div class="flex items-start gap-3">
              <i class="i-lucide-split text-warn-fg text-[18px] shrink-0 mt-[2px]" aria-hidden="true" />
              <div class="min-w-0">
                <h3 id="pend-h" class="text-[15px] font-700 leading-snug">{{ $t('app.expenses.pendingTitle', { n: pending.length }, pending.length) }}</h3>
                <p class="text-[13px] text-ink-2 leading-[1.5] mt-1">{{ $t('app.expenses.pendingBody', { amount: rp(pendingTotal) }) }}</p>
              </div>
            </div>
            <ul class="mt-3 rounded-field bg-white border border-sand-line">
              <li v-for="l in pending" :key="l.id" class="flex items-center gap-3 pl-3 pr-2 py-2 border-b border-sand-line last:border-0">
                <i :class="iconFor(l.cat)" class="text-[16px] text-muted shrink-0" aria-hidden="true" />
                <div class="flex-1 min-w-0">
                  <div class="text-[14px] font-600 truncate">{{ l.title }}</div>
                  <div class="text-[12px] text-muted truncate mt-1">{{ trip.days[l.dayIdx]?.date }} · <span class="money">{{ rp(l.amount) }}</span> · {{ paidByText(l.id) }}</div>
                </div>
                <button
                  type="button"
                  class="min-h-10 rounded-pill bg-teal-100 text-teal-700 px-4 text-[13px] font-600 shrink-0 transition-colors hover:bg-teal-deep"
                  :aria-label="$t('app.expenses.splitNowAria', { title: l.title })"
                  @click="splitNow(l)"
                >
                  {{ $t('app.expenses.splitNow') }}
                </button>
              </li>
            </ul>
          </section>

          <section class="card px-4 md:px-5 pt-4 pb-1" :aria-labelledby="'bal-h'">
            <h3 id="bal-h" class="font-display text-[16px] font-600">{{ $t('app.expenses.balTitle') }}</h3>
            <p class="text-[13px] text-muted mt-1">{{ $t('app.expenses.balSub') }}</p>
            <ul class="mt-2">
              <li v-for="b in bal" :key="b.member.id" class="border-b border-sand-line last:border-0">
                <!-- the whole row opens "why this number": what they paid and what they owe -->
                <button
                  type="button"
                  class="w-full flex items-center gap-3 py-3 -mx-2 px-2 rounded-field text-left transition-colors hover:bg-sand-100 active:bg-sand-100 outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
                  :aria-label="$t('app.expenses.detailAria', { name: b.member.name })"
                  @click="detailId = b.member.id"
                >
                <CoreAvatar :name="b.member.name" :size="36" aria-hidden="true" />
                <div class="flex-1 min-w-0">
                  <div class="text-[14px] font-600 truncate">{{ b.member.name }}<span v-if="b.member.id === meId" class="text-muted font-400"> ({{ $t('app.expenses.youTag') }})</span></div>
                  <div class="flex flex-wrap gap-x-2 text-[12px] text-muted money mt-1">
                    <span>{{ $t('app.expenses.balPaid', { amount: shortRp(b.paid) }) }}</span>
                    <span>{{ $t('app.expenses.balShare', { amount: shortRp(Math.round(b.share)) }) }}</span>
                  </div>
                </div>
                <div class="flex flex-col items-end shrink-0">
                  <span class="text-[12px] font-600" :class="b.net > 0 ? 'text-teal-700' : b.net < 0 ? 'text-warn-fg' : 'text-muted'">
                    {{ b.net > 0 ? $t('app.expenses.balBack') : b.net < 0 ? $t('app.expenses.balOwe') : $t('app.expenses.balEven') }}
                  </span>
                  <span class="money text-[14px] font-600 mt-1" :class="b.net > 0 ? 'text-teal-700' : b.net < 0 ? 'text-warn-fg' : 'text-ink'">{{ b.net ? rp(Math.abs(b.net)) : '–' }}</span>
                </div>
                <i class="i-lucide-chevron-right text-[16px] text-muted shrink-0 -mr-1" aria-hidden="true" />
                </button>
              </li>
            </ul>
          </section>

          <section v-if="lines.length" class="card px-4 md:px-5 py-4" :aria-labelledby="'settle-h'">
            <div class="flex items-center justify-between gap-3">
              <h3 id="settle-h" class="font-display text-[16px] font-600 min-w-0">{{ $t('app.expenses.settleTitle') }}</h3>
              <button
                v-if="transfers.length"
                type="button"
                class="min-h-11 px-3 -mr-2 rounded-pill text-[13px] font-600 text-teal-700 flex items-center gap-1 shrink-0 transition-colors hover:bg-teal-100"
                @click="copySummary"
              >
                <i class="i-lucide-copy text-[15px]" aria-hidden="true" /> {{ $t('app.expenses.copyCta') }}
              </button>
            </div>
            <p v-if="transfers.length" class="text-[13px] text-muted mt-1">{{ pending.length ? $t('app.expenses.settleNotFinal') : $t('app.expenses.settleHint') }}</p>
            <ul v-if="transfers.length" class="mt-2">
              <li v-for="x in transfers" :key="x.from + x.to" class="flex items-center gap-3 py-3 border-b border-sand-line last:border-0">
                <!-- tapping the transfer explains it from the payer's side -->
                <button
                  type="button"
                  class="flex-1 min-w-0 flex items-center gap-3 -my-1 py-1 -ml-2 pl-2 rounded-field text-left transition-colors hover:bg-sand-100 active:bg-sand-100 outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
                  :aria-label="$t('app.expenses.detailAria', { name: memberName(x.from) })"
                  @click="detailId = x.from"
                >
                  <!-- on the narrowest phones the names matter more than the avatars -->
                  <span class="hidden min-[360px]:flex items-center shrink-0" aria-hidden="true">
                    <CoreAvatar :name="memberName(x.from)" :size="30" />
                    <i class="i-lucide-arrow-right text-[14px] text-muted mx-1" />
                    <CoreAvatar :name="memberName(x.to)" :size="30" />
                  </span>
                  <span class="flex-1 min-w-0">
                    <span class="block text-[14px] font-600 truncate">{{ firstName(x.from) }} → {{ firstName(x.to) }}</span>
                    <span class="flex items-center gap-1 text-[13px] mt-1 whitespace-nowrap">
                      <span class="money text-ink-2">{{ rp(x.amount) }}</span>
                      <span class="text-muted" aria-hidden="true">·</span>
                      <span class="font-600 text-teal-700">{{ $t('app.expenses.detailCta') }}</span>
                    </span>
                  </span>
                </button>
                <button
                  type="button"
                  class="min-h-11 rounded-pill bg-teal-100 text-teal-700 px-4 text-[13px] font-600 flex items-center gap-1 shrink-0 transition-colors hover:bg-teal-deep"
                  :aria-label="$t('app.expenses.settleAria', { from: memberName(x.from), to: memberName(x.to), amount: rp(x.amount) })"
                  @click="settle(x)"
                >
                  <i class="i-lucide-check text-[15px]" aria-hidden="true" /> {{ $t('app.expenses.settleCta') }}
                </button>
              </li>
            </ul>
            <!-- nothing to transfer yet, but not "all settled" while something waits to be split -->
            <p v-else-if="pending.length" class="text-[13px] text-ink-2 leading-[1.5] mt-2">{{ $t('app.expenses.settleWait') }}</p>
            <div v-else class="flex items-center gap-3 mt-3">
              <span class="w-9 h-9 rounded-full bg-teal-100 text-teal-700 flex items-center justify-center shrink-0" aria-hidden="true"><i class="i-lucide-check-check text-[18px]" /></span>
              <div>
                <div class="text-[14px] font-600">{{ $t('app.expenses.allSettled') }}</div>
                <div class="text-[13px] text-muted">{{ $t('app.expenses.allSettledSub') }}</div>
              </div>
            </div>

            <template v-if="history.length">
              <h4 class="text-[13px] font-600 text-ink-2 mt-4">{{ $t('app.expenses.historyTitle') }}</h4>
              <ul class="mt-1">
                <li v-for="h in history" :key="h.id" class="flex items-center gap-3 py-2 border-b border-sand-line last:border-0">
                  <i class="i-lucide-circle-check text-[16px] text-teal-700 shrink-0" aria-hidden="true" />
                  <span class="flex-1 min-w-0 text-[13px] text-ink-2 truncate">{{ firstName(h.from) }} → {{ firstName(h.to) }} · <span class="money">{{ rp(h.amount) }}</span></span>
                  <button
                    type="button"
                    class="min-h-11 px-3 -mr-2 rounded-pill text-[13px] font-600 text-muted shrink-0 transition-colors hover:text-warn-fg hover:bg-warn-bg"
                    :aria-label="$t('app.expenses.undoAria', { from: memberName(h.from), to: memberName(h.to) })"
                    @click="unsettle(h.id)"
                  >
                    {{ $t('app.expenses.undo') }}
                  </button>
                </li>
              </ul>
            </template>
          </section>
        </template>
      </template>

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
                  <span v-if="isGroup">· {{ paidByText(l.id) }}</span>
                  <span v-if="pendingIds.has(l.id)" class="rounded-pill bg-warn-bg text-ink font-600 px-2 py-[2px]">{{ $t('app.expenses.pendingTag') }}</span>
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
        <p>{{ isGroup ? $t('app.expenses.how') : $t('app.expenses.howSolo') }}</p>
      </div>

    </div>

    <ExpensesPersonSheet v-model:member-id="detailId" :trip="trip" :me-id="meId" :transfers="transfers" :lines="lines" />

    <!-- pick which older expenses the newcomers share -->
    <CoreDialog v-if="review" v-model:open="pickOpen" side="center" :width="460" :title="$t('app.expenses.joinPickTitle')">
      <p class="text-[13px] text-muted mb-1">{{ $t('app.expenses.joinPickHint', { names: joinNames }) }}</p>
      <ul>
        <li v-for="l in review.lines" :key="l.id" class="border-b border-sand-line last:border-0">
          <label class="flex items-center gap-3 min-h-14 py-2 cursor-pointer">
            <CoreCheckbox :model-value="picked.has(l.id)" @update:model-value="togglePick(l.id)" />
            <div class="flex-1 min-w-0">
              <div class="text-[14px] font-600 truncate">{{ lineById[l.id]?.title }}</div>
              <div class="text-[12px] text-muted truncate mt-1">
                {{ trip.days[lineById[l.id]?.dayIdx ?? 0]?.date }} · {{ $t('app.expenses.joinBefore', { names: nameList(l.sharers.map(firstName)) }) }}
              </div>
            </div>
            <span class="money text-[14px] font-600 shrink-0">{{ rp(l.amount) }}</span>
          </label>
        </li>
      </ul>
      <template #footer>
        <div class="flex justify-end gap-3">
          <CoreButton variant="ghost" class="!px-4 !py-[10px] !text-[14px]" @click="pickOpen = false">{{ $t('app.expenses.cancel') }}</CoreButton>
          <CoreButton variant="primary" class="!px-5 !py-[10px] !text-[14px]" @click="answerJoin([...picked], 'app.expenses.joinDonePick')">{{ $t('app.expenses.joinSave', { n: picked.size }) }}</CoreButton>
        </div>
      </template>
    </CoreDialog>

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
            <ExpensesSplitFields v-if="isGroup" v-model:payers="recordPayers" v-model:share="recordShare" :members="trip.members" :total="recordAmount" :me-id="meId" />
            <div class="flex items-center justify-between gap-2">
              <span v-if="recordDelta !== 0" class="text-[13px] font-600 money" :class="recordDelta > 0 ? 'text-warn-fg' : 'text-teal-700'">
                {{ $t('app.expenses.fromPlan', { delta: signed(recordDelta) }) }}
              </span>
              <CoreButton variant="primary" class="ml-auto !min-h-10 !px-4 !py-2 !text-[14px]" :disabled="!recordOk" @click="confirmRecord">{{ $t('app.expenses.save') }}</CoreButton>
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
        <ExpensesSplitFields v-if="isGroup" v-model:payers="actualPayers" v-model:share="actualShare" :open-share="openShare" :members="trip.members" :total="actualAmount" :me-id="meId" />
      </div>
      <template #footer>
        <div class="flex justify-end gap-3">
          <CoreButton variant="ghost" class="!px-4 !py-[10px] !text-[14px]" @click="actualLine = null">{{ $t('app.expenses.cancel') }}</CoreButton>
          <CoreButton variant="primary" class="!px-5 !py-[10px] !text-[14px]" :disabled="actualAmount <= 0 || !splitOk(actualPayers, actualShare, actualAmount)" @click="saveActual">{{ $t('app.expenses.save') }}</CoreButton>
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
        <ExpensesSplitFields v-if="isGroup" v-model:payers="logPayers" v-model:share="logShare" :members="trip.members" :total="amount" :me-id="meId" />
        <label class="flex flex-col gap-2"><span class="text-[13px] font-600 text-ink-2">{{ $t('app.expenses.cat') }}</span><CoreSelect v-model="cat" :options="catOptions" /></label>
        <label class="flex flex-col gap-2"><span class="text-[13px] font-600 text-ink-2">{{ $t('app.expenses.day') }}</span><CoreSelect v-model="dayIdx" :options="dayOptions" /></label>
        <CoreInput v-model="note" :label="$t('app.expenses.note')" :placeholder="$t('app.expenses.notePh')" @keydown.enter="log" />
      </div>
      <template #footer>
        <div class="flex justify-end gap-3">
          <CoreButton variant="ghost" class="!px-4 !py-[10px] !text-[14px]" @click="logOpen = false">{{ $t('app.expenses.cancel') }}</CoreButton>
          <CoreButton variant="primary" class="!px-5 !py-[10px] !text-[14px]" :disabled="amount > 0 && !splitOk(logPayers, logShare, amount)" @click="log">{{ $t('app.expenses.log') }}</CoreButton>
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
        <ExpensesSplitFields v-if="isGroup" v-model:payers="editPayers" v-model:share="editShare" :open-share="openShare" :members="trip.members" :total="editAmount" :me-id="meId" />
        <label class="flex flex-col gap-2"><span class="text-[13px] font-600 text-ink-2">{{ $t('app.expenses.cat') }}</span><CoreSelect v-model="editing.cat" :options="editCatOptions" /></label>
        <label class="flex flex-col gap-2"><span class="text-[13px] font-600 text-ink-2">{{ $t('app.expenses.day') }}</span><CoreSelect :model-value="String(editing.dayIdx)" :options="dayOptions" @update:model-value="editing.dayIdx = parseInt($event, 10)" /></label>
        <CoreInput v-model="editing.note" :label="$t('app.expenses.note')" />
      </div>
      <template #footer>
        <div class="flex justify-end gap-3">
          <CoreButton variant="ghost" class="!px-4 !py-[10px] !text-[14px]" @click="editing = null">{{ $t('app.expenses.cancel') }}</CoreButton>
          <CoreButton variant="primary" class="!px-5 !py-[10px] !text-[14px]" :disabled="editAmount > 0 && !splitOk(editPayers, editShare, editAmount)" @click="saveEdit">{{ $t('app.expenses.save') }}</CoreButton>
        </div>
      </template>
    </CoreDialog>
  </div>
</template>
