import type { H3Event } from 'h3'
import { purchaseExpiry } from '../../shared/utils/plans'
import type { BillingOrder, BillingRepository } from '../repositories/types'

/** A payment as its provider reports it, in our terms. */
export interface PaymentStatus {
  orderId?: string
  amount?: number
  state: 'paid' | 'failed' | 'pending'
  method?: string
}

/**
 * The order id says who takes the payment, so orders started with one provider
 * still finish there after switching to the other. DOKU ids are letters and
 * digits only, at most 30 (its card and QRIS channels reject more).
 */
export function newOrderId(provider: 'doku' | 'midtrans', now = Date.now()): string {
  const rand = crypto.randomUUID().slice(0, 8)
  return provider === 'doku' ? `KLND${now.toString(36)}${rand}`.toUpperCase() : `KLN-${now.toString(36)}-${rand}`
}
export const isDokuOrder = (id: string) => id.startsWith('KLND')

/** Applies a provider's payment status to a pending order. */
export async function applyPayment(repo: BillingRepository, order: BillingOrder, payment: PaymentStatus, now = new Date()): Promise<BillingOrder['status']> {
  if (order.status !== 'pending' || payment.orderId !== order.id || payment.amount !== order.amount) return order.status

  if (payment.state === 'paid') {
    if (await repo.markPaid(order.id, payment.method)) {
      try {
        const sub = await repo.getSubscription(order.userId)
        await repo.saveSubscription(order.userId, { plan: order.plan, expiresAt: purchaseExpiry(sub, order.plan, order.period, now).toISOString() })
      } catch (e) {
        // back to pending so the next webhook retry or status check can finish it
        await repo.reopenOrder(order.id)
        throw e
      }
    }
    return 'paid'
  }
  if (payment.state === 'failed') {
    await repo.markFailed(order.id)
    return 'failed'
  }
  return order.status
}

/** Brings a pending order up to date with its payment provider. */
export async function syncOrder(event: H3Event, order: BillingOrder): Promise<BillingOrder['status']> {
  if (order.status !== 'pending') return order.status
  const payment = isDokuOrder(order.id) ? await getDokuStatus(event, order.id) : await getMidtransStatus(event, order.id)
  return applyPayment(useRepositories(event).billing, order, payment)
}
