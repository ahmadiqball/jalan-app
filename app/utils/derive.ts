import type { Activity, Budget, Day, ExpenseLine, OutfitSet, Trip } from '~/types/domain'
import { CATEGORIES } from '~/types/domain'
import { addDays, longDate, shortDate, rp, shortRp, toMin, fromMin } from '~/utils/format'
import { BAR_NEAR, BAR_OK, BAR_OVER, SEG_PALETTE, budgetCatOf, catIcon, catLabel, ofItems, ofText, tone } from '~/utils/categories'
import { joinReviewOf, pendingLines } from '~/utils/split'
import { packingProgress as packProgress } from '~/utils/packing'

/**
 * First activity in `acts` whose time window clashes with `cand`, or null.
 * Two activities clash when their [start, start+dur) intervals intersect; a
 * zero-duration activity is treated as a point that clashes only when it falls
 * strictly inside another's window. The candidate can carry an `id` to exclude
 * itself when re-timing an existing activity.
 */
export function overlapActivity(
  acts: Activity[],
  cand: { id?: string; time: string; dur: number },
): { title: string; from: string; to: string } | null {
  const start = toMin(cand.time)
  if (start == null) return null
  const end = start + (cand.dur || 0)
  for (const a of acts) {
    if (a.id === cand.id) continue
    const aStart = toMin(a.time)
    if (aStart == null) continue
    const aEnd = aStart + (a.dur || 0)
    // half-open intervals intersect; equal edges (one ends as the next begins) don't clash
    if (start < aEnd && aStart < end) {
      return { title: a.title || a.cat, from: fromMin(aStart), to: fromMin(aEnd) }
    }
  }
  return null
}

/** Generate blank days from a start ISO date. */
export function buildDays(iso: string, len: number): Day[] {
  const out: Day[] = []
  for (let i = 0; i < len; i++) {
    const d = iso ? addDays(iso, i) : null
    out.push({
      date: d ? shortDate(d) : 'Hari ' + (i + 1),
      long: d ? longDate(d) : 'Hari ' + (i + 1),
      // middle days start untitled; the UI shows its own "Belum diberi nama" placeholder
      title: i === 0 ? 'Tiba' : i === len - 1 && len > 1 ? 'Pulang' : '',
      outfit: '',
      acts: [],
    })
  }
  return out
}

export interface TripTiming {
  /** whole days from today to the first day; negative once it has started; null without a start date */
  daysUntil: number | null
  /** index of today's day while the trip is on, otherwise null */
  todayIdx: number | null
  /** true once the last day is behind us */
  ended: boolean
}

/** Where `now` falls relative to the trip's dates (from `startIso` and the day count). */
export function tripTiming(trip: Trip, now: Date = new Date()): TripTiming {
  if (!trip.startIso) return { daysUntil: null, todayIdx: null, ended: false }
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const start = addDays(trip.startIso, 0)
  const daysUntil = Math.round((start.getTime() - today.getTime()) / 86_400_000)
  const len = Math.max(1, trip.days?.length || 1)
  const idx = -daysUntil
  return {
    daysUntil,
    todayIdx: idx >= 0 && idx < len ? idx : null,
    ended: idx >= len,
  }
}

/** Union of derived (activity cost) and manual expense lines. Never stored. */
export function expenseLines(trip: Trip): ExpenseLine[] {
  const out: ExpenseLine[] = []
  const days = trip.days || []
  days.forEach((d, di) =>
    (d.acts || []).forEach((a) => {
      // an activity is an expense only once its cost has actually been spent
      if (a.cost > 0 && a.paid)
        out.push({
          id: a.id,
          title: a.title,
          cat: budgetCatOf(a.cat),
          dayIdx: di,
          amount: a.actual ?? a.cost,
          planned: a.cost,
          derived: true,
          time: a.time,
          dayLabel: d.date,
        })
    }),
  )
  ;(trip.manual || []).forEach((m) =>
    out.push({
      id: m.id,
      title: m.title,
      cat: m.cat,
      dayIdx: m.dayIdx,
      amount: m.amount,
      derived: false,
      time: '',
      dayLabel: (days[m.dayIdx] || ({} as Day)).date || '',
    }),
  )
  return out
}

