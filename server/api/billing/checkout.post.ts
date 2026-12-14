import { newOrderId } from '../../utils/billing'
import { entitlementOf, isBillingPeriod, isPlanId, PERIOD_LABELS, PLANS } from '../../../shared/utils/plans'

/** POST /api/billing/checkout — start a payment for a plan: DOKU when its keys are set, else Midtrans. Amounts come from the server. */
export default defineEventHandler(async (event) => {
  const actor = await requireActor(event)
  const { plan, period } = await readBody<{ plan?: unknown; period?: unknown }>(event)
  if (!isPlanId(plan) || !isBillingPeriod(period)) throw createError({ statusCode: 400, statusMessage: 'Paket tidak valid' })

  const repo = useRepositories(event).billing
  const current = entitlementOf(await repo.getSubscription(actor.id))
  if (current.plan && PLANS[current.plan].rank > PLANS[plan].rank) {
    throw createError({ statusCode: 409, statusMessage: 'Paketmu masih aktif', message: 'Paket lebih rendah bisa dibeli setelah paket sekarang berakhir' })
  }

  const p = PLANS[plan]
  const provider = dokuEnabled(event) ? 'doku' : 'midtrans'
  const orderId = newOrderId(provider)
  const amount = p.prices[period]
  await repo.createOrder({ id: orderId, userId: actor.id, plan, period, amount })
  const finishUrl = `${getRequestURL(event).origin}/langganan/saya`
  const itemName = `${p.name} ${PERIOD_LABELS[period]}`
  // Midtrans adds order_id to the return URL itself; DOKU returns to it as given
  const redirectUrl = provider === 'doku'
    ? await createDokuPayment(event, { orderId, amount, itemName, finishUrl: `${finishUrl}?order_id=${orderId}` })
    : await createSnapPayment(event, { orderId, amount, itemName, finishUrl })
  return { redirectUrl, orderId }
})
