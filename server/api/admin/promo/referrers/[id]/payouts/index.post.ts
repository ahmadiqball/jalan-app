/** POST /api/admin/promo/referrers/:id/payouts — admin: record a commission transfer. */
export default defineEventHandler(async (event) => {
  const actor = await requireAdmin(event)
  const input = await readPayoutInput(event)
  return promoAdmin(() => useRepositories(event).promo.createPayout(getRouterParam(event, 'id')!, input, actor.email || actor.id))
})
