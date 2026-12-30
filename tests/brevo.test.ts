import { describe, expect, it, vi } from 'vitest'
import { secretMatches, syncContact, unsubscribedEmails } from '../server/utils/brevo'

const s = { key: 'k', lists: { newsletter: 3, promos: 4 } }
const res = (status: number) => ({ status, ok: status >= 200 && status < 300, text: async () => '' })

describe('syncContact', () => {
  it('updates lists in place: on lists added, off lists removed', async () => {
    const f = vi.fn(async () => res(204))
    expect(await syncContact(s, 'a@b.id', 'u1', { newsletter: true, promos: false }, f)).toBe('updated')
    const [url, init] = f.mock.calls[0] as unknown as [string, { method: string; headers: Record<string, string>; body: string }]
    expect(init.method).toBe('PUT')
    expect(url).toBe('https://api.brevo.com/v3/contacts/a%40b.id?identifierType=email_id')
    expect(init.headers['api-key']).toBe('k')
    expect(JSON.parse(init.body)).toEqual({ listIds: [3], unlinkListIds: [4], ext_id: 'u1', emailBlacklisted: false })
  })
  it('creates the contact when Brevo does not know them and they opted in', async () => {
    const f = vi.fn().mockResolvedValueOnce(res(404)).mockResolvedValueOnce(res(201))
    expect(await syncContact(s, 'a@b.id', 'u1', { newsletter: false, promos: true }, f)).toBe('created')
    const [url, init] = f.mock.calls[1] as [string, { method: string; body: string }]
    expect(url).toBe('https://api.brevo.com/v3/contacts')
    expect(JSON.parse(init.body)).toEqual({ email: 'a@b.id', ext_id: 'u1', listIds: [4], updateEnabled: true })
  })
  it('opting out of everything never creates a contact or un-blocks one', async () => {
    const f = vi.fn().mockResolvedValueOnce(res(404))
    expect(await syncContact(s, 'a@b.id', 'u1', { newsletter: false, promos: false }, f)).toBe('skipped')
    expect(f).toHaveBeenCalledTimes(1)
    expect(JSON.parse((f.mock.calls[0] as [string, { body: string }])[1].body).emailBlacklisted).toBeUndefined()
  })
  it('throws on other Brevo errors', async () => {
    await expect(syncContact(s, 'a@b.id', 'u1', { newsletter: true, promos: false }, vi.fn(async () => res(400)))).rejects.toThrow(/400/)
  })
  it('skips topics without a configured list', async () => {
    const f = vi.fn(async () => res(204))
    await syncContact({ key: 'k', lists: { newsletter: 3, promos: 0 } }, 'a@b.id', 'u1', { newsletter: true, promos: true }, f)
    expect(JSON.parse((f.mock.calls[0] as unknown as [string, { body: string }])[1].body)).toMatchObject({ listIds: [3], unlinkListIds: [] })
  })
})

describe('Brevo webhook', () => {
  it('reads unsubscribes from one event or a batch, ignoring others', () => {
    expect(unsubscribedEmails({ event: 'unsubscribe', email: ' A@B.id ' })).toEqual(['a@b.id'])
    expect(unsubscribedEmails([{ event: 'unsubscribe', email: 'a@b.id' }, { event: 'opened', email: 'c@d.id' }, { event: 'unsubscribe', email: 'a@b.id' }, null])).toEqual(['a@b.id'])
    expect(unsubscribedEmails('nope')).toEqual([])
  })
  it('needs the exact shared secret', () => {
    expect(secretMatches('s3cret', 's3cret')).toBe(true)
    expect(secretMatches('s3cre', 's3cret')).toBe(false)
    expect(secretMatches(undefined, 's3cret')).toBe(false)
    expect(secretMatches('', '')).toBe(false)
  })
})
