/** PUT /api/admin/promo/referrers/:id — admin: edit a referrer. */
export default defineEventHandler(async (event) => {
  await requireAdmin(event)
  const input = await readReferrerInput(event)
  return promoAdmin(() => useRepositories(event).promo.updateReferrer(getRouterParam(event, 'id')!, input))
})
