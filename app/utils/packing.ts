import type { PackGroup, PackItem, Trip } from '~/types/domain'
import type { PackRecItem } from '~/types/content'
import { budgetCatOf } from '~/utils/categories'

/**
 * Barang (packing), per person.
 *
 * Personal items (baju, powerbank) are ticked by each member for themselves:
 * Ridha packing his powerbank says nothing about Aldo's. Shared items (P3K,
 * speaker) exist once per trip and one member brings them. "Perlu beli" is
 * per member too: it's the moment a buy link is useful.
 */

/** Packed, from `me`'s point of view. */
export function isPacked(item: PackItem, me: string): boolean {
  if (item.shared) return !!item.done
  // before per-person ticks existed, one tick covered the whole trip
  return item.doneBy ? item.doneBy.includes(me) : !!item.done
}

/** Still to buy, from `me`'s point of view (shared: anyone flagged it). */
export function needsBuy(item: PackItem, me: string): boolean {
  if (item.shared) return !!item.buyBy?.length
  return !!item.buyBy?.includes(me)
}

/** Flip `me`'s packed tick (mutates). `allIds` seeds per-person ticks from a legacy one. */
export function togglePacked(item: PackItem, me: string, allIds: string[]): void {
  if (item.shared || !me) {
    item.done = !item.done
    return
  }
  const ticked = new Set(item.doneBy ?? (item.done ? allIds : []))
  if (ticked.has(me)) ticked.delete(me)
  else ticked.add(me)
  item.doneBy = [...ticked]
  // packing it settles "perlu beli"
  if (ticked.has(me)) item.buyBy = item.buyBy?.filter((x) => x !== me)
}

export function toggleBuy(item: PackItem, me: string): void {
  const set = new Set(item.buyBy || [])
  if (set.has(me)) set.delete(me)
  else set.add(me)
  item.buyBy = set.size ? [...set] : undefined
}

export interface PackProgress {
  /** items that are mine to pack: personal ones + shared ones I bring */
  total: number
  done: number
  reqLeft: number
  /** shared items: how many have someone bringing them */
  shared: number
  sharedAssigned: number
  buy: number
}

export function personalPackProgress(trip: Pick<Trip, 'packing'>, me: string): PackProgress {
  const all = (trip.packing || []).flatMap((g) => g.items)
  const mine = all.filter((i) => !i.shared || i.bringer === me || !i.bringer)
  const shared = all.filter((i) => i.shared)
  return {
    total: mine.length,
    done: mine.filter((i) => isPacked(i, me)).length,
    reqLeft: mine.filter((i) => i.req && !isPacked(i, me)).length,
    shared: shared.length,
    sharedAssigned: shared.filter((i) => i.bringer).length,
    buy: all.filter((i) => needsBuy(i, me)).length,
  }
}

/* ---- the Kelana catalog ---- */

/** Does a catalog item fit this trip (type + activities)? */
export function recFits(r: PackRecItem, trip: Pick<Trip, 'mat' | 'days'>): boolean {
  if (r.mats?.length && !r.mats.includes(trip.mat)) return false
  if (r.cats?.length) {
    const cats = new Set((trip.days || []).flatMap((d) => d.acts.map((a) => budgetCatOf(a.cat))))
    if (!r.cats.some((c) => cats.has(c))) return false
  }
  return true
}

/** The starter list for a trip: catalog items marked "daftar awal" that fit it. */
export function starterFor(recs: PackRecItem[], trip: Pick<Trip, 'mat' | 'days'>): PackRecItem[] {
  return recs.filter((r) => r.starter && r.label.trim() && recFits(r, trip))
}

/** A trip item made from a catalog item (no id yet). */
export function itemFromRec(r: PackRecItem): Omit<PackItem, 'id'> {
  return { label: r.label, req: !!r.req, done: false, recId: r.id, ...(r.shared ? { shared: true } : {}) }
}

/** Group name a catalog item goes under. */
export const recGroup = (r: PackRecItem) => r.groups?.[0] || 'Lain-lain'

/** Group catalog items into PackGroups, keeping first-seen group order. */
export function groupRecs(recs: PackRecItem[], newId: () => string): PackGroup[] {
  const out: PackGroup[] = []
  for (const r of recs) {
    let g = out.find((x) => x.name === recGroup(r))
    if (!g) { g = { name: recGroup(r), items: [] }; out.push(g) }
    g.items.push({ ...itemFromRec(r), id: newId() })
  }
  return out
}

/** Where a catalog item's buy link goes: through Kelana so it can be updated and counted. */
export const goUrl = (recId: string) => `/go/${encodeURIComponent(recId)}`
