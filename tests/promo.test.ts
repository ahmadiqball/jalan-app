import { describe, expect, it, vi } from 'vitest'
import { CODE_ALPHABET, cleanSocials, codeStatus, generateCode, isValidCode, normalizeCode, validateCodeInput, wibDay, wibEndExclusive, wibLastDay, wibStart, type PromoCodeInput } from '../shared/utils/promo'
import { creditValue, nextSubscription, switchCredit } from '../shared/utils/plans'
import type { BillingOrder, BillingRepository } from '../server/repositories/types'
import { applyPayment, freePayment, isFreeOrder, newOrderId } from '../server/utils/billing'

const DAY = 86400_000

describe('codes', () => {
  it('normalises like the database and generates without look-alikes', () => {
    expect(normalizeCode(' rina-10 ')).toBe('RINA10')
    expect(normalizeCode(12)).toBe('')
    expect(isValidCode('ABC')).toBe(false)
    expect(isValidCode('KELANAAWAL')).toBe(true)
    const c = generateCode()
    expect(c).toHaveLength(8)
    expect([...c].every((ch) => CODE_ALPHABET.includes(ch))).toBe(true)
    expect(CODE_ALPHABET).not.toMatch(/[01OIL]/)
  })
  it('free order ids are KLNP, letters and digits, at most 30', () => {
    const id = newOrderId('free')
    expect(id).toMatch(/^KLNP[A-Z0-9]{1,26}$/)
    expect(isFreeOrder(id)).toBe(true)
    expect(isFreeOrder(newOrderId('doku'))).toBe(false)
  })
})

describe('WIB dates', () => {
  it('a code starts at 00:00 WIB and ends at 00:00 WIB after its last day', () => {
    expect(wibStart('2027-01-01')).toBe('2026-12-31T17:00:00.000Z')
    expect(wibEndExclusive('2027-01-31')).toBe('2027-01-31T17:00:00.000Z')
    expect(wibLastDay(wibEndExclusive('2027-01-31'))).toBe('2027-01-31')
    expect(wibDay(wibStart('2027-01-01'))).toBe('2027-01-01')
  })
  it('status at the edges', () => {
    const c = { active: true, startsAt: wibStart('2027-01-01'), endsAt: wibEndExclusive('2027-01-31'), maxUses: 2 }
    const s = { paidUses: 0, holding: 0 }
    expect(codeStatus(c, s, new Date('2026-12-31T16:59:59Z'))).toBe('scheduled')
    expect(codeStatus(c, s, new Date('2026-12-31T17:00:00Z'))).toBe('active')
    expect(codeStatus(c, s, new Date('2027-01-31T16:59:59Z'))).toBe('active')
    expect(codeStatus(c, s, new Date('2027-01-31T17:00:00Z'))).toBe('ended')
    expect(codeStatus(c, { paidUses: 1, holding: 1 }, new Date('2027-01-10T00:00:00Z'))).toBe('used_up')
    expect(codeStatus({ ...c, active: false }, s, new Date('2027-01-10T00:00:00Z'))).toBe('off')
  })
})

describe('admin form rules', () => {
  const base: PromoCodeInput = { code: 'KELANA10', name: 'Launch', referrerId: null, discountType: 'percent', discountValue: 10, maxDiscount: null, plans: null, periods: null, startDate: null, endDate: null, maxUses: null, maxUsesPerUser: 1, newUsersOnly: false, active: true }
  it('accepts a normal code and refuses bad ones', () => {
    expect(validateCodeInput(base)).toEqual({})
    expect(validateCodeInput({ ...base, discountValue: 101 })).toHaveProperty('discountValue')
    expect(validateCodeInput({ ...base, discountType: 'amount', discountValue: 500 })).toHaveProperty('discountValue')
    expect(validateCodeInput({ ...base, discountType: 'amount', discountValue: 5000, maxDiscount: 1000 })).toHaveProperty('maxDiscount')
    expect(validateCodeInput({ ...base, discountValue: 100, maxUsesPerUser: null })).toHaveProperty('maxUsesPerUser')
    expect(validateCodeInput({ ...base, plans: [] })).toHaveProperty('plans')
    expect(validateCodeInput({ ...base, startDate: '2027-02-01', endDate: '2027-01-01' })).toHaveProperty('endDate')
  })
  it('stores social handles without @ or a profile URL', () => {
    expect(cleanSocials({ instagram: '@rina.trip', x: 'https://x.com/rina/', tiktok: '  ', other: 'no' })).toEqual({ instagram: 'rina.trip', x: 'rina' })
  })
})

