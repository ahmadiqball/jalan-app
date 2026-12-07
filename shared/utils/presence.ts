import type { Trip } from '../../app/types/domain'

/**
 * Who's coming, and on which days.
 *
 * Each member answers once per trip: ikut (y), mungkin (m) or tidak (n), and for
 * ikut / mungkin the days they come (days in the middle can be skipped). Only
 * "ikut" on a day counts: headcount, the cost split of that day's activities and
 * the seats a trip needs. A member who hasn't answered isn't counted.
 *
 * A trip where nobody has answered yet keeps the old meaning: everyone, every
 * day. The first answer switches the trip to answers.
 *
 * Pure and mutating where noted, so the store and the server's answer endpoint
 * run the same rule.
 */

export type Answer = 'y' | 'm' | 'n'
/** a member on one day: coming, maybe, not coming, or hasn't answered */
export type Presence = 'y' | 'm' | 'n' | 'q'

type T = Pick<Trip, 'members' | 'days'>

export const usesAnswers = (t: T) => (t.members || []).some((m) => !!m.rsvp)

export function presenceOf(t: T, dayIdx: number, memberId: string): Presence {
  if (!usesAnswers(t)) return 'y'
  const m = t.members.find((x) => x.id === memberId)
  if (!m?.rsvp) return 'q'
  const d = t.days[dayIdx]
  if (m.rsvp === 'y') return d?.going?.includes(memberId) ? 'y' : 'n'
  if (m.rsvp === 'm') return d?.maybe?.includes(memberId) ? 'm' : 'n'
  return 'n'
}

/** members counted on a day */
export function comingIds(t: T, dayIdx: number): string[] {
  return t.members.filter((m) => presenceOf(t, dayIdx, m.id) === 'y').map((m) => m.id)
}

/** the days (indexes) a member answered for */
export function answerDays(t: T, memberId: string): number[] {
  const m = t.members.find((x) => x.id === memberId)
  const out: number[] = []
  t.days.forEach((d, i) => {
    if (m?.rsvp === 'y' && d.going?.includes(memberId)) out.push(i)
    if (m?.rsvp === 'm' && d.maybe?.includes(memberId)) out.push(i)
  })
  return out
}

export interface AnswerEffect {
  /** activity titles this member was taken out of */
  acts: string[]
  /** rides (by activity) they lost a seat in */
  seats: number
}

/**
 * Record a member's answer and keep the days' activities in line:
 *  - recorded expenses split among "everyone" are pinned first, so paying
 *    history never shifts when someone's days change
 *  - on days they no longer come, they leave the activities that named them and
 *    every ride; activities for "everyone coming" follow by themselves
 */
export function applyAnswer(t: Pick<Trip, 'members' | 'days'>, memberId: string, answer: Answer | undefined, days: number[], note?: string): AnswerEffect {
  const effect: AnswerEffect = { acts: [], seats: 0 }
  const m = t.members.find((x) => x.id === memberId)
  if (!m) return effect

  // 1. pin recorded expenses to who they were split with until now
  t.days.forEach((d, i) => {
    const before = comingIds(t, i)
    for (const a of d.acts || []) {
      if (!(a.cost > 0 && a.paid) || a.participants || a.shares?.some((s) => s.amount > 0) || a.splitLater) continue
      a.participants = [...before]
    }
  })

  // 2. the answer itself
  m.rsvp = answer
  if (note !== undefined) m.note = note.trim() ? note : undefined
  const want = new Set(answer === 'y' || answer === 'm' ? days : [])
  t.days.forEach((d, i) => {
    const going = (d.going || []).filter((x) => x !== memberId)
    const maybe = (d.maybe || []).filter((x) => x !== memberId)
    if (want.has(i) && answer === 'y') going.push(memberId)
    if (want.has(i) && answer === 'm') maybe.push(memberId)
    d.going = going.length ? going : undefined
    d.maybe = maybe.length ? maybe : undefined
  })

  // 3. days they're not coming: out of named activities (not paid ones) and rides
  t.days.forEach((d, i) => {
    if (presenceOf(t, i, memberId) === 'y') return
    for (const a of d.acts || []) {
      if (a.participants?.includes(memberId) && !a.paid) {
        const next = a.participants.filter((x) => x !== memberId)
        a.participants = next.length ? next : undefined
        effect.acts.push(a.title || a.cat)
      }
      if (a.rides?.some((r) => r.people.includes(memberId))) {
        a.rides = a.rides.map((r) => ({ ...r, people: r.people.filter((x) => x !== memberId) }))
        effect.seats++
      }
    }
  })
  return effect
}

/** pin a single activity's split when it gets paid (so later answers don't move it) */
export function pinOnPaid(t: Pick<Trip, 'members' | 'days'>, dayIdx: number, actId: string): void {
  if (!usesAnswers(t)) return
  const a = t.days[dayIdx]?.acts.find((x) => x.id === actId)
  if (!a || a.participants || a.shares?.some((s) => s.amount > 0) || a.splitLater) return
  a.participants = comingIds(t, dayIdx)
}
