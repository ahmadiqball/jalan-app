/** GET /api/admin/promo/codes — admin: every code with its numbers. */
export default defineEventHandler(async (event) => {
  await requireAdmin(event)
  return useRepositories(event).promo.listCodes()
})
