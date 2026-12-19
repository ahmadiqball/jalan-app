import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import type { BillingOrder, BillingRepository } from '../server/repositories/types'
import { applyPayment } from '../server/utils/billing'
import { dokuSignature, dokuSignatureValid, dokuStatus, type DokuTransaction } from '../server/utils/doku'

/**
 * Every DOKU payment method, from real data. `status/` holds DOKU's Check Status
 * answers recorded in the sandbox on 2026-12-15, one Kelana Lite order (Rp 20.000)
 * per method; `notify/` holds DOKU's documented HTTP notification samples
 * (developers.doku.com, "HTTP Notification Sample - Non SNAP"). Names, phones and
 * similar values are replaced with REDACTED; every payment field is as received.
 */
const dir = join(__dirname, 'fixtures/doku')
const load = (sub: string) => readdirSync(join(dir, sub)).map((f) => [f.replace(/\.json$/, ''), JSON.parse(readFileSync(join(dir, sub, f), 'utf8')) as DokuTransaction] as const)

// paid in the sandbox simulator; the rest DOKU's sandbox couldn't complete (left unpaid)
const PAID = ['bca', 'mandiri', 'bri', 'permata', 'doku', 'cimb', 'bsi', 'card', 'ovo', 'shopeepay']
const UNPAID = ['bni', 'danamon', 'alfa', 'indomaret', 'linkaja']

function repo() {
  const markPaid = vi.fn().mockResolvedValue(true)
  const saveSubscription = vi.fn().mockResolvedValue(true)
  return { markPaid, saveSubscription, repo: { markPaid, saveSubscription, getSubscription: async () => null, markFailed: vi.fn(), reopenOrder: vi.fn() } as unknown as BillingRepository }
}
const orderFor = (tx: DokuTransaction): BillingOrder => ({ id: String(tx.order?.invoice_number), userId: 'u', plan: 'lite', period: '1m', amount: Number(tx.order?.amount), status: 'pending' })

describe('DOKU Check Status, per payment method (recorded in the sandbox)', () => {
  const status = new Map(load('status'))
  it('has a recording for every method that was tried', () => {
    expect([...status.keys()].sort()).toEqual([...PAID, ...UNPAID].sort())
  })

  it.each(PAID)('%s: paid, for the right order and amount, with the method recorded', async (key) => {
    const tx = status.get(key)!
    const p = dokuStatus(tx)
    expect(p).toEqual({ orderId: tx.order!.invoice_number, amount: 20000, state: 'paid', method: tx.channel!.id!.toLowerCase() })
    // DOKU leaves order.status at ORDER_GENERATED after payment: the transaction decides
    expect(tx.order!.status).toBe('ORDER_GENERATED')
    const r = repo()
    expect(await applyPayment(r.repo, orderFor(tx), p)).toBe('paid')
    expect(r.markPaid).toHaveBeenCalledWith(tx.order!.invoice_number, tx.channel!.id!.toLowerCase())
    expect(r.saveSubscription).toHaveBeenCalledTimes(1)
  })

  it.each(UNPAID)('%s: not paid yet stays pending and activates nothing', async (key) => {
    const tx = status.get(key)!
    const p = dokuStatus(tx)
    expect(p.state).toBe('pending')
    expect(p.orderId).toBe(tx.order!.invoice_number)
    const r = repo()
    expect(await applyPayment(r.repo, orderFor(tx), p)).toBe('pending')
    expect(r.markPaid).not.toHaveBeenCalled()
  })

  it('a pending answer may carry an empty payment method (LinkAja): stored as none, not ""', () => {
    expect(dokuStatus(status.get('linkaja')!).method).toBeUndefined()
  })
})

describe('DOKU notifications, per payment method (documented samples)', () => {
  const samples = load('notify')
  const NOT_A_PAYMENT = ['credit-card-void', 'credit-card-refund']

  it.each(samples.filter(([k]) => !NOT_A_PAYMENT.includes(k)))('%s: a successful payment is read as paid', async (_key, tx) => {
    const p = dokuStatus(tx)
    expect(p.state).toBe('paid')
    expect(p.orderId).toBe(tx.order!.invoice_number)
    expect(p.amount).toBe(Number(tx.order!.amount))
    expect(p.method).toBe(tx.channel!.id!.toLowerCase())
    const r = repo()
    expect(await applyPayment(r.repo, orderFor(tx), p)).toBe('paid')
  })

  it.each(NOT_A_PAYMENT)('%s: never activates a plan', async (key) => {
    const tx = samples.find(([k]) => k === key)![1]
    expect(dokuStatus(tx).state).toBe('pending')
  })

  it('QRIS sends the amount with decimals (20000.00) and still matches the order', () => {
    const raw = readFileSync(join(dir, 'notify/qris.json'), 'utf8')
    expect(dokuStatus(JSON.parse(raw)).amount).toBe(20000)
  })

  it.each(samples)('%s: the signature covers this exact body', (_key, tx) => {
    const body = JSON.stringify(tx)
    const req = { clientId: 'BRN-TEST', requestId: 'r', timestamp: '2026-12-15T00:00:00Z', target: '/api/billing/doku/notify', body }
    const sig = dokuSignature('secret', req)
    expect(dokuSignatureValid('secret', req, sig)).toBe(true)
    const tampered = JSON.stringify({ ...tx, order: { ...tx.order, amount: 1 } })
    expect(tampered).not.toBe(body)
    expect(dokuSignatureValid('secret', { ...req, body: tampered }, sig)).toBe(false)
  })
})
