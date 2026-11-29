import { describe, expect, it } from 'vitest'
import type { PackItem } from '~/types/domain'
import { isPacked, needsBuy, personalPackProgress, toggleBuy, togglePacked } from '~/utils/packing'

const item = (extra: Partial<PackItem> = {}): PackItem => ({ id: 'p1', label: 'Powerbank', req: true, done: false, ...extra })

describe('packing ticks', () => {
  it('personal items are ticked per person', () => {
    const i = item()
    togglePacked(i, 'ridha', ['ridha', 'aldo'])
    expect(isPacked(i, 'ridha')).toBe(true)
    expect(isPacked(i, 'aldo')).toBe(false)
  })

  it('a legacy whole-trip tick becomes everyone\'s, and unticking only clears mine', () => {
    const i = item({ done: true })
    togglePacked(i, 'ridha', ['ridha', 'aldo'])
    expect(isPacked(i, 'ridha')).toBe(false)
    expect(isPacked(i, 'aldo')).toBe(true)
  })

  it('shared items have a single tick', () => {
    const i = item({ shared: true })
    togglePacked(i, 'ridha', ['ridha', 'aldo'])
    expect(isPacked(i, 'aldo')).toBe(true)
  })

  it('packing an item clears my "perlu beli"', () => {
    const i = item()
    toggleBuy(i, 'ridha')
    expect(needsBuy(i, 'ridha')).toBe(true)
    togglePacked(i, 'ridha', ['ridha'])
    expect(needsBuy(i, 'ridha')).toBe(false)
  })

  it('progress counts my items and shared ones I bring', () => {
    const packing = [{ name: 'Umum', items: [item({ id: 'a' }), item({ id: 'b', shared: true, bringer: 'aldo' }), item({ id: 'c', shared: true, bringer: 'ridha', done: true })] }]
    const p = personalPackProgress({ packing } as never, 'ridha')
    expect(p.total).toBe(2)
    expect(p.done).toBe(1)
    expect(p.sharedAssigned).toBe(2)
  })
})
