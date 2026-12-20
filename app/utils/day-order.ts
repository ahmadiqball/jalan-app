import type { Day, Trip } from '~/types/domain'

/**
 * Moving and removing days. A day's place is its date (start date + position),
 * so what moves is the plan for that day: name, story, outfit note and activities,
 * plus what points at the day by position: outfit sets ("day:<i>") and manual
 * expenses (dayIdx). Who is coming (going/maybe) answers "who joins on this date",
 * so it stays with the date, like the date labels themselves.
 */
type Shape = Pick<Trip, 'days' | 'outfitSets' | 'manual'>

/** the per-date fields that stay in place */
function keepDate(target: Day, dateDay: Day): Day {
  const out: Day = { ...target, date: dateDay.date, long: dateDay.long }
  delete out.going
  delete out.maybe
  if (dateDay.going) out.going = dateDay.going
  if (dateDay.maybe) out.maybe = dateDay.maybe
  return out
}

/** old position -> new position (or -1 when the day is gone) */
function remap(t: Shape, newIdx: (old: number) => number) {
  t.outfitSets = t.outfitSets.flatMap((o) => {
    if (!o.scope.startsWith('day:')) return [o]
    const n = newIdx(Number(o.scope.slice(4)))
    return n < 0 ? [] : [{ ...o, scope: 'day:' + n }]
  })
  t.manual = t.manual.map((m) => ({ ...m, dayIdx: newIdx(m.dayIdx) }))
}

/** Move the plan of day `from` to position `to`; the days in between shift by one. */
export function moveDayIn(t: Shape, from: number, to: number): void {
  const n = t.days.length
  if (from === to || from < 0 || to < 0 || from >= n || to >= n) return
  const order = t.days.map((_, i) => i)
  order.splice(to, 0, order.splice(from, 1)[0]!)
  const pos = new Array<number>(n)
  order.forEach((old, i) => { pos[old] = i })
  t.days = order.map((old, i) => keepDate(t.days[old]!, t.days[i]!))
  remap(t, (old) => (old >= 0 && old < n ? pos[old]! : old))
}

/**
 * Remove day `idx` and its activities; the trip ends a day earlier. Its outfit sets
 * go with it; manual expenses logged on it are kept on the day before (or the new
 * first day), since money records shouldn't vanish with a plan.
 */
export function removeDayIn(t: Shape, idx: number): void {
  const n = t.days.length
  if (n <= 1 || idx < 0 || idx >= n) return
  const dates = t.days.slice(0, n - 1)
  const rest = t.days.filter((_, i) => i !== idx)
  t.days = rest.map((d, i) => keepDate(d, dates[i]!))
  t.outfitSets = t.outfitSets.filter((o) => o.scope !== 'day:' + idx)
  // old positions: the day before, or for the first day the one after (which becomes day 1)
  const home = idx > 0 ? idx - 1 : 1
  t.manual = t.manual.map((m) => (m.dayIdx === idx ? { ...m, dayIdx: home } : m))
  remap(t, (old) => (old > idx ? old - 1 : old))
}
