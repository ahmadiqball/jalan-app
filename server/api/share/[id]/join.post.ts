import type { MemberRole, Trip } from '~/types/domain'
// same rule the client store runs when a member is added by hand
import { freezeForJoin } from '../../../../app/utils/split'

/**
 * POST /api/share/:id/join — accept an invite link. Adds the signed-in actor
 * to the trip's members with the role the owner set on the trip (defaults to
 * "Bisa ubah"). Idempotent: owners and existing members just pass through.
 * Returns the trip id so the client can redirect into it.
 */
interface Member { id?: string; name?: string; email?: string; role?: string; status?: string }

export default defineEventHandler(async (event) => {
  const actor = await requireActor(event)
  const shareId = getRouterParam(event, 'id')!
  const repo = useRepositories(event).trips

  const row = await repo.getByShare(shareId)
  if (!row) throw createError({ statusCode: 404, statusMessage: 'Link undangan tidak berlaku' })

  const email = actor.email.toLowerCase()
  const data = row.data as typeof row.data & { members?: Member[]; inviteRole?: MemberRole; people?: number }
  const members = (data.members ||= [])

  // owner or already a member → nothing to do
  const already = row.ownerId === actor.id || members.some((m) => (m.email || '').toLowerCase() === email)
  if (!already) {
    const { ent, locked } = await ownerUsage(event, row.ownerId)
    if (locked.includes(row.id)) throw planError('Paket pemilik trip ini sudah berakhir')
    if (ent.maxMembers != null && members.length >= ent.maxMembers) throw planError(`Trip ini sudah penuh (maksimal ${ent.maxMembers} anggota)`)
    const role: MemberRole = data.inviteRole === 'Hanya lihat' ? 'Hanya lihat' : 'Bisa ubah'
    const id = 'u' + Math.random().toString(36).slice(2, 8)
    members.push({
      id,
      name: email.split('@')[0] || 'Anggota',
      email,
      role,
      status: 'aktif',
    })
    data.people = Math.max(1, members.length)
    // expenses from before they joined aren't split with them until the group decides
    freezeForJoin(data as unknown as Trip, [id])
    await repo.replace(row.id, data)
  }

  return { id: row.id }
})
