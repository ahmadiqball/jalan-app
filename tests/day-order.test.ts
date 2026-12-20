import { describe, expect, it } from 'vitest'
import { moveDayIn, removeDayIn } from '../app/utils/day-order'
import type { Day, ManualExpense, OutfitSet } from '../app/types/domain'

/** Four dated days A-D; each with an outfit set, a manual expense, and its own presence answers. */
function trip() {
  const days: Day[] = ['A', 'B', 'C', 'D'].map((x, i) => ({
    date: `d${i}`, long: `long${i}`, title: x, outfit: '', acts: [{ id: 'act' + x } as Day['acts'][number]],
    going: ['m' + i],
  }))
  const outfitSets = ['A', 'B', 'C', 'D'].map((x, i) => ({ id: 'o' + x, scope: 'day:' + i, top: x, bottom: '', shoes: '', other: '' } as OutfitSet))
  outfitSets.push({ id: 'oAct', scope: 'act:actA', top: '', bottom: '', shoes: '', other: '' } as OutfitSet)
  const manual = ['A', 'B', 'C', 'D'].map((x, i) => ({ id: 'e' + x, title: x, cat: '', dayIdx: i, amount: 1, note: '' } as ManualExpense))
  return { days, outfitSets, manual }
}
const titles = (t: ReturnType<typeof trip>) => t.days.map((d) => d.title).join('')
const outfitAt = (t: ReturnType<typeof trip>, i: number) => t.outfitSets.find((o) => o.scope === 'day:' + i)?.top
const expenseAt = (t: ReturnType<typeof trip>, i: number) => t.manual.filter((m) => m.dayIdx === i).map((m) => m.title).join('')

describe('moveDayIn', () => {
  it('swaps neighbours: the plan moves, the date and who is coming stay', () => {
    const t = trip()
    moveDayIn(t, 1, 2)
    expect(titles(t)).toBe('ACBD')
    expect(t.days.map((d) => d.date)).toEqual(['d0', 'd1', 'd2', 'd3'])
    expect(t.days.map((d) => d.going)).toEqual([['m0'], ['m1'], ['m2'], ['m3']])
    expect(t.days[2]!.acts[0]!.id).toBe('actB')
    expect([outfitAt(t, 1), outfitAt(t, 2)]).toEqual(['C', 'B'])
    expect([expenseAt(t, 1), expenseAt(t, 2)]).toEqual(['C', 'B'])
  })

  it('moves far: the days in between shift by one, activity outfits untouched', () => {
    const t = trip()
    moveDayIn(t, 0, 3)
    expect(titles(t)).toBe('BCDA')
    expect([0, 1, 2, 3].map((i) => outfitAt(t, i)).join('')).toBe('BCDA')
    expect([0, 1, 2, 3].map((i) => expenseAt(t, i)).join('')).toBe('BCDA')
    expect(t.outfitSets.find((o) => o.id === 'oAct')!.scope).toBe('act:actA')
    moveDayIn(t, 3, 0)
    expect(titles(t)).toBe('ABCD')
  })

  it('ignores moves out of range or onto itself', () => {
    const t = trip()
    for (const [a, b] of [[1, 1], [-1, 2], [0, 4], [4, 0]]) moveDayIn(t, a!, b!)
    expect(titles(t)).toBe('ABCD')
  })
})

describe('removeDayIn', () => {
  it('later plans move up a date; outfit sets go with the day; its expenses stay on the day before', () => {
    const t = trip()
    removeDayIn(t, 1)
    expect(titles(t)).toBe('ACD')
    expect(t.days.map((d) => d.date)).toEqual(['d0', 'd1', 'd2'])
    expect(t.days.map((d) => d.going)).toEqual([['m0'], ['m1'], ['m2']])
    expect([0, 1, 2].map((i) => outfitAt(t, i)).join('')).toBe('ACD')
    expect(t.outfitSets.some((o) => o.id === 'oB')).toBe(false)
    expect([0, 1, 2].map((i) => expenseAt(t, i))).toEqual(['AB', 'C', 'D'])
  })

  it('removing the first day keeps its expenses on the new first day', () => {
    const t = trip()
    removeDayIn(t, 0)
    expect(titles(t)).toBe('BCD')
    expect([0, 1, 2].map((i) => expenseAt(t, i))).toEqual(['AB', 'C', 'D'])
  })

  it('never removes the last remaining day', () => {
    const t = trip()
    t.days = t.days.slice(0, 1)
    removeDayIn(t, 0)
    expect(t.days).toHaveLength(1)
  })
})
