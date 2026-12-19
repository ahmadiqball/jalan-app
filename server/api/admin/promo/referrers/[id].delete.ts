/** DELETE /api/admin/promo/referrers/:id — admin: only a referrer with no codes. */
export default defineEventHandler(async (event) => {
  await requireAdmin(event)
  await promoAdmin(() => useRepositories(event).promo.deleteReferrer(getRouterParam(event, 'id')!))
  return { ok: true }
})
