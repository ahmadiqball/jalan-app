/**
 * Rental and open trip providers of a Kurasi destination: a name, a WhatsApp
 * number and pictures (pricelists or posters). Shared by the server (checks and
 * what the public sees) and the app (forms and cards).
 */
export type ProviderKind = 'rental' | 'open_trip'

export interface ProviderItem {
  id: string
  /** an open trip's package name; a rental may leave it empty */
  name: string
  image: string
  /** last day it shows on the public page (YYYY-MM-DD); empty = no end */
  until?: string
}

export interface Provider {
  id: string
  destinationId: string
  kind: ProviderKind
  name: string
  photo?: string
  /** digits with country code, as wa.me wants it: 6281234567890 */
  whatsapp: string
  items: ProviderItem[]
  published: boolean
  /** when a picture was last added or replaced (ISO); set by the server */
  uploadedAt?: string
}

export const MAX_PROVIDER_ITEMS = 12

/** "0812-3456-7890", "+62 812…", "812…" -> "62812…"; '' when it can't be a phone number */
export function normalizeWa(input: string): string {
  const raw = String(input || '').trim()
  // anything but digits and the usual separators is a typo, not a number
  if (!/^\+?[\d\s().-]+$/.test(raw)) return ''
  let d = raw.replace(/\D/g, '')
  if (raw.startsWith('+')) d = d.replace(/^620/, '62')
  else if (d.startsWith('0')) d = '62' + d.slice(1)
  else if (d.startsWith('8')) d = '62' + d
  else d = d.replace(/^620/, '62')
  return /^[1-9]\d{8,14}$/.test(d) ? d : ''
}

/** "6281234567890" -> "0812-3456-7890"; other countries keep their +code */
export function formatWa(wa: string): string {
  if (!wa) return ''
  if (!wa.startsWith('62')) return '+' + wa
  const d = '0' + wa.slice(2)
  return [d.slice(0, 4), d.slice(4, 8), d.slice(8)].filter(Boolean).join('-')
}

export function waLink(wa: string, text = ''): string {
  return `https://wa.me/${wa}${text ? `?text=${encodeURIComponent(text)}` : ''}`
}

/** today in Indonesia (WIB), YYYY-MM-DD */
export function todayWib(now = new Date()): string {
  return new Date(now.getTime() + 7 * 3600_000).toISOString().slice(0, 10)
}

/** past its "tampil sampai" day; it still shows on the day itself */
export const itemExpired = (it: Pick<ProviderItem, 'until'>, today = todayWib()): boolean => !!it.until && it.until < today

/** What visitors get: published providers, without expired pictures; a provider with none left is out. */
export function publicProviders(list: Provider[], today = todayWib()): Provider[] {
  return list
    .filter((p) => p.published)
    .map((p) => ({ ...p, items: p.items.filter((it) => !itemExpired(it, today)) }))
    .filter((p) => p.items.length > 0)
}

const isImageUrl = (v: unknown): v is string => typeof v === 'string' && v.length <= 1000 && /^(https?:\/\/|\/(?!\/))[^\s"'()\\<>]+$/.test(v)
function isDay(v: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false
  const d = new Date(v + 'T00:00:00Z')
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v
}

/** A provider from the admin form, cleaned up, or the reason it can't be saved. */
export function readProvider(body: unknown): { ok: Omit<Provider, 'id' | 'uploadedAt'> } | { error: string } {
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>
  const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '')
  const kind = b.kind
  if (kind !== 'rental' && kind !== 'open_trip') return { error: 'Pilih jenisnya: rental atau open trip' }
  const destinationId = str(b.destinationId)
  if (!destinationId) return { error: 'Destinasi wajib' }
  const name = str(b.name).slice(0, 80)
  if (!name) return { error: kind === 'rental' ? 'Isi nama rental dulu' : 'Isi nama OT dulu' }
  const whatsapp = normalizeWa(str(b.whatsapp))
  if (!whatsapp) return { error: 'Nomor WhatsApp belum benar' }
  const photo = str(b.photo)
  if (photo && !isImageUrl(photo)) return { error: 'Foto profil tidak valid' }

  const rawItems = Array.isArray(b.items) ? b.items : []
  if (!rawItems.length) return { error: kind === 'rental' ? 'Unggah gambar pricelist dulu' : 'Unggah minimal satu poster' }
  if (rawItems.length > MAX_PROVIDER_ITEMS) return { error: `Maksimal ${MAX_PROVIDER_ITEMS} gambar` }
  const items: ProviderItem[] = []
  for (const [i, x] of rawItems.entries()) {
    const it = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>
    if (!isImageUrl(it.image)) return { error: `Gambar ke-${i + 1} tidak valid` }
    const itemName = str(it.name).slice(0, 40)
    if (kind === 'open_trip' && !itemName) return { error: `Isi nama paket ke-${i + 1}` }
    const until = str(it.until)
    if (until && !isDay(until)) return { error: `Tanggal gambar ke-${i + 1} tidak valid` }
    items.push({ id: str(it.id).slice(0, 40) || `it-${i + 1}`, name: itemName, image: it.image, ...(until ? { until } : {}) })
  }
  return { ok: { destinationId, kind, name, ...(photo ? { photo } : {}), whatsapp, items, published: b.published === true } }
}

/** "Diunggah" follows the pictures: renaming or changing the number doesn't make a pricelist look fresh. */
export function uploadedAtFor(prev: Pick<Provider, 'items' | 'uploadedAt'> | null, items: ProviderItem[], now = new Date()): string {
  const had = new Set((prev?.items ?? []).map((it) => it.image))
  const fresh = !prev?.uploadedAt || items.some((it) => !had.has(it.image))
  return fresh ? now.toISOString() : prev!.uploadedAt!
}
