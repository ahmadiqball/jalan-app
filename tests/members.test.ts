import { describe, expect, it } from 'vitest'
import { markJoined, revokesOrRerolesMembers, roleFor } from '../server/utils/access'
import { emailProblem } from '../app/utils/members'
import type { TripRow } from '../server/repositories/types'

const row = (members: object[]): TripRow => ({ id: 't1', ownerId: 'own', version: 3, shareId: 's1', data: { id: 't1', members } } as unknown as TripRow)
const actor = (email: string) => ({ id: 'x', email } as never)

describe('who may change members', () => {
  const prev = [{ id: 'u1', email: 'own@a.id', role: 'Pemilik' }, { id: 'u2', email: '', role: 'Bisa ubah' }, { id: 'u3', email: 'c@a.id', role: 'Hanya lihat' }]
  it('an editor may fill in the email of a name-only person', () => {
    expect(revokesOrRerolesMembers(prev, prev.map((m) => (m.id === 'u2' ? { ...m, email: 'b@a.id' } : m)))).toBe(false)
  })
  it('changing an email already set is owner-only', () => {
    expect(revokesOrRerolesMembers(prev, prev.map((m) => (m.id === 'u3' ? { ...m, email: 'evil@a.id' } : m)))).toBe(true)
    expect(revokesOrRerolesMembers(prev, prev.map((m) => (m.id === 'u3' ? { ...m, email: '' } : m)))).toBe(true)
  })
  it('case and spaces are not a change', () => {
    expect(revokesOrRerolesMembers(prev, prev.map((m) => (m.id === 'u3' ? { ...m, email: ' C@A.id ' } : m)))).toBe(false)
  })
})

describe('access comes from the email on the list', () => {
  it('a name-only person grants nobody access', () => {
    expect(roleFor(row([{ id: 'u2', email: '', role: 'Bisa ubah' }]), actor('stranger@a.id'))).toBeNull()
  })
  it('an added email opens the trip with its role', () => {
    expect(roleFor(row([{ id: 'u2', email: 'b@a.id', role: 'Hanya lihat' }]), actor('B@a.id'))).toBe('viewer')
  })
})

describe('markJoined', () => {
  it('flips "menunggu" to "aktif" for the invited person only', async () => {
    let saved: TripRow['data'] | null = null
    const repo = { replace: async (_id: string, d: TripRow['data']) => { saved = d; return { ...row([]), data: d } } }
    await markJoined(repo, row([{ id: 'u2', email: 'b@a.id', status: 'menunggu' }, { id: 'u3', email: 'c@a.id', status: 'menunggu' }]), actor('b@a.id'))
    expect((saved as unknown as { members: { status: string }[] }).members.map((m) => m.status)).toEqual(['aktif', 'menunggu'])
  })
  it('writes nothing when already active or not listed', async () => {
    let calls = 0
    const repo = { replace: async () => { calls++; return null } }
    await markJoined(repo, row([{ id: 'u2', email: 'b@a.id', status: 'aktif' }]), actor('b@a.id'))
    await markJoined(repo, row([{ id: 'u2', email: 'b@a.id', status: 'menunggu' }]), actor('z@a.id'))
    expect(calls).toBe(0)
  })
})

describe('emailProblem', () => {
  const trip = { members: [{ id: 'u1', name: 'Rina', email: 'rina@a.id' }, { id: 'u2', name: 'Budi', email: '' }] } as never
  it('allows empty and new emails', () => {
    expect(emailProblem(trip, '')).toBe('')
    expect(emailProblem(trip, 'budi@a.id', 'u2')).toBe('')
  })
  it('rejects malformed and duplicate emails', () => {
    expect(emailProblem(trip, 'budi@')).toMatch(/belum benar/)
    expect(emailProblem(trip, 'RINA@a.id', 'u2')).toMatch(/Rina/)
  })
})