export function activeBudget(trip: Trip): Budget {
  const budgets = trip.budgets || []
  return (
    budgets.find((b) => b.id === trip.activeBudget) ||
    budgets[0] || { id: '', name: 'Rencana awal', note: '', alloc: {} }
  )
}

export interface BudgetSummary {
  activeB: Budget
  alloc: Record<string, number>
  allocTotal: number
  spent: number
  plan: number
  over: boolean
  pct: number
  statusFg: string
  statusBg: string
  statusCopy: string
  diff: number
  locked: boolean
  perPerson: number
}

export function budgetSummary(trip: Trip): BudgetSummary {
  const lines = expenseLines(trip)
  const activeB = activeBudget(trip)
  const alloc = activeB.alloc || {}
  const allocTotal = Object.values(alloc).reduce((n, v) => n + v, 0)
  const spent = lines.reduce((n, l) => n + l.amount, 0)
  const plan = allocTotal || trip.plan || 0
  const over = spent > plan
  const pct = plan ? (spent / plan) * 100 : 0
  const diff = Math.abs(spent - plan)
  const statusCopy = plan === 0 ? 'Anggaran belum diisi' : over ? 'Lewat ' + shortRp(diff) : 'Sisa ' + shortRp(diff)
  return {
    activeB,
    alloc,
    allocTotal,
    spent,
    plan,
    over,
    pct,
    statusFg: over ? '#C85A28' : '#2F6B54',
    statusBg: over ? '#FCE3D3' : '#DEEEEC',
    statusCopy,
    diff,
    locked: trip.status === 'live',
    perPerson: trip.people ? spent / trip.people : spent,
  }
}

export interface CategoryRow {
  name: string
  label: string
  spent: number
  spentRp: string
  spentShort: string
  allocRp: string
  alloc: number
  allocInput: string
  pct: number
  sharePct: number
  barColor: string
  spentFg: string
  leftCopy: string
  over: boolean
  exceedShort: string
  segColor: string
  icon: string
  iconBg: string
  iconFg: string
  canDelete: boolean
  lineCount: number
  lines: {
    title: string
    amountRp: string
    derived: boolean
    origin: string
  }[]
}

/**
 * One color per category for the whole trip: the built-in categories first,
 * then custom ones in the order they first appear in any version or expense.
 * Every version, the donut and the comparison table use the same map, so a
 * category keeps its color when another one is added or removed elsewhere.
 */
export function catColors(trip: Trip): Record<string, string> {
  const order: string[] = []
  const add = (c: string) => { if (!order.includes(c)) order.push(c) }
  CATEGORIES.forEach(add)
  for (const b of trip.budgets || []) Object.keys(b.alloc || {}).forEach(add)
  for (const l of expenseLines(trip)) add(l.cat)
  return Object.fromEntries(order.map((c, i) => [c, SEG_PALETTE[i % SEG_PALETTE.length]!]))
}

