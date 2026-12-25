import { describe, expect, it } from 'vitest'
import { type Provider, formatWa, normalizeWa, publicProviders, readProvider, todayWib, uploadedAtFor, waLink } from '../shared/utils/providers'

const base: Provider = { id: 'p1', destinationId: 'dest-lombok', kind: 'open_trip', name: 'Contoh OT', whatsapp: '6281200000001', published: true, uploadedAt: '2026-12-01T00:00:00.000Z', items: [{ id: 'a', name: 'Gili', image: '/a.webp' }, { id: 'b', name: 'Rinjani', image: '/b.webp', until: '2026-12-25' }] }

describe('WhatsApp numbers', () => {
  it('reads the ways people write an Indonesian number', () => {
    for (const x of ['0812-0000-0001', '+62 812 0000 0001', '62812 00000001', '81200000001', '+62 (0)812-0000-0001', '6208120000 0001']) expect(normalizeWa(x)).toBe('6281200000001')
  })
  it('keeps another country\'s number when it starts with +', () => {
    expect(normalizeWa('+65 8123 4567')).toBe('6581234567')
    expect(formatWa('6581234567')).toBe('+6581234567')
  })
  it('refuses what is not a number', () => {
    for (const x of ['', '0812', 'wa.me/62812', '0812-0000-0001 (Budi)', '08120000000012345']) expect(normalizeWa(x)).toBe('')
  })
  it('prints it the local way and links to the chat with a message', () => {
    expect(formatWa('6281200000001')).toBe('0812-0000-0001')
    expect(waLink('6281200000001', 'Halo, paket A & B')).toBe('https://wa.me/6281200000001?text=Halo%2C%20paket%20A%20%26%20B')
  })
})

describe('what visitors see', () => {
  it('a poster shows on its last day and is gone the day after; the organizer stays', () => {
    expect(publicProviders([base], '2026-12-25')[0]!.items).toHaveLength(2)
    expect(publicProviders([base], '2026-12-26')[0]!.items.map((i) => i.name)).toEqual(['Gili'])
  })
  it('hides providers that are off or have no picture left', () => {
    expect(publicProviders([{ ...base, published: false }], '2026-12-20')).toEqual([])
    expect(publicProviders([{ ...base, items: [base.items[1]!] }], '2026-12-26')).toEqual([])
  })
  it('the day changes at midnight in Indonesia', () => {
    expect(todayWib(new Date('2026-12-25T16:59:00Z'))).toBe('2026-12-25')
    expect(todayWib(new Date('2026-12-25T17:00:00Z'))).toBe('2026-12-26')
  })
})

describe('saving from admin', () => {
  const body = { ...base, whatsapp: '0812-0000-0001' }
  it('cleans up a good form', () => {
    expect(readProvider({ ...body, name: '  Contoh OT ' })).toMatchObject({ ok: { name: 'Contoh OT', whatsapp: '6281200000001', items: base.items } })
  })
  it('says what is missing', () => {
    expect(readProvider({ ...body, name: ' ' })).toEqual({ error: 'Isi nama OT dulu' })
    expect(readProvider({ ...body, whatsapp: '12' })).toEqual({ error: 'Nomor WhatsApp belum benar' })
    expect(readProvider({ ...body, items: [] })).toEqual({ error: 'Unggah minimal satu poster' })
    expect(readProvider({ ...body, items: [{ image: '/a.webp', name: '' }] })).toEqual({ error: 'Isi nama paket ke-1' })
    expect(readProvider({ ...body, items: [{ image: '/a.webp', name: 'A', until: '2026-02-30' }] })).toHaveProperty('error')
    expect(readProvider(null)).toHaveProperty('error')
  })
  it('a rental\'s pictures need no name', () => {
    expect(readProvider({ ...body, kind: 'rental', items: [{ image: '/a.webp' }] })).toHaveProperty('ok')
  })
  it('refuses links that are not pictures on http', () => {
    for (const image of ['javascript:alert(1)', 'data:image/png;base64,x', '//evil.test/x', "https://x.test/a')", '']) expect(readProvider({ ...body, items: [{ image, name: 'A' }] })).toHaveProperty('error')
    expect(readProvider({ ...body, photo: 'javascript:x' })).toEqual({ error: 'Foto profil tidak valid' })
  })
})

describe('"Diunggah" date', () => {
  const now = new Date('2026-12-25T03:00:00Z')
  it('moves only when a picture is new', () => {
    expect(uploadedAtFor(base, [{ ...base.items[0]!, name: 'Gili baru' }], now)).toBe(base.uploadedAt)
    expect(uploadedAtFor(base, [{ ...base.items[0]!, image: '/c.webp' }], now)).toBe(now.toISOString())
    expect(uploadedAtFor(null, base.items, now)).toBe(now.toISOString())
  })
})
