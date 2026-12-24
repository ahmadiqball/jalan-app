/** GET /api/trips — trips the current user owns or is a member of. */
export default defineEventHandler(async (event) => {
  const actor = await requireActor(event)
  const repo = useRepositories(event).trips
  const rows = await Promise.all((await repo.listForUser(actor.id, actor.email)).map((r) => markJoined(repo, r, actor)))
  return rows.map((r) => ({ ...r.data, _v: r.version, _shareId: r.shareId, _role: roleFor(r, actor) }))
})
