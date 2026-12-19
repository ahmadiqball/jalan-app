import type { H3Event } from 'h3'
import { nextSubscription } from '../../shared/utils/plans'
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
export function newOrderId(provider: 'doku' | 'midtrans' | 'free', now = Date.now()): string {
  const rand = crypto.randomUUID().slice(0, 8)
  if (provider === 'midtrans') return `KLN-${now.toString(36)}-${rand}`
  return `${provider === 'doku' ? 'KLND' : 'KLNP'}${now.toString(36)}${rand}`.toUpperCase()
}
export const isDokuOrder = (id: string) => id.startsWith('KLND')
/** Made free by a promo code: no provider, activates on our side. */
export const isFreeOrder = (id: string) => id.startsWith('KLNP')

/** Saves the plan a paid order gives; retried when another payment changed it at the same moment. */
async function activate(repo: BillingRepository, order: BillingOrder, now: Date): Promise<number> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const prev = await repo.getSubscription(order.userId)
    const next = nextSubscription(prev, order, now)
    if (await repo.saveSubscription(order.userId, next.sub, prev)) return next.credit
  }
  throw new Error('subscription kept changing; try again')
}

/** Applies a provider's payment status to a pending order. */
export async function applyPayment(repo: BillingRepository, order: BillingOrder, payment: PaymentStatus, now = new Date()): Promise<BillingOrder['status']> {
  if (order.status !== 'pending' || payment.orderId !== order.id || payment.amount !== order.amount) return order.status

  if (payment.state === 'paid') {
    if (await repo.markPaid(order.id, payment.method)) {
      let credit = 0
      try {
        credit = await activate(repo, order, now)
      } catch (e) {
        // back to pending so the next webhook retry or status check can finish it
        await repo.reopenOrder(order.id)
        throw e
      }
      if (credit) await repo.recordCredit(order.id, credit).catch((e) => console.error('[billing] credit audit', order.id, e))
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
  const repo = useRepositories(event).billing
  // free orders never reach a provider; activating one that failed earlier happens here
  if (isFreeOrder(order.id)) return applyPayment(repo, order, freePayment(order.id))
  const payment = isDokuOrder(order.id) ? await getDokuStatus(event, order.id) : await getMidtransStatus(event, order.id)
  return applyPayment(repo, order, payment)
}

export const freePayment = (orderId: string): PaymentStatus => ({ orderId, amount: 0, state: 'paid', method: 'promo' })
