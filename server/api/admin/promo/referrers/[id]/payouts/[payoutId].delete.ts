/** DELETE /api/admin/promo/referrers/:id/payouts/:payoutId — admin: remove a transfer recorded by mistake. */
export default defineEventHandler(async (event) => {
  await requireAdmin(event)
  await promoAdmin(() => useRepositories(event).promo.deletePayout(getRouterParam(event, 'id')!, getRouterParam(event, 'payoutId')!))
  return { ok: true }
})
