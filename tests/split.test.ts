import { describe, expect, it } from 'vitest'
import type { ManualExpense, Member, Trip } from '~/types/domain'
import { balances, currentPayers, evenPayers, fitPayers, freezeForJoin, pendingLines, personBreakdown, resolveJoinReview, splitLines, suggestTransfers } from '#shared/utils/split'

const member = (id: string, role: Member['role'] = 'Bisa ubah'): Member => ({ id, name: id, email: `${id}@x.id`, role, status: 'aktif' } as Member)
const expense = (id: string, amount: number, extra: Partial<ManualExpense> = {}): ManualExpense =>
  ({ id, cat: 'Lain', label: id, dayIdx: 0, amount, note: '', ...extra } as ManualExpense)
const trip = (members: Member[], manual: ManualExpense[], extra: Partial<Trip> = {}): Trip =>
  ({ id: 't1', members, manual, days: [], settlements: [], ...extra } as unknown as Trip)

const net = (t: Trip) => Object.fromEntries(balances(t).map((b) => [b.member.id, b.net]))
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)

describe('evenPayers / fitPayers', () => {
  it('splits whole rupiah and gives the remainder to the first people', () => {
    expect(evenPayers(['a', 'b', 'c'], 100)).toEqual([{ id: 'a', amount: 34 }, { id: 'b', amount: 33 }, { id: 'c', amount: 33 }])
  })
  it('scales to a new total and still adds up exactly', () => {
    const out = fitPayers([{ id: 'a', amount: 1 }, { id: 'b', amount: 2 }], 1000)
    expect(sum(out.map((p) => p.amount))).toBe(1000)
    expect(out[1]!.amount).toBeGreaterThan(out[0]!.amount)
  })
})

describe('balances', () => {
  const A = member('a', 'Pemilik'), B = member('b'), C = member('c')

  it('an equal split: payer gets back what the others owe', () => {
    const t = trip([A, B, C], [expense('e1', 300_000, { payers: [{ id: 'a', amount: 300_000 }] })])
    expect(net(t)).toEqual({ a: 200_000, b: -100_000, c: -100_000 })
  })

  it('custom shares take precedence over participants', () => {
    const t = trip([A, B], [expense('e1', 100_000, { payers: [{ id: 'b', amount: 100_000 }], shares: [{ id: 'a', amount: 70_000 }, { id: 'b', amount: 30_000 }], participants: ['b'] })])
    expect(net(t)).toEqual({ a: -70_000, b: 70_000 })
  })

  it('always sums to zero, even with rupiah that do not divide evenly', () => {
    const t = trip([A, B, C], [
      expense('e1', 100_001, { payers: [{ id: 'a', amount: 100_001 }] }),
      expense('e2', 55_555, { payers: [{ id: 'b', amount: 55_555 }], participants: ['b', 'c'] }),
    ])
    expect(Math.abs(sum(Object.values(net(t))))).toBeLessThanOrEqual(1)
  })

  it('"bagi nanti" stays out of balances and shows as pending', () => {
    const t = trip([A, B], [expense('e1', 50_000, { payers: [{ id: 'a', amount: 50_000 }], splitLater: true })])
    expect(net(t)).toEqual({ a: 0, b: 0 })
    expect(pendingLines(t).map((l) => l.id)).toEqual(['e1'])
  })

  it('a recorded payback settles the debt', () => {
    const t = trip([A, B], [expense('e1', 100_000, { payers: [{ id: 'a', amount: 100_000 }] })], {
      settlements: [{ id: 's1', from: 'b', to: 'a', amount: 50_000, at: '2026-11-29T00:00:00Z' }],
    })
    expect(net(t)).toEqual({ a: 0, b: 0 })
    expect(personBreakdown(t, 'b').net).toBe(0)
  })

  it('legacy expenses without payers count as paid by the owner', () => {
    const t = trip([A, B], [expense('e1', 100_000)])
    expect(net(t)).toEqual({ a: 50_000, b: -50_000 })
  })

  it('when the payer has left, the expense goes back to pending instead of crediting someone else', () => {
    const t = trip([A, B], [expense('e1', 90_000, { payers: [{ id: 'gone', amount: 90_000 }] })])
    expect(net(t)).toEqual({ a: 0, b: 0 })
    expect(pendingLines(t).map((l) => l.id)).toEqual(['e1'])
    // the edit form still starts from someone who is here
    expect(currentPayers(t, [{ id: 'gone', amount: 90_000 }], 90_000)).toEqual([{ id: 'a', amount: 90_000 }])
  })
})

describe('suggestTransfers', () => {
  it('zeroes every balance', () => {
    const A = member('a', 'Pemilik'), B = member('b'), C = member('c'), D = member('d')
    const t = trip([A, B, C, D], [
      expense('e1', 400_000, { payers: [{ id: 'a', amount: 400_000 }] }),
      expense('e2', 120_000, { payers: [{ id: 'b', amount: 120_000 }], participants: ['b', 'c'] }),
    ])
    const list = balances(t)
    const left = Object.fromEntries(list.map((b) => [b.member.id, b.net]))
    for (const tr of suggestTransfers(list)) { left[tr.from]! += tr.amount; left[tr.to]! -= tr.amount }
    for (const v of Object.values(left)) expect(Math.abs(v)).toBeLessThanOrEqual(1)
    expect(suggestTransfers(list).length).toBeLessThanOrEqual(3)
  })
})

describe('joining after expenses were recorded', () => {
  it('pins old "everyone" expenses to the people who were there, then shares the chosen ones', () => {
    const A = member('a', 'Pemilik'), B = member('b')
    const t = trip([A, B], [
      expense('e1', 100_000, { payers: [{ id: 'a', amount: 100_000 }] }),
      expense('e2', 60_000, { payers: [{ id: 'a', amount: 60_000 }] }),
    ])
    t.members.push(member('c'))
    freezeForJoin(t, ['c'])
    expect(net(t).c).toBe(0)
    expect(t.joinReview?.expenses).toEqual(['e1', 'e2'])

    resolveJoinReview(t, ['e2'])
    expect(t.joinReview).toBeUndefined()
    expect(net(t).c).toBe(-20_000)
    expect(splitLines(t).find((l) => l.id === 'e1')!.sharers).toEqual(['a', 'b'])
  })
})
