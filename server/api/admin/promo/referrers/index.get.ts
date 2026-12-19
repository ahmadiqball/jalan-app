/** GET /api/admin/promo/referrers — admin: every referrer with their numbers. */
export default defineEventHandler(async (event) => {
  await requireAdmin(event)
  return useRepositories(event).promo.listReferrers()
})
