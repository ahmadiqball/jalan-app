/** POST /api/admin/promo/referrers — admin: new referrer. */
export default defineEventHandler(async (event) => {
  await requireAdmin(event)
  const input = await readReferrerInput(event)
  return promoAdmin(() => useRepositories(event).promo.createReferrer(input))
})