export function categoryRows(trip: Trip): CategoryRow[] {
  const lines = expenseLines(trip)
  const { alloc, spent, locked } = budgetSummary(trip)
  const colors = catColors(trip)
  const catNames = Object.keys(alloc).length ? Object.keys(alloc) : [...CATEGORIES]
  return catNames.map((name) => {
    const ls = lines.filter((l) => l.cat === name)
    const cs = ls.reduce((n, l) => n + l.amount, 0)
    const catAlloc = alloc[name] || 0
    const cpct = catAlloc ? Math.min(100, (cs / catAlloc) * 100) : cs ? 100 : 0
    const cover = cs > catAlloc && catAlloc > 0
    const [iconBg, iconFg] = tone(name)
    return {
      name,
      label: catLabel(name),
      spent: cs,
      spentRp: rp(cs),
      spentShort: shortRp(cs),
      allocRp: rp(catAlloc),
      alloc: catAlloc,
      allocInput: catAlloc ? String(catAlloc) : '',
      pct: cpct,
      sharePct: spent ? Math.round((cs / spent) * 100) : 0,
      barColor: cover ? BAR_OVER : cpct >= 80 ? BAR_NEAR : BAR_OK,
      spentFg: cover ? '#C85A28' : '#10262B',
      leftCopy: catAlloc ? (cover ? 'lewat ' + shortRp(cs - catAlloc) : 'sisa ' + shortRp(catAlloc - cs)) : 'tanpa alokasi',
      over: cover,
      exceedShort: cover ? shortRp(cs - catAlloc) : '',
      segColor: colors[name]!,
      icon: catIcon(trip.catIcons, name),
      iconBg,
      iconFg,
      canDelete: !locked && cs === 0,
      lineCount: ls.length,
      lines: ls
        .slice()
        .sort((a, b) => b.amount - a.amount)
        .map((l) => ({
          title: l.title + (l.dayLabel ? ' · ' + l.dayLabel : ''),
          amountRp: rp(l.amount),
          derived: l.derived,
          origin: l.derived ? 'dari aktivitas' : 'dicatat sendiri',
        })),
    }
  })
}

export interface PlanRow {
  name: string
  planned: number
  alloc: number
  over: boolean
  pct: number
  barColor: string
  leftCopy: string
}

/**
 * How much of each category's budget the itinerary already commits: every
 * activity cost, recorded or not, against the active allocation. Uses the
 * planned cost, so recording a different actual doesn't move it.
 */
export function planRows(trip: Trip): PlanRow[] {
  const { alloc } = budgetSummary(trip)
  const planned: Record<string, number> = {}
  for (const d of trip.days || [])
    for (const a of d.acts || []) {
      if (!a.cost) continue
      const cat = budgetCatOf(a.cat)
      planned[cat] = (planned[cat] || 0) + a.cost
    }
  const names = [...new Set([...Object.keys(alloc), ...Object.keys(planned)])]
  return names
    .map((name) => {
      const p = planned[name] || 0
      const catAlloc = alloc[name] || 0
      const pct = catAlloc ? Math.min(100, (p / catAlloc) * 100) : 0
      const over = catAlloc > 0 && p > catAlloc
      return {
        name,
        planned: p,
        alloc: catAlloc,
        over,
        pct,
        barColor: over ? BAR_OVER : pct >= 80 ? BAR_NEAR : BAR_OK,
        leftCopy: !catAlloc ? 'Tanpa anggaran' : over ? 'Lewat ' + shortRp(p - catAlloc) : 'Sisa ' + shortRp(catAlloc - p),
      }
    })
    .filter((r) => r.planned || r.alloc)
}

/** conic-gradient stops for the donut, matching prototype. */
export function donutStops(trip: Trip): string {
  const rows = categoryRows(trip)
  const spent = rows.reduce((n, r) => n + r.spent, 0)
  const stops: string[] = []
  let acc = 0
  rows.forEach((c) => {
    const share = spent ? (c.spent / spent) * 100 : 0
    if (share <= 0) return
    stops.push(c.segColor + ' ' + acc.toFixed(1) + '% ' + (acc + share).toFixed(1) + '%')
    acc += share
  })
  if (acc < 100) stops.push('#F1EEE1 ' + acc.toFixed(1) + '% 100%')
  return stops.join(', ')
}

/** Categories referenced by expenses but not defined in the active version. */
export function looseCategories(trip: Trip): string[] {
  const { alloc } = budgetSummary(trip)
  const defined = new Set(Object.keys(alloc))
  const loose = new Set<string>()
  for (const l of expenseLines(trip)) {
    if (l.amount > 0 && !defined.has(l.cat)) loose.add(l.cat)
  }
  return [...loose]
}

