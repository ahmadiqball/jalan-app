import { applyPayment, freePayment, newOrderId } from '../../utils/billing'
import { entitlementOf, isBillingPeriod, isPlanId, PERIOD_LABELS, PLANS } from '../../../shared/utils/plans'
import { isValidCode, normalizeCode } from '../../../shared/utils/promo'

/** The provider answered with an error, so no payment page exists (a timeout tells us nothing). */
function rejected(e: unknown): boolean {
  const err = e as { response?: { status?: number }; data?: { rejected?: boolean } }
  return !!err?.data?.rejected || (err?.response?.status ?? 0) >= 400
}

/**
 * POST /api/billing/checkout — start a payment for a plan, optionally with a promo code:
 * DOKU when its keys are set, else Midtrans. Amounts come from the server; with a code,
 * the database checks it and fixes the price (docs/promo-referral.md §6.5).
 */
export default defineEventHandler(async (event) => {
  const actor = await requireActor(event)
  const { plan, period, code: rawCode } = await readBody<{ plan?: unknown; period?: unknown; code?: unknown }>(event)
  if (!isPlanId(plan) || !isBillingPeriod(period)) throw createError({ statusCode: 400, statusMessage: 'Paket tidak valid' })

  const repo = useRepositories(event).billing
  const current = entitlementOf(await repo.getSubscription(actor.id))
  if (current.plan && PLANS[current.plan].rank > PLANS[plan].rank) {
    throw createError({ statusCode: 409, statusMessage: 'Paketmu masih aktif', message: 'Paket lebih rendah bisa dibeli setelah paket sekarang berakhir' })
  }

  const p = PLANS[plan]
  const provider = dokuEnabled(event) ? 'doku' : 'midtrans'
  const list = p.prices[period]
  let orderId = newOrderId(provider)
  let amount = list

  const code = normalizeCode(rawCode)
  if (rawCode != null && rawCode !== '') {
    if (!isValidCode(code)) throw createError({ statusCode: 400, statusMessage: 'Kode promo', message: promoMessage({ result: 'refused', reason: 'not_found' }), data: { reason: 'not_found' } })
    const r = await useRepositories(event).promo.createOrder({ code, userId: actor.id, plan, period, list, orderId, freeOrderId: newOrderId('free') })
    if (r.result === 'resume') return { redirectUrl: r.redirectUrl, orderId: r.orderId }
    if (r.result === 'busy') throw createError({ statusCode: 409, statusMessage: 'Kode promo', message: promoMessage(r), data: { reason: 'busy' } })
    if (r.result === 'refused') {
      throw createError({
        statusCode: 400,
        statusMessage: 'Kode promo',
        message: promoMessage(r),
        // the buyer's own unpaid order: they may go back to it
        data: { reason: r.reason, ...(r.reason === 'open_elsewhere' ? { redirectUrl: r.redirectUrl, orderId: r.orderId, plan: r.plan, period: r.period } : {}) },
      })
    }
    orderId = r.orderId
    amount = r.amount
  } else {
    await repo.createOrder({ id: orderId, userId: actor.id, plan, period, amount })
  }

  const finishUrl = `${getRequestURL(event).origin}/langganan/saya`
  if (amount === 0) {
    // free with a code: nothing to pay. If activating fails now, the order keeps its
    // slot and the return page (syncOrder) finishes it.
    const order = await repo.getOrder(orderId)
    if (order) await applyPayment(repo, order, freePayment(orderId)).catch((e) => console.error('[billing] free order', orderId, e))
    return { redirectUrl: `/langganan/saya?order_id=${orderId}`, orderId }
  }

  const itemName = `${p.name} ${PERIOD_LABELS[period]}`
  let redirectUrl: string
  try {
    // Midtrans adds order_id to the return URL itself; DOKU returns to it as given
    redirectUrl = provider === 'doku'
      ? await createDokuPayment(event, { orderId, amount, itemName, finishUrl: `${finishUrl}?order_id=${orderId}` })
      : await createSnapPayment(event, { orderId, amount, itemName, finishUrl })
  } catch (e) {
    // no page: nobody can pay it, so it mustn't hold a promo slot
    if (rejected(e)) await repo.markFailed(orderId).catch(() => {})
    throw e
  }
  // saved before the buyer gets it, so the order holds its promo slot while it can be paid
  await repo.setRedirectUrl(orderId, redirectUrl)
  return { redirectUrl, orderId }
})
