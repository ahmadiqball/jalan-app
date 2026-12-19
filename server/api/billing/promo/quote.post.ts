import { PLANS, type BillingPeriod, type PlanId } from '../../../../shared/utils/plans'
import { isValidCode, normalizeCode, type Quote } from '../../../../shared/utils/promo'

/** POST /api/billing/promo/quote { code } — every plan's price with this code, for this buyer. */
export default defineEventHandler(async (event) => {
  const actor = await requireActor(event)
  const { code: raw } = await readBody<{ code?: unknown }>(event)
  const code = normalizeCode(raw)
  const prices = Object.fromEntries(Object.values(PLANS).map((p) => [p.id, p.prices])) as Record<PlanId, Record<BillingPeriod, number>>
  if (!isValidCode(code)) {
    const cell = { reason: 'not_found' as const }
    return { code, prices: Object.fromEntries(Object.keys(prices).map((pl) => [pl, { '1m': cell, '3m': cell, '12m': cell }])) as Quote }
  }
  const checks = await useRepositories(event).promo.quote(code, actor.id, prices)
  const out = {} as Quote
  for (const [pl, cells] of Object.entries(checks)) {
    out[pl as PlanId] = Object.fromEntries(Object.entries(cells).map(([pe, c]) => [pe, quoteCell(c)])) as Quote[PlanId]
  }
  return { code, prices: out }
})
