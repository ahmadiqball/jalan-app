/** PATCH /api/admin/promo/codes/:id { active } — admin: switch a code on or off. */
export default defineEventHandler(async (event) => {
  await requireAdmin(event)
  const { active } = await readBody<{ active?: unknown }>(event)
  if (typeof active !== 'boolean') throw createError({ statusCode: 400, statusMessage: 'active wajib' })
  await promoAdmin(() => useRepositories(event).promo.setCodeActive(getRouterParam(event, 'id')!, active))
  return { ok: true }
})
