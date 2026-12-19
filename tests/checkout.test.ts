import { describe, expect, it } from 'vitest'
import { addMonths, nextSubscription, orderPreview } from '../shared/utils/plans'
import { framedUrl, isDokuClose, isDokuPayUrl } from '../app/utils/pay-frame'

const DAY = 86400_000
const now = new Date('2026-12-19T03:00:00Z')
const iso = (ms: number) => new Date(ms).toISOString()

describe('orderPreview (the order page)', () => {
  it('no plan: starts now for the period', () => {
    const v = orderPreview(null, 'plus', '3m', now)
    expect(v).toMatchObject({ kind: 'new', from: null, daysLeft: 0, extraDays: 0 })
    expect(v.end!.toISOString()).toBe(addMonths(now, 3).toISOString())
  })

  it('an ended plan counts as none', () => {
    const v = orderPreview({ plan: 'lite', expiresAt: iso(now.getTime() - DAY), creditPool: 20000, creditFrom: iso(now.getTime() - 31 * DAY) }, 'lite', '1m', now)
    expect(v.kind).toBe('new')
  })

  it('same plan: extends from the current end', () => {
    const end = now.getTime() + 10 * DAY
    const v = orderPreview({ plan: 'plus', expiresAt: iso(end), creditPool: 34000, creditFrom: iso(end - 30 * DAY) }, 'plus', '1m', now)
    expect(v).toMatchObject({ kind: 'extend', from: 'plus', daysLeft: 10, extraDays: 0 })
    expect(v.end!.toISOString()).toBe(addMonths(new Date(end), 1).toISOString())
  })

  it('upgrade: paid days left become days of the new plan, and match what the purchase gives', () => {
    // Lite 1 month (Rp 20.000) paid 12 days ago, 18 days left
    const sub = { plan: 'lite' as const, expiresAt: iso(now.getTime() + 18 * DAY), creditPool: 20000, creditFrom: iso(now.getTime() - 12 * DAY) }
    const v = orderPreview(sub, 'plus', '3m', now)
    expect(v.kind).toBe('upgrade')
    expect(v.daysLeft).toBe(18)
    // 20.000 × 18/30 = 12.000 → 12.000 × 30 / 34.000 → 11 days (rounded up)
    expect(v.extraDays).toBe(11)
    const bought = nextSubscription(sub, { plan: 'plus', period: '3m', amount: 89000 }, now).sub
    expect(v.end!.toISOString()).toBe(bought.expiresAt)
  })

  it('upgrade from a free plan adds no days', () => {
    const v = orderPreview({ plan: 'lite', expiresAt: iso(now.getTime() + 18 * DAY), creditPool: null, creditFrom: null }, 'premium', '1m', now)
    expect(v).toMatchObject({ kind: 'upgrade', extraDays: 0 })
  })

  it('lower plan while a higher one runs: not buyable', () => {
    const v = orderPreview({ plan: 'premium', expiresAt: iso(now.getTime() + 5 * DAY), creditPool: 59000, creditFrom: iso(now.getTime() - 25 * DAY) }, 'lite', '1m', now)
    expect(v).toMatchObject({ kind: 'lower', from: 'premium', end: null })
  })

  it('admins and local mode (no plan, no end) are treated as new', () => {
    expect(orderPreview({ plan: null, expiresAt: null }, 'lite', '12m', now).kind).toBe('new')
  })
})

describe('DOKU page over Kelana', () => {
  it('only DOKU payment pages are framed', () => {
    expect(isDokuPayUrl('https://sandbox.doku.com/checkout-link-v2/abc')).toBe(true)
    expect(isDokuPayUrl('https://jokul.doku.com/checkout/link/abc')).toBe(true)
    expect(isDokuPayUrl('https://app.sandbox.midtrans.com/snap/v4/redirection/abc')).toBe(false)
    expect(isDokuPayUrl('https://evil.example/doku.com')).toBe(false)
    expect(isDokuPayUrl('https://sandbox.doku.com.evil.example/x')).toBe(false)
    expect(isDokuPayUrl('/langganan/saya?order_id=KLNP1')).toBe(false)
    expect(isDokuPayUrl('javascript:alert(1)')).toBe(false)
  })

  it('asks for the frame view, keeping the page address', () => {
    expect(framedUrl('https://sandbox.doku.com/checkout-link-v2/abc')).toBe('https://sandbox.doku.com/checkout-link-v2/abc?view=iframe')
    expect(framedUrl('https://jokul.doku.com/checkout/link/abc?lang=id')).toBe('https://jokul.doku.com/checkout/link/abc?lang=id&view=iframe')
  })

  it('closes only on DOKU\'s own close message', () => {
    expect(isDokuClose({ origin: 'https://staging.doku.com', data: { func: 'closeJokul' } })).toBe(true)
    expect(isDokuClose({ origin: 'https://evil.example', data: { func: 'closeJokul' } })).toBe(false)
    expect(isDokuClose({ origin: 'https://staging.doku.com', data: { eventType: 14 } })).toBe(false)
    expect(isDokuClose({ origin: 'https://staging.doku.com', data: 'closeJokul' })).toBe(false)
  })
})
