/** POST /api/trips/:id/share — enable the trip link (owner), or get the existing
 *  one (owner or editor). Returns the share slug. */
export default defineEventHandler(async (event) => {
  const actor = await requireActor(event)
  const id = getRouterParam(event, 'id')!
  const repo = useRepositories(event).trips
  const existing = await repo.get(id)
  if (!existing || !canRead(roleFor(existing, actor))) throw createError({ statusCode: 404, statusMessage: 'Trip tidak ditemukan' })
  // editors may pass on a link the owner already made; only the owner turns it on
  if (existing.shareId && canWrite(roleFor(existing, actor))) return { shareId: existing.shareId }
  if (existing.ownerId !== actor.id) throw createError({ statusCode: 403, statusMessage: 'Link trip belum dibuat. Minta pemilik trip membuka tab Anggota.' })
  const shareId = existing.shareId || shareSlug()
  const row = await repo.setShare(actor.id, id, shareId)
  return { shareId: row?.shareId ?? shareId }
})
