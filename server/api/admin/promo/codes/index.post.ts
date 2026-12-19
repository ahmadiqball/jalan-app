/** POST /api/admin/promo/codes — admin: new code. */
export default defineEventHandler(async (event) => {
  await requireAdmin(event)
  const input = await readCodeInput(event)
  return promoAdmin(() => useRepositories(event).promo.createCode(input))
})
