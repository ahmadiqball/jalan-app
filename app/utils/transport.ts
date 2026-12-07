import type { Activity, Member, OnceKind, Ride, Trip, Vehicle } from '~/types/domain'
import { presenceOf } from '#shared/utils/presence'

/* ---- who is there which day (rules in shared/utils/presence) ---- */

/** members counted on a day (answered "ikut" for it; everyone before anyone answered) */
export function dayPeople(trip: Trip, dayIdx: number): Member[] {
  return trip.members.filter((m) => presenceOf(trip, dayIdx, m.id) === 'y')
}

export function headcount(trip: Trip, dayIdx: number): { in: number; maybe: number; unanswered: number } {
  let n = 0
  let maybe = 0
  let unanswered = 0
  for (const m of trip.members) {
    const p = presenceOf(trip, dayIdx, m.id)
    if (p === 'y') n++
    else if (p === 'm') maybe++
    else if (p === 'q') unanswered++
  }
  return { in: n, maybe, unanswered }
}

/* ---- trips (Transport activities) ---- */

export const isTransport = (a: Pick<Activity, 'cat'>) => a.cat === 'Transport'

export interface Leg {
  dayIdx: number
  act: Activity
}

/** every Transport activity, earliest first */
export function legsOf(trip: Trip): Leg[] {
  const out: Leg[] = []
  trip.days.forEach((d, dayIdx) => {
    d.acts
      .filter(isTransport)
      .slice()
      .sort((a, b) => (a.time || '99').localeCompare(b.time || '99'))
      .forEach((act) => out.push({ dayIdx, act }))
  })
  return out
}

/** who takes this trip: its participants, or everyone there that day */
export function legPeople(trip: Trip, leg: Leg): string[] {
  const there = dayPeople(trip, leg.dayIdx).map((m) => m.id)
  if (!leg.act.participants) return there
  const known = new Set(trip.members.map((m) => m.id))
  return leg.act.participants.filter((id) => known.has(id))
}

/** people on the trip who aren't in any ride yet ("tidak perlu diatur" = nobody) */
export function legMissing(trip: Trip, leg: Leg): string[] {
  if (leg.act.noRides) return []
  const seated = new Set((leg.act.rides || []).flatMap((r) => r.people))
  return legPeople(trip, leg).filter((id) => !seated.has(id))
}

/** not arranged yet: no rides and not marked "tidak perlu diatur" */
export const legUnset = (leg: Leg) => !leg.act.noRides && !(leg.act.rides || []).length

export const ONCE_LABEL: Record<OnceKind, string> = {
  kereta: 'Kereta',
  pesawat: 'Pesawat',
  travel: 'Travel / bus',
  kapal: 'Kapal',
  ojek: 'Ojek / taksi',
}
export const KIND_ICON: Record<string, string> = {
  mobil: 'i-lucide-car',
  motor: 'i-lucide-bike',
  kereta: 'i-lucide-train-front',
  pesawat: 'i-lucide-plane',
  travel: 'i-lucide-bus',
  kapal: 'i-lucide-ship',
  ojek: 'i-lucide-car-taxi-front',
}

export function vehicleOf(trip: Trip, ride: Ride): Vehicle | undefined {
  return ride.vehicleId ? (trip.vehicles || []).find((v) => v.id === ride.vehicleId) : undefined
}

/** what to call a ride: { kind tag, name, seats (group vehicles only) } */
export function rideInfo(trip: Trip, ride: Ride): { kind: string; tag: string; name: string; seats?: number } {
  const v = vehicleOf(trip, ride)
  if (v) return { kind: v.kind, tag: v.kind === 'mobil' ? 'Mobil' : 'Motor', name: v.name, seats: v.seats }
  const k = ride.kind || 'travel'
  return { kind: k, tag: ONCE_LABEL[k].split(' / ')[0]!, name: ride.name?.trim() || ONCE_LABEL[k] }
}

/** the ride a member is in on a trip, 'missing' when they need one, null when it isn't their trip */
export function personOnLeg(trip: Trip, leg: Leg, memberId: string): Ride | 'missing' | 'self' | null {
  if (!legPeople(trip, leg).includes(memberId)) return null
  const r = (leg.act.rides || []).find((x) => x.people.includes(memberId))
  if (r) return r
  return leg.act.noRides ? 'self' : 'missing'
}

/** days (indexes) a group vehicle is used on */
export function vehicleDays(trip: Trip, vehicleId: string): Set<number> {
  const out = new Set<number>()
  for (const l of legsOf(trip)) if ((l.act.rides || []).some((r) => r.vehicleId === vehicleId)) out.add(l.dayIdx)
  return out
}

/** per-person table: members sorted by their first trip, then by name */
export function peopleByFirstLeg(trip: Trip, legs: Leg[] = legsOf(trip)): Member[] {
  const first = (m: Member) => {
    const i = legs.findIndex((l) => legPeople(trip, l).includes(m.id))
    return i < 0 ? Infinity : i
  }
  return trip.members
    .map((m, i) => ({ m, i, f: first(m) }))
    .sort((a, b) => a.f - b.f || a.i - b.i)
    .map((x) => x.m)
}

/** how many people still need a ride, across all trips */
export function missingCount(trip: Trip, legs: Leg[] = legsOf(trip)): number {
  return legs.reduce((n, l) => n + legMissing(trip, l).length, 0)
}

/** a fixed soft colour per group vehicle, so people sharing one read as a group */
const TINTS = ['#DBEEF0', '#EFE6F7', '#FBEEDD', '#E3EFD9', '#DFE9F6', '#F8E1E7', '#F3EBC9', '#E0F0EA']
export function rideTint(trip: Trip, ride: Ride): string {
  if (!ride.vehicleId) return '#F1EEE1'
  const i = (trip.vehicles || []).findIndex((v) => v.id === ride.vehicleId)
  return TINTS[(i < 0 ? 0 : i) % TINTS.length]!
}

/** a short name for chips: "Rina", but "Bang Andi" stays whole (titles like Bang, Mbak, Pak) */
const TITLES = /^(bang|bg|mas|mbak|mba|kak|ka|pak|bu|bapak|ibu|om|tante|bli|uda|teh|aa|cak|ning)$/i
export function shortName(name: string): string {
  const w = name.trim().split(/\s+/)
  if (w.length > 1 && TITLES.test(w[0]!)) return w[0] + ' ' + w[1]
  return w[0] || name
}
