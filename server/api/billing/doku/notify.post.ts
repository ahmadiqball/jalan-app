import { applyPayment } from '../../../utils/billing'

/**
 * POST /api/billing/doku/notify — DOKU payment webhook. The signature proves it
 * is from DOKU, so the body is used as is: their status API can lag a payment
 * by up to a minute, and the next retry is 30 minutes away.
 */
export default defineEventHandler(async (event) => {
  const payment = await readDokuNotification(event)
  if (!payment) throw createError({ statusCode: 401, statusMessage: 'Signature tidak valid' })
  const repo = useRepositories(event).billing
  const order = payment.orderId ? await repo.getOrder(payment.orderId) : null
  // unknown order: acknowledge so DOKU stops retrying (e.g. its dashboard test ping)
  if (order) await applyPayment(repo, order, payment)
  return { ok: true }
})
