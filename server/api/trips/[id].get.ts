/** GET /api/trips/:id — allowed for owner or any member. */
export default defineEventHandler(async (event) => {
  const actor = await requireActor(event)
  const id = getRouterParam(event, 'id')!
  const repo = useRepositories(event).trips
  const found = await repo.get(id)
  const role = found && roleFor(found, actor)
  if (!found || !canRead(role)) throw createError({ statusCode: 404, statusMessage: 'Trip tidak ditemukan' })
  const row = await markJoined(repo, found, actor)
  return { ...row.data, _v: row.version, _shareId: row.shareId, _role: role }
})
