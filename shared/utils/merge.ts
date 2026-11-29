/**
 * Three-way merge of JSON documents (trips). `base` is what both sides started
 * from, `ours` the local edit, `theirs` what the server has now. Each side keeps
 * its own changes; when both changed the same scalar, ours wins (the person on
 * this device just made that edit).
 *
 *  - objects merge key by key
 *  - arrays of objects that all have an `id` merge by id (adds and deletes from
 *    both sides survive; order follows theirs, with our new items after)
 *  - arrays of primitives merge as sets (ticks like `doneBy`, `participants`)
 *  - other arrays (e.g. `days`, which have no id) merge by index when the length
 *    is unchanged on both sides, otherwise the side that changed the length wins
 */
export function merge3<T>(base: T, ours: T, theirs: T): T {
  return mergeValue(base, ours, theirs) as T
}

type Json = unknown
type Obj = Record<string, Json>

const isObj = (v: Json): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)
const same = (a: Json, b: Json) => a === b || JSON.stringify(a) === JSON.stringify(b)

function mergeValue(base: Json, ours: Json, theirs: Json): Json {
  if (same(ours, theirs)) return ours
  if (same(base, ours)) return theirs
  if (same(base, theirs)) return ours
  // both changed: merge structurally when the shapes allow it
  if (isObj(ours) && isObj(theirs)) return mergeObject(isObj(base) ? base : {}, ours, theirs)
  if (Array.isArray(ours) && Array.isArray(theirs)) {
    const b = Array.isArray(base) ? base : []
    if (hasIds(ours) && hasIds(theirs) && hasIds(b)) return mergeById(b as Obj[], ours as Obj[], theirs as Obj[])
    if (allPrimitive(ours) && allPrimitive(theirs) && allPrimitive(b)) return mergeSet(b, ours, theirs)
    if (ours.length === theirs.length && ours.length === b.length) return ours.map((o, i) => mergeValue(b[i], o, theirs[i]))
    return ours.length !== b.length ? ours : theirs
  }
  return ours
}

function mergeObject(base: Obj, ours: Obj, theirs: Obj): Obj {
  const out: Obj = {}
  for (const k of new Set([...Object.keys(theirs), ...Object.keys(ours)])) {
    const inO = k in ours
    const inT = k in theirs
    const inB = k in base
    if (inO && inT) out[k] = mergeValue(base[k], ours[k], theirs[k])
    else if (inO) { if (!inB || !same(base[k], ours[k])) out[k] = ours[k] } // they removed it: keep only if we changed it
    else if (inT) { if (!inB || !same(base[k], theirs[k])) out[k] = theirs[k] }
  }
  return out
}

const hasIds = (a: Json[]) => a.every((x) => isObj(x) && typeof x.id === 'string')
const allPrimitive = (a: Json[]) => a.every((x) => x === null || typeof x !== 'object')

function mergeById(base: Obj[], ours: Obj[], theirs: Obj[]): Obj[] {
  const byId = (a: Obj[]) => new Map(a.map((x) => [x.id as string, x]))
  const b = byId(base)
  const o = byId(ours)
  const out: Obj[] = []
  for (const t of theirs) {
    const id = t.id as string
    const mine = o.get(id)
    if (mine) out.push(mergeValue(b.get(id), mine, t) as Obj)
    // we deleted it; keep it only if they changed it since
    else if (!b.has(id) || !same(b.get(id), t)) out.push(t)
  }
  const inTheirs = new Set(theirs.map((t) => t.id as string))
  for (const mine of ours) {
    const id = mine.id as string
    if (inTheirs.has(id)) continue
    // new on our side, or they deleted it but we changed it
    if (!b.has(id) || !same(b.get(id), mine)) out.push(mine)
  }
  return out
}

function mergeSet(base: Json[], ours: Json[], theirs: Json[]): Json[] {
  const removed = new Set(base.filter((x) => !ours.includes(x)))
  const out = theirs.filter((x) => !removed.has(x))
  for (const x of ours) if (!base.includes(x) && !out.includes(x)) out.push(x)
  return out
}
