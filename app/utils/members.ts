import type { Trip } from '~/types/domain'

/** Why `email` can't be given to a member of `trip`, or '' if it can.
 *  Empty is fine (a name-only member). `exceptId` skips that member. */
export function emailProblem(trip: Pick<Trip, 'members'>, email: string, exceptId?: string): string {
  const e = email.trim().toLowerCase()
  if (!e) return ''
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) return 'Emailnya belum benar.'
  const other = trip.members.find((m) => m.id !== exceptId && (m.email || '').trim().toLowerCase() === e)
  if (other) return `Email ini sudah dipakai ${other.name}.`
  return ''
}
