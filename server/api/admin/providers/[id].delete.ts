/** DELETE /api/admin/providers/:id — admin: remove a rental or open trip provider. */
export default defineEventHandler(async (event) => {
  await requireAdmin(event)
  await useRepositories(event).providers.remove(getRouterParam(event, 'id')!)
  await bustContentCache()
  return { ok: true }
})