describe('plan-switch credit: the unused part of what was paid', () => {
  const now = new Date('2027-03-01T00:00:00Z')
  const sub = (over: object) => ({ plan: 'lite' as const, expiresAt: new Date(now.getTime() + 335 * DAY).toISOString(), creditPool: 149000, creditFrom: new Date(now.getTime() - 30 * DAY).toISOString(), ...over })

  it('a year of Lite with 335 of 365 days left becomes 70 days of Premium', () => {
    expect(creditValue(sub({}), now)).toBe(Math.floor(149000 * 335 / 365))
    expect(switchCredit(sub({}), 'premium', now)).toMatchObject({ daysLeft: 335, extraDays: 70 })
  })
  it('monthly buyers get the same as before; free time gives nothing', () => {
    const month = { plan: 'lite' as const, expiresAt: new Date(now.getTime() + 20 * DAY).toISOString(), creditPool: 20000, creditFrom: new Date(now.getTime() - 10 * DAY).toISOString() }
    expect(switchCredit(month, 'plus', now).extraDays).toBe(12)
    expect(switchCredit(sub({ creditPool: 0 }), 'premium', now).extraDays).toBe(0)
    expect(switchCredit(sub({ creditPool: null, creditFrom: null }), 'premium', now).extraDays).toBe(0)
  })
  it('every purchase restarts the count with what is left plus what was paid', () => {
    const up = nextSubscription(sub({}), { plan: 'premium', period: '1m', amount: 59000 }, now)
    expect(up.credit).toBe(Math.floor(149000 * 335 / 365))
    expect(up.sub.plan).toBe('premium')
    expect(up.sub.creditPool).toBe(up.credit + 59000)
    expect(up.sub.creditFrom).toBe(now.toISOString())
    // same plan: extends from the old end, no credit used
    const same = nextSubscription(sub({}), { plan: 'lite', period: '1m', amount: 20000 }, now)
    expect(same.credit).toBe(0)
    expect(Date.parse(same.sub.expiresAt)).toBeGreaterThan(Date.parse(sub({}).expiresAt))
    // first purchase
    const first = nextSubscription(null, { plan: 'plus', period: '3m', amount: 89000 }, now)
    expect(first.sub).toMatchObject({ plan: 'plus', creditPool: 89000 })
  })
  it('an old lower-plan order paid late adds days to the current plan instead of switching down', () => {
    const prem = { plan: 'premium' as const, expiresAt: new Date(now.getTime() + 10 * DAY).toISOString(), creditPool: 59000, creditFrom: new Date(now.getTime() - 20 * DAY).toISOString() }
    const late = nextSubscription(prem, { plan: 'lite', period: '1m', amount: 20000 }, now)
    expect(late.sub.plan).toBe('premium')
    expect(Date.parse(late.sub.expiresAt) - Date.parse(prem.expiresAt)).toBe(Math.ceil(20000 * 30 / 59000) * DAY)
    // a free one counts by its list price, as the code promised
    const free = nextSubscription(prem, { plan: 'lite', period: '1m', amount: 0, listAmount: 20000 }, now)
    expect(Date.parse(free.sub.expiresAt) - Date.parse(prem.expiresAt)).toBe(Math.ceil(20000 * 30 / 59000) * DAY)
    expect(free.sub.creditPool).toBe(Math.floor(59000 * 10 / 30))
  })
})

describe('activation', () => {
  const order: BillingOrder = { id: 'KLND9', userId: 'u', plan: 'premium', period: '1m', amount: 59000, status: 'pending' }
  it('retries when another payment changed the plan first, and records the credit used', async () => {
    const now = new Date('2027-03-01T00:00:00Z')
    const lite = { plan: 'lite' as const, expiresAt: new Date(now.getTime() + 15 * DAY).toISOString(), creditPool: 20000, creditFrom: new Date(now.getTime() - 15 * DAY).toISOString() }
    const saveSubscription = vi.fn().mockResolvedValueOnce(false).mockResolvedValue(true)
    const recordCredit = vi.fn().mockResolvedValue(undefined)
    const repo = { markPaid: vi.fn().mockResolvedValue(true), getSubscription: vi.fn().mockResolvedValue(lite), saveSubscription, recordCredit } as unknown as BillingRepository
    expect(await applyPayment(repo, order, { orderId: 'KLND9', amount: 59000, state: 'paid' }, now)).toBe('paid')
    expect(saveSubscription).toHaveBeenCalledTimes(2)
    expect(saveSubscription.mock.calls[1]![2]).toBe(lite)
    expect(recordCredit).toHaveBeenCalledWith('KLND9', 10000)
  })
  it('gives up and reopens the order when the plan keeps changing', async () => {
    const reopenOrder = vi.fn()
    const repo = { markPaid: vi.fn().mockResolvedValue(true), getSubscription: vi.fn().mockResolvedValue(null), saveSubscription: vi.fn().mockResolvedValue(false), reopenOrder } as unknown as BillingRepository
    await expect(applyPayment(repo, order, { orderId: 'KLND9', amount: 59000, state: 'paid' })).rejects.toThrow()
    expect(reopenOrder).toHaveBeenCalledWith('KLND9')
  })
  it('a free order activates with amount 0 and nothing else does', async () => {
    const free: BillingOrder = { id: 'KLNPX1', userId: 'u', plan: 'lite', period: '1m', amount: 0, status: 'pending' }
    const saveSubscription = vi.fn().mockResolvedValue(true)
    const repo = { markPaid: vi.fn().mockResolvedValue(true), getSubscription: vi.fn().mockResolvedValue(null), saveSubscription } as unknown as BillingRepository
    expect(await applyPayment(repo, free, freePayment('KLNPX1'))).toBe('paid')
    expect(saveSubscription.mock.calls[0]![1]).toMatchObject({ plan: 'lite', creditPool: 0 })
    // a free payment can't pay a charged order
    expect(await applyPayment(repo, order, freePayment('KLND9'))).toBe('pending')
  })
})
