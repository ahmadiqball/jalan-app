import type { TripRow } from '../repositories/types'
import type { Actor } from './auth'

export type Role = 'owner' | 'editor' | 'viewer'

interface Member { email?: string; role?: string }

/** The actor's role on a trip, or null if they have no access. */
export function roleFor(row: TripRow, actor: Actor): Role | null {
  if (row.ownerId === actor.id) return 'owner'
  const email = actor.email.toLowerCase()
  const members = (row.data.members as Member[] | undefined) || []
  const m = members.find((x) => (x.email || '').toLowerCase() === email)
  if (!m) return null
  if (m.role === 'Pemilik' || m.role === 'Bisa ubah') return 'editor'
  return 'viewer' // 'Hanya lihat' (or any other)
}

export const canRead = (r: Role | null): r is Role => r !== null
export const canWrite = (r: Role | null): boolean => r === 'owner' || r === 'editor'

interface MemberRec { id?: string; email?: string; role?: string }
const memberKey = (m: MemberRec) => (m.id || (m.email || '').toLowerCase())

/** True if `next` removes a member from `prev`, changes anyone's role or
 *  changes an email that was already set — changes only the owner is allowed
 *  to make. Filling in the email of someone added by name only is fine (that's
 *  how an editor invites them). */
export function revokesOrRerolesMembers(prev: MemberRec[], next: MemberRec[]): boolean {
  const byKey = new Map(next.map((m) => [memberKey(m), m]))
  for (const p of prev) {
    const n = byKey.get(memberKey(p))
    if (!n) return true // member removed
    if ((n.role || '') !== (p.role || '')) return true // role changed
    const pe = (p.email || '').trim().toLowerCase()
    if (pe && (n.email || '').trim().toLowerCase() !== pe) return true // set email changed (hands their access to someone else)
  }
  return false
}

/**
 * Someone invited by email shows as "menunggu" until they first see the trip.
 * When they do (trip list or trip page), flip their row to "aktif". Best
 * effort: if another save got in first, the next load tries again.
 */
export async function markJoined(
  repo: { replace(id: string, trip: TripRow['data'], expectedVersion?: number): Promise<TripRow | null> },
  row: TripRow,
  actor: Actor,
): Promise<TripRow> {
  if (row.ownerId === actor.id) return row
  const email = actor.email.toLowerCase()
  const members = (row.data.members as { email?: string; status?: string }[] | undefined) || []
  const i = members.findIndex((m) => (m.email || '').trim().toLowerCase() === email)
  if (i < 0 || members[i]!.status !== 'menunggu') return row
  const data = { ...row.data, members: members.map((m, j) => (j === i ? { ...m, status: 'aktif' } : m)) }
  try {
    return (await repo.replace(row.id, data as TripRow['data'], row.version)) || row
  } catch {
    return row
  }
}
