/** PUT /api/admin/promo/codes/:id — admin: edit a code (locked fields stay once it's used). */
export default defineEventHandler(async (event) => {
  await requireAdmin(event)
  const input = await readCodeInput(event)
  return promoAdmin(() => useRepositories(event).promo.updateCode(getRouterParam(event, 'id')!, input))
})
