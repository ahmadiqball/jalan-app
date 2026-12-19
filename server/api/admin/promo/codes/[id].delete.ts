/** DELETE /api/admin/promo/codes/:id — admin: only a code nobody used or signed up with. */
export default defineEventHandler(async (event) => {
  await requireAdmin(event)
  await promoAdmin(() => useRepositories(event).promo.deleteCode(getRouterParam(event, 'id')!))
  return { ok: true }
})
