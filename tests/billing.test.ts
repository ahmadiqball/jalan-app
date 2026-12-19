import { createHash, createHmac } from 'node:crypto'
import { describe, expect, it, vi } from 'vitest'
import type { BillingOrder, BillingRepository } from '../server/repositories/types'
import { applyPayment, isDokuOrder, newOrderId } from '../server/utils/billing'
import { dokuSignature, dokuSignatureValid, dokuStatus } from '../server/utils/doku'

const req = { clientId: 'C1', requestId: 'r1', timestamp: '2026-12-15T01:02:03Z', target: '/checkout/v1/payment' }

describe('DOKU signature', () => {
  it('signs the components in order, with a Digest only when there is a body', () => {
    const digest = createHash('sha256').update('{"a":1}').digest('base64')
    const hmac = (s: string) => 'HMACSHA256=' + createHmac('sha256', 'key').update(s).digest('base64')
    const head = 'Client-Id:C1\nRequest-Id:r1\nRequest-Timestamp:2026-12-15T01:02:03Z\nRequest-Target:/checkout/v1/payment'
    expect(dokuSignature('key', { ...req, body: '{"a":1}' })).toBe(hmac(`${head}\nDigest:${digest}`))
    expect(dokuSignature('key', req)).toBe(hmac(head))
  })
  it('rejects a changed body, another key, or no signature', () => {
    const sig = dokuSignature('key', { ...req, body: '{"a":1}' })
    expect(dokuSignatureValid('key', { ...req, body: '{"a":1}' }, sig)).toBe(true)
    expect(dokuSignatureValid('key', { ...req, body: '{"a":2}' }, sig)).toBe(false)
    expect(dokuSignatureValid('other', { ...req, body: '{"a":1}' }, sig)).toBe(false)
    expect(dokuSignatureValid('key', { ...req, body: '{"a":1}' }, '')).toBe(false)
  })
})

describe('DOKU status', () => {
  const tx = (transaction?: string, order?: string) => dokuStatus({ order: { invoice_number: 'KLND1', amount: 25000, status: order }, transaction: { status: transaction }, channel: { id: 'QRIS' } })
  it('success pays, a failed attempt can still be retried, expiry ends it', () => {
    expect(tx('SUCCESS')).toEqual({ orderId: 'KLND1', amount: 25000, state: 'paid', method: 'qris' })
    expect(tx('FAILED').state).toBe('pending')
    expect(tx('PENDING', 'ORDER_GENERATED').state).toBe('pending')
    expect(tx('EXPIRED').state).toBe('failed')
    expect(tx(undefined, 'ORDER_EXPIRED').state).toBe('failed')
  })
})

describe('orders', () => {
  it('the id tells the provider, and DOKU ids are plain and short', () => {
    expect(newOrderId('doku')).toMatch(/^KLND[A-Z0-9]{1,26}$/)
    expect(isDokuOrder(newOrderId('doku'))).toBe(true)
    expect(isDokuOrder(newOrderId('midtrans'))).toBe(false)
  })
  it('activates once, and only for the right order and amount', async () => {
    const order: BillingOrder = { id: 'KLND1', userId: 'u', plan: 'plus', period: '1m', amount: 25000, status: 'pending' }
    const markPaid = vi.fn().mockResolvedValueOnce(true).mockResolvedValue(false)
    const saveSubscription = vi.fn().mockResolvedValue(true)
    const repo = { markPaid, saveSubscription, getSubscription: async () => null } as unknown as BillingRepository
    expect(await applyPayment(repo, order, { orderId: 'KLND1', amount: 1, state: 'paid' })).toBe('pending')
    expect(await applyPayment(repo, order, { orderId: 'KLND2', amount: 25000, state: 'paid' })).toBe('pending')
    expect(markPaid).not.toHaveBeenCalled()
    for (let i = 0; i < 2; i++) expect(await applyPayment(repo, order, { orderId: 'KLND1', amount: 25000, state: 'paid', method: 'qris' })).toBe('paid')
    expect(saveSubscription).toHaveBeenCalledTimes(1)
  })
})
