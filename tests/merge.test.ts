import { describe, expect, it } from 'vitest'
import { merge3 } from '#shared/utils/merge'

describe('merge3', () => {
  it('keeps both sides\' changes to different fields', () => {
    expect(merge3({ a: 1, b: 1 }, { a: 2, b: 1 }, { a: 1, b: 3 })).toEqual({ a: 2, b: 3 })
  })

  it('ours wins when both changed the same scalar', () => {
    expect(merge3({ name: 'x' }, { name: 'mine' }, { name: 'theirs' })).toEqual({ name: 'mine' })
  })

  it('merges id lists: adds from both sides, deletes from both sides', () => {
    const base = { s: [{ id: '1', v: 1 }, { id: '2', v: 1 }] }
    const ours = { s: [{ id: '1', v: 1 }, { id: '3', v: 1 }] } // deleted 2, added 3
    const theirs = { s: [{ id: '1', v: 9 }, { id: '2', v: 1 }, { id: '4', v: 1 }] } // edited 1, added 4
    expect(merge3(base, ours, theirs)).toEqual({ s: [{ id: '1', v: 9 }, { id: '4', v: 1 }, { id: '3', v: 1 }] })
  })

  it('merges tick lists as sets (two people ticking at once)', () => {
    expect(merge3({ doneBy: ['a'] }, { doneBy: ['a', 'ridha'] }, { doneBy: ['a', 'aldo'] })).toEqual({ doneBy: ['a', 'aldo', 'ridha'] })
    expect(merge3({ doneBy: ['a', 'b'] }, { doneBy: ['b'] }, { doneBy: ['a', 'b', 'c'] })).toEqual({ doneBy: ['b', 'c'] })
  })

  it('merges days by index and the activities inside them by id', () => {
    const base = { days: [{ title: 'D1', acts: [{ id: 'x', paid: false }] }, { title: 'D2', acts: [] }] }
    const ours = { days: [{ title: 'D1', acts: [{ id: 'x', paid: true }] }, { title: 'D2', acts: [] }] }
    const theirs = { days: [{ title: 'D1', acts: [{ id: 'x', paid: false }] }, { title: 'Pantai', acts: [{ id: 'y', paid: false }] }] }
    expect(merge3(base, ours, theirs)).toEqual({
      days: [{ title: 'D1', acts: [{ id: 'x', paid: true }] }, { title: 'Pantai', acts: [{ id: 'y', paid: false }] }],
    })
  })

  it('a field one side removed stays removed unless the other side changed it', () => {
    expect(merge3({ a: 1, b: 1 }, { a: 1 }, { a: 1, b: 1, c: 2 })).toEqual({ a: 1, c: 2 })
    expect(merge3({ a: 1, b: 1 }, { a: 1 }, { a: 1, b: 5 })).toEqual({ a: 1, b: 5 })
  })

  it('a payback recorded on one phone survives a packing tick on the other', () => {
    const base = { settlements: [], packing: [{ name: 'Umum', items: [{ id: 'p', doneBy: [] as string[] }] }] }
    const ours = { ...base, settlements: [{ id: 's1', from: 'b', to: 'a', amount: 5 }] }
    const theirs = { ...base, packing: [{ name: 'Umum', items: [{ id: 'p', doneBy: ['aldo'] }] }] }
    const out = merge3<typeof base>(base, ours as typeof base, theirs)
    expect(out.settlements).toHaveLength(1)
    expect(out.packing[0]!.items[0]!.doneBy).toEqual(['aldo'])
  })
})