/* ---- packing ---- */
/** Packing as `me` sees it (personal ticks are per member); see utils/packing. */
export function packingProgress(trip: Trip, me = '') {
  return packProgress(trip, me)
}

/* ---- outfit resolution ---- */
export function outfitFind(trip: Trip, scope: string): OutfitSet | undefined {
  return (trip.outfitSets || []).find((x) => x.scope === scope)
}

/** Resolved outfit set for a day: own day set, else first activity set that has content. */
export function outfitDaySet(trip: Trip, i: number): OutfitSet | null {
  const dset = outfitFind(trip, 'day:' + i)
  if (ofText(dset)) return dset!
  return (
    ((trip.days[i] || { acts: [] }).acts || [])
      .map((a) => outfitFind(trip, 'act:' + a.id))
      .find((o) => ofText(o)) || null
  )
}

export function outfitDayText(trip: Trip, i: number): string {
  const dset = ofText(outfitFind(trip, 'day:' + i))
  if (dset) return dset
  const hit = ((trip.days[i] || { acts: [] }).acts || [])
    .map((a) => ofText(outfitFind(trip, 'act:' + a.id)))
    .find(Boolean)
  return hit || ''
}

/** Resolution rule for an activity: own set -> day set -> empty message. */
export function resolveActivityOutfit(trip: Trip, actId: string, dayIdx: number): string {
  return ofText(outfitFind(trip, 'act:' + actId)) || outfitDayText(trip, dayIdx) || 'Belum ada outfit'
}

/** Options for the outfit scope picker: every day and every activity. */
export function scopeOptions(trip: Trip) {
  return (trip.days || []).reduce<{ value: string; label: string; child: boolean; selectedLabel: string }[]>((acc, d, i) => {
    const dayLabel = 'Hari ' + (i + 1)
    const label = dayLabel + ' · ' + (d.title || d.date)
    acc.push({ value: 'day:' + i, label, child: false, selectedLabel: label })
    ;(d.acts || [])
      .slice()
      .sort((a, b) => (a.time || '99').localeCompare(b.time || '99'))
      .forEach((a) => {
        const label = ((a.time || '') + ' ' + a.title).trim()
        acc.push({ value: 'act:' + a.id, label, child: true, selectedLabel: dayLabel + ' · ' + label })
      })
    return acc
  }, [])
}

/* ---- overview warnings ("Perlu diperhatikan") ---- */
export type TripWarning =
  | { kind: 'packing', n: number }
  | { kind: 'overCat', cat: string, amount: string }
  | { kind: 'emptyDay', day: number, date: string }
  | { kind: 'unsplit', n: number }
  | { kind: 'joinReview', names: string[] }

export function tripWarnings(trip: Trip, me = ''): TripWarning[] {
  const out: TripWarning[] = []
  // money first: "bagi nanti" expenses keep everyone's balance unfinished
  const unsplit = pendingLines(trip).length
  if (unsplit > 0) out.push({ kind: 'unsplit', n: unsplit })
  const review = joinReviewOf(trip)
  if (review) out.push({ kind: 'joinReview', names: review.members.map((m) => m.name.split(' ')[0] || m.name) })
  const { reqLeft } = packingProgress(trip, me)
  if (reqLeft > 0) out.push({ kind: 'packing', n: reqLeft })
  categoryRows(trip).forEach((r) => {
    if (r.alloc > 0 && r.spent > r.alloc) out.push({ kind: 'overCat', cat: r.name, amount: r.exceedShort })
  })
  ;(trip.days || []).forEach((d, i) => {
    // a day without its own date is labelled "Hari N" already, so only real dates are added
    const date = d.date && !/^Hari \d+$/.test(d.date) ? d.date : ''
    if ((d.acts || []).length === 0) out.push({ kind: 'emptyDay', day: i + 1, date })
  })
  return out
}
