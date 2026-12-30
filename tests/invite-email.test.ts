import { describe, expect, it, vi } from 'vitest'
import { inviteMessage, MAX_PER_SAVE, newInvites, sendInvite } from '../server/utils/invite-email'

describe('newInvites', () => {
  const prev = [{ id: 'u1', name: 'Ahmad', email: 'ahmad@a.id' }, { id: 'u2', name: 'Budi', email: '' }]
  it('only emails that were not on the trip before', () => {
    const next = [...prev.slice(0, 1), { id: 'u2', name: 'Budi', email: 'Budi@A.id ' }, { id: 'u3', name: 'Sari', email: '' }]
    expect(newInvites(prev, next, 'ahmad@a.id')).toEqual([{ email: 'budi@a.id', name: 'Budi', role: 'Bisa ubah' }])
  })
  it('never the person saving, never twice, and nothing when unchanged', () => {
    expect(newInvites([], [{ email: 'me@a.id' }, { email: 'x@a.id' }, { email: 'X@a.id' }], 'ME@a.id').map((t) => t.email)).toEqual(['x@a.id'])
    expect(newInvites(prev, prev, 'ahmad@a.id')).toEqual([])
  })
  it('caps how many go out per save', () => {
    const many = Array.from({ length: 9 }, (_, i) => ({ email: `p${i}@a.id` }))
    expect(newInvites([], many, 'me@a.id')).toHaveLength(MAX_PER_SAVE)
  })
})

describe('inviteMessage', () => {
  const m = inviteMessage({ inviter: 'Ahmad', tripName: 'Sumba <bareng>', place: 'Sumba', dates: '3–7 Mei', role: 'Hanya lihat', to: { email: 'b@a.id', name: 'Budi', role: 'Hanya lihat' }, url: 'https://www.bersamakelana.com/masuk?next=%2Ftrip%2Ft1' })
  it('names who invited, the trip, and the link', () => {
    expect(m.subject).toBe('Ahmad mengajakmu ke trip "Sumba <bareng>"')
    expect(m.text).toContain('melihat rencananya')
    expect(m.html).toContain('href="https://www.bersamakelana.com/masuk?next=%2Ftrip%2Ft1"')
  })
  it('escapes names in the HTML', () => {
    expect(m.html).toContain('Sumba &lt;bareng&gt;')
    expect(m.html).not.toContain('<bareng>')
  })
})

describe('sendInvite', () => {
  it('posts one HTML email to Brevo', async () => {
    const f = vi.fn(async () => ({ ok: true, status: 201, text: async () => '' }))
    await sendInvite('k', { email: 'halo@bersamakelana.com', name: 'Kelana' }, { email: 'b@a.id', name: 'Budi', role: 'Bisa ubah' }, { subject: 's', html: '<p>h</p>', text: 't' }, f)
    const [url, init] = f.mock.calls[0] as unknown as [string, { headers: Record<string, string>; body: string }]
    expect(url).toBe('https://api.brevo.com/v3/smtp/email')
    expect(init.headers['api-key']).toBe('k')
    expect(JSON.parse(init.body)).toEqual({ sender: { email: 'halo@bersamakelana.com', name: 'Kelana' }, to: [{ email: 'b@a.id', name: 'Budi' }], subject: 's', htmlContent: '<p>h</p>', tags: ['trip-invite'] })
  })
  it('throws when Brevo refuses', async () => {
    await expect(sendInvite('k', { email: 'a@b.id', name: 'K' }, { email: 'b@a.id', name: 'B', role: '' }, { subject: 's', html: 'h', text: 't' }, vi.fn(async () => ({ ok: false, status: 401, text: async () => 'bad key' })))).rejects.toThrow(/401/)
  })
})
