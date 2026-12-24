/** Place-type metadata and helpers for the Guides module. */
import type { Activity } from '~/types/domain'
import type { Place } from '~/types/guide'

export const PLACE_TYPES = [
  { id: 'hotel', label: 'Penginapan', icon: 'i-lucide-bed-double' },
  { id: 'makan', label: 'Makan & minum', icon: 'i-lucide-utensils' },
  { id: 'aktivitas', label: 'Aktivitas', icon: 'i-lucide-compass' },
  { id: 'hidden_gem', label: 'Hidden gem', icon: 'i-lucide-gem' },
] as const

const BY_ID = Object.fromEntries(PLACE_TYPES.map((t) => [t.id, t])) as Record<string, (typeof PLACE_TYPES)[number]>

export function placeTypeLabel(type: string): string {
  return BY_ID[type]?.label || type
}
export function placeTypeIcon(type: string): string {
  return BY_ID[type]?.icon || 'i-lucide-map-pin'
}

/** map a place type to the activity budget category used when adding to a trip */
export function placeTypeToCat(type: string): string {
  switch (type) {
    case 'hotel':
      return 'Penginapan'
    case 'makan':
      return 'Makan & minum'
    case 'aktivitas':
    case 'hidden_gem':
      return 'Tiket & atraksi'
    default:
      return 'Lain'
  }
}


/**
 * Best-effort rupiah amount from a curated price label, used to prefill the
 * activity cost (the user can still edit it). Ranges take the lower bound.
 *   "Rp 750.000 / malam" → 750000 · "Rp 80–150 rb/orang" → 80000 · "Rp 1,5 jt" → 1500000
 */
export function parsePriceText(text?: string): number {
  if (!text) return 0
  const m = text.match(/(\d[\d.,]*)\s*(?:[–-]\s*\d[\d.,]*\s*)?(rb|ribu|k|jt|juta)?\b/i)
  if (!m) return 0
  const unit = (m[2] || '').toLowerCase()
  if (!unit) return Number(m[1]!.replace(/\D/g, '')) || 0
  const n = Number.parseFloat(m[1]!.replace(',', '.'))
  if (!Number.isFinite(n)) return 0
  return Math.round(n * (unit === 'jt' || unit === 'juta' ? 1_000_000 : 1_000))
}

/**
 * A Kurasi Kelana place as a trip activity. The place's fields are copied
 * (name, category, location with its map pin, cost from the price text) and
 * `guidePlaceId` remembers where it came from.
 *
 * `route: true` also fills the Rute Kelana story fields that Kurasi already
 * has: "Ada apa di sana" from the short description, the first tip and the
 * first photo. "Kenapa ke sini" stays empty on purpose; the curator writes it.
 * Kurasi photos carry no credit, so the photo arrives without one (the credit
 * field in the activity editor is optional).
 */
export function placeToActivity(p: Place, o: { time?: string; route?: boolean } = {}): Omit<Activity, 'id'> {
  const act: Omit<Activity, 'id'> = {
    time: o.time || '',
    title: p.name,
    cat: placeTypeToCat(p.type),
    // the Indonesian name when the page shows an English one: it's what Maps knows
    place: p.area ? `${p.localName || p.name}, ${p.area}` : p.localName || p.name,
    cost: parsePriceText(p.priceText),
    dur: 60,
    note: '',
    guidePlaceId: p.id,
  }
  if (p.gmapsPlaceId) act.placeId = p.gmapsPlaceId
  if (o.route) {
    if (p.shortDesc) act.what = p.shortDesc
    if (p.tips?.[0]) act.tip = p.tips[0]
    if (p.gallery?.[0]) act.photo = p.gallery[0]
  }
  return act
}

/** a place type's colour on maps and chips (Kelana palette) */
export const PLACE_TYPE_COLOR: Record<string, string> = { hotel: '#9C86D6', makan: '#F0713A', aktivitas: '#0E6E76', hidden_gem: '#E9A800' }
export const placeTypeColor = (type: string) => PLACE_TYPE_COLOR[type] || '#10262B'

/**
 * The broad area of a place, for grouping: the last part of "Jungutbatu, Nusa
 * Lembongan", tidied, and folded into a more common spelling when it is only a
 * typo away ("Nusa Lemvbongan" → "Nusa Lembongan").
 */
export function areaGroups(areas: (string | undefined)[]): (string | null)[] {
  const broad = areas.map((a) => {
    const s = (a || '').split(',').pop()!.trim().replace(/\s+/g, ' ')
    return s ? s.replace(/\b\p{L}/gu, (c) => c.toUpperCase()) : null
  })
  const count = new Map<string, number>()
  for (const b of broad) if (b) count.set(b, (count.get(b) || 0) + 1)
  const common = [...count.entries()].sort((x, y) => y[1] - x[1]).map(([k]) => k)
  const fold = (s: string) => common.find((c) => c !== s && (count.get(c) || 0) > (count.get(s) || 0) && editDistance(c.toLowerCase(), s.toLowerCase()) <= 2) || s
  return broad.map((b) => (b ? fold(b) : null))
}

function editDistance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)])
  for (let j = 1; j <= b.length; j++) d[0]![j] = j
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i]![j] = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1))
  }
  return d[a.length]![b.length]!
}
