import { describe, expect, it } from 'vitest'
import type { Activity, Day, Trip } from '~/types/domain'
import { headcount, legMissing, legPeople, legsOf, peopleByFirstLeg, personOnLeg, rideInfo, vehicleDays } from '~/utils/transport'
import { answerDays, applyAnswer, comingIds, pinOnPaid, presenceOf } from '#shared/utils/presence'

const act = (id: string, extra: Partial<Activity> = {}): Activity => ({ id, time: '07.00', dur: 60, title: id, cat: 'Transport', place: '', cost: 0, note: '', ...extra })
const day = (acts: Activity[], extra: Partial<Day> = {}): Day => ({ date: '', long: '', title: '', outfit: '', acts, ...extra })
const member = (id: string) => ({ id, name: id, email: '', role: 'Bisa ubah' as const, status: 'aktif' as const })

function trip(days: Day[]): Trip {
  return {
    id: 't', name: '', place: '', mat: '', cover: '', dates: '', status: 'plan', people: 3, plan: 0,
    days, activeBudget: '', budgets: [], outfitSets: [], manual: [], packing: [],
    members: ['a', 'b', 'c'].map(member),
    vehicles: [{ id: 'v1', kind: 'mobil', name: 'Mobil Ahmad', seats: 7 }],
  }
}

describe('presence', () => {
  it('before anyone answers, everyone counts every day', () => {
    const t = trip([day([]), day([])])
    expect(presenceOf(t, 1, 'c')).toBe('y')
    expect(headcount(t, 0)).toEqual({ in: 3, maybe: 0, unanswered: 0 })
  })
  it('only ikut counts; unanswered is shown but not counted; days can be skipped', () => {
    const t = trip([day([]), day([]), day([])])
    applyAnswer(t, 'a', 'y', [0, 2])
    applyAnswer(t, 'b', 'm', [1])
    expect(presenceOf(t, 0, 'a')).toBe('y')
    expect(presenceOf(t, 1, 'a')).toBe('n')
    expect(presenceOf(t, 1, 'b')).toBe('m')
    expect(presenceOf(t, 0, 'c')).toBe('q')
    expect(headcount(t, 1)).toEqual({ in: 0, maybe: 1, unanswered: 1 })
    expect(comingIds(t, 2)).toEqual(['a'])
    expect(answerDays(t, 'a')).toEqual([0, 2])
    // changing the answer moves them between lists and drops empty ones
    applyAnswer(t, 'b', 'n', [])
    expect(t.days[1]!.maybe).toBeUndefined()
    expect(t.members.find((m) => m.id === 'b')!.rsvp).toBe('n')
  })
  it('a day they skip takes them out of that day\'s named activities and rides, not paid ones', () => {
    const t = trip([day([
      act('x', { rides: [{ id: 'r', vehicleId: 'v1', people: ['a', 'b'] }] }),
      act('food', { cat: 'Makan & minum', participants: ['a', 'b'] }),
      act('paid', { cat: 'Makan & minum', participants: ['a', 'c'], cost: 90, paid: true }),
    ]), day([])])
    for (const id of ['a', 'b', 'c']) applyAnswer(t, id, 'y', [0, 1])
    const e = applyAnswer(t, 'a', 'y', [1], 'nyusul')
    const [x, food, paid] = t.days[0]!.acts
    expect(x!.rides![0]!.people).toEqual(['b'])
    expect(food!.participants).toEqual(['b'])
    expect(paid!.participants).toEqual(['a', 'c'])
    expect(e).toEqual({ acts: ['food'], seats: 1 })
    expect(t.members[0]!.note).toBe('nyusul')
    // the Transport activity for "everyone coming" follows by itself
    expect(legPeople(t, legsOf(t)[0]!)).toEqual(['b', 'c'])
  })
  it('recorded expenses for everyone are pinned so answers never move them', () => {
    const t = trip([day([act('m', { cat: 'Makan & minum', cost: 90, paid: true }), act('u', { cat: 'Makan & minum', cost: 90 })])])
    applyAnswer(t, 'a', 'n', [])
    const [m, u] = t.days[0]!.acts
    expect(m!.participants).toEqual(['a', 'b', 'c'])
    expect(u!.participants).toBeUndefined()
    // paid later: split among who's coming then
    applyAnswer(t, 'b', 'y', [0])
    pinOnPaid(t, 0, 'u')
    expect(u!.participants).toEqual(['b'])
  })
})

describe('trips', () => {
  it('lists Transport activities by day, then time', () => {
    const t = trip([day([act('x', { time: '13.00' }), act('y', { time: '07.00' }), act('z', { cat: 'Makan & minum' })]), day([act('w')])])
    expect(legsOf(t).map((l) => l.act.id)).toEqual(['y', 'x', 'w'])
  })
  it('a trip is for everyone there that day, or its participants', () => {
    const t = trip([day([act('x')]), day([act('y', { participants: ['b'] })])])
    applyAnswer(t, 'a', 'y', [0, 1])
    applyAnswer(t, 'b', 'y', [0, 1])
    applyAnswer(t, 'c', 'y', [1])
    const [l0, l1] = legsOf(t)
    expect(legPeople(t, l0!)).toEqual(['a', 'b'])
    expect(legPeople(t, l1!)).toEqual(['b'])
  })
  it('flags people without a ride, unless nobody needs arranging', () => {
    const t = trip([day([act('x', { rides: [{ id: 'r', vehicleId: 'v1', people: ['a'] }] }), act('y', { noRides: true })])])
    const [l0, l1] = legsOf(t)
    expect(legMissing(t, l0!)).toEqual(['b', 'c'])
    expect(legMissing(t, l1!)).toEqual([])
    expect(personOnLeg(t, l0!, 'a')).toMatchObject({ id: 'r' })
    expect(personOnLeg(t, l0!, 'b')).toBe('missing')
    expect(personOnLeg(t, l1!, 'b')).toBe('self')
  })
  it('names group vehicles and one-off rides', () => {
    const t = trip([])
    expect(rideInfo(t, { id: 'r', vehicleId: 'v1', people: [] })).toEqual({ kind: 'mobil', tag: 'Mobil', name: 'Mobil Ahmad', seats: 7 })
    expect(rideInfo(t, { id: 'r', kind: 'kereta', name: 'Kereta pagi', people: [] })).toEqual({ kind: 'kereta', tag: 'Kereta', name: 'Kereta pagi' })
  })
  it('knows which days a vehicle is used and sorts people by their first trip', () => {
    const t = trip([day([act('x', { participants: ['b'], rides: [{ id: 'r', vehicleId: 'v1', people: ['b'] }] })]), day([act('y', { participants: ['a', 'b'] })])])
    expect([...vehicleDays(t, 'v1')]).toEqual([0])
    expect(peopleByFirstLeg(t).map((m) => m.id)).toEqual(['b', 'a', 'c'])
  })
})
