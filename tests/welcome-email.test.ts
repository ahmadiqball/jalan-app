import { describe, expect, it, vi } from 'vitest'
import { sendTransactional } from '../server/utils/brevo'
import { firstName, isNewAccount, WELCOME_WINDOW_MS, welcomeMessage } from '../server/utils/welcome-email'

const now = Date.parse('2026-12-30T10:00:00Z')

describe('isNewAccount', () => {
  it('counts accounts made within the window', () => {
    expect(isNewAccount('2026-12-30T09:58:00Z', now)).toBe(true)
    expect(isNewAccount(new Date(now - WELCOME_WINDOW_MS + 1000).toISOString(), now)).toBe(true)
  })
  it('skips older accounts, missing or odd dates', () => {
    expect(isNewAccount(new Date(now - WELCOME_WINDOW_MS).toISOString(), now)).toBe(false)
    expect(isNewAccount('2025-01-01T00:00:00Z', now)).toBe(false)
    expect(isNewAccount(undefined, now)).toBe(false)
    expect(isNewAccount('nope', now)).toBe(false)
    expect(isNewAccount('2026-12-31T00:00:00Z', now)).toBe(false)
  })
})

describe('firstName', () => {
  it('uses the first word of the provider name, else the email', () => {
    expect(firstName('Rina Putri', 'r@x.id')).toBe('Rina')
    expect(firstName('', 'budi.s@x.id')).toBe('budi.s')
    expect(firstName(undefined, 'sari@x.id')).toBe('sari')
  })
})

describe('welcomeMessage', () => {
  const m = welcomeMessage({ name: 'Rina', email: 'rina@test.id', origin: 'https://www.bersamakelana.com' })
  it('greets by name and links to Beranda and Panduan', () => {
    expect(m.subject).toBe('Selamat datang di Kelana, Rina')
    expect(m.html).toContain('href="https://www.bersamakelana.com/beranda"')
    expect(m.html).toContain('href="https://www.bersamakelana.com/panduan"')
    expect(m.text).toContain('https://www.bersamakelana.com/beranda')
    expect(m.text).toContain('rina@test.id')
  })
  it('escapes names', () => {
    const x = welcomeMessage({ name: '<b>x</b>', email: 'a@b.id', origin: 'https://k.id' })
    expect(x.html).not.toContain('<b>x</b>')
    expect(x.html).toContain('&lt;b&gt;x&lt;/b&gt;')
  })
})

describe('sendTransactional', () => {
  it('posts one HTML email with a tag', async () => {
    const f = vi.fn(async () => ({ ok: true, status: 201, text: async () => '' }))
    await sendTransactional('k', { email: 'halo@bersamakelana.com', name: 'Kelana' }, { email: 'r@x.id', name: 'Rina' }, { subject: 's', html: '<p>h</p>', text: 't' }, 'welcome', f)
    const [url, init] = f.mock.calls[0] as unknown as [string, { headers: Record<string, string>; body: string }]
    expect(url).toBe('https://api.brevo.com/v3/smtp/email')
    expect(init.headers['api-key']).toBe('k')
    const body = JSON.parse(init.body)
    expect(body).toMatchObject({ subject: 's', htmlContent: '<p>h</p>', tags: ['welcome'], to: [{ email: 'r@x.id', name: 'Rina' }] })
    expect(body.textContent).toBeUndefined()
  })
})
