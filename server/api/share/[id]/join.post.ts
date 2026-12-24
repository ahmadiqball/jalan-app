/**
 * POST /api/share/:id/join — open a trip from its invite link. The link only
 * lets in people the trip already lists: the owner, or a member whose email
 * the owner or an editor has added on the Anggota tab. Anyone else gets a 403
 * ("belum diundang"); the link never adds people by itself.
 * Someone invited by email ("menunggu") counts as joined once they open it.
 * Returns the trip id so the client can redirect into it.
 */
interface Member { id?: string; name?: string; email?: string; role?: string; status?: string }

export default defineEventHandler(async (event) => {
  const actor = await requireActor(event)
  const shareId = getRouterParam(event, 'id')!
  const repo = useRepositories(event).trips

  // read-modify-write: retry if a member saves the trip between our read and write
  for (let attempt = 0; attempt < 3; attempt++) {
    const row = await repo.getByShare(shareId)
    if (!row) throw createError({ statusCode: 404, statusMessage: 'Link undangan tidak berlaku' })
    if (row.ownerId === actor.id) return { id: row.id }

    const email = actor.email.toLowerCase()
    const data = row.data as typeof row.data & { members?: Member[] }
    const mine = (data.members || []).find((m) => (m.email || '').trim().toLowerCase() === email)
    if (!mine) throw createError({ statusCode: 403, statusMessage: 'Belum diundang', data: { reason: 'not-invited' } })

    if (mine.status !== 'menunggu') return { id: row.id }
    mine.status = 'aktif'
    if (await repo.replace(row.id, data, row.version)) return { id: row.id }
  }
  throw createError({ statusCode: 409, statusMessage: 'Trip sedang diubah, coba lagi' })
})
