import type { Tx } from '~/types/domain'
import type { Destination, DestinationEn, Place, PlaceEn } from '~/types/guide'
import type { TxUnit, UnitStatus } from '~/utils/route-i18n'
import { autoEnHours, autoEnLabel, autoEnPrice, autoEnTags } from '~/utils/guide-auto-en'

/**
 * English copy for Kurasi Kelana, written by the team. Same idea as Rute
 * Kelana (utils/route-i18n): the English sits beside the Indonesian in `en`,
 * each text remembers the Indonesian it was written from, and a changed
 * Indonesian shows up as "cek ulang".
 *
 * List fields are edited as text, exactly like their Indonesian editor:
 * tags / goodFor / tripTypes comma-separated, tips / goodToKnow one per line.
 * Names and regions are mostly proper nouns, so their English is optional.
 *
 * Price, opening hours, tags and badge are not written by hand: they follow
 * a few patterns and get their English from utils/guide-auto-en.
 */

type Kind = 'text' | 'csv' | 'lines'
interface FieldSpec<F extends string> { field: F; label: string; kind: Kind; optional?: boolean; multiline?: boolean }

export const DEST_FIELDS: FieldSpec<keyof DestinationEn & keyof Destination>[] = [
  { field: 'name', label: 'Nama destinasi', kind: 'text', optional: true },
  { field: 'region', label: 'Region', kind: 'text', optional: true },
  { field: 'summary', label: 'Ringkasan', kind: 'text', multiline: true },
  { field: 'bestTime', label: 'Waktu terbaik', kind: 'text' },
  { field: 'idealDuration', label: 'Durasi ideal', kind: 'text' },
  { field: 'goodFor', label: 'Cocok untuk (pisah koma)', kind: 'csv' },
  { field: 'tripTypes', label: 'Tipe perjalanan (pisah koma)', kind: 'csv' },
  { field: 'tips', label: 'Tips perjalanan (satu per baris)', kind: 'lines', multiline: true },
]

export const PLACE_FIELDS: FieldSpec<keyof PlaceEn & keyof Place>[] = [
  { field: 'name', label: 'Nama', kind: 'text', optional: true },
  { field: 'shortDesc', label: 'Deskripsi singkat', kind: 'text' },
  { field: 'longDesc', label: 'Tentang', kind: 'text', multiline: true },
  { field: 'tips', label: 'Tips (satu per baris)', kind: 'lines', multiline: true },
  { field: 'goodToKnow', label: 'Perlu diketahui (satu per baris)', kind: 'lines', multiline: true },
]

/** The Indonesian of a field as one string, the way the editor shows it. */
function srcOf(v: unknown, kind: Kind): string {
  if (Array.isArray(v)) return v.map((x) => String(x).trim()).filter(Boolean).join(kind === 'csv' ? ', ' : '\n')
  return String(v ?? '').trim()
}
/** English text back into the field's shape. */
function fromText(text: string, kind: Kind): string | string[] {
  if (kind === 'csv') return text.split(',').map((x) => x.trim()).filter(Boolean)
  if (kind === 'lines') return text.split('\n').map((x) => x.trim()).filter(Boolean)
  return text
}

export function txStatus(src: string, tx: Tx | undefined): UnitStatus {
  if (!tx?.text.trim()) return 'missing'
  return tx.src.trim() !== src.trim() ? 'stale' : 'done'
}

export interface GuideUnit extends TxUnit {
  /** "dest" or a place id */
  owner: string
  field: string
  optional: boolean
}

function unitsOf<T extends object>(obj: T, en: Record<string, Tx | undefined> | undefined, specs: FieldSpec<string>[], owner: string, section: string): GuideUnit[] {
  const out: GuideUnit[] = []
  for (const s of specs) {
    const src = srcOf((obj as Record<string, unknown>)[s.field], s.kind)
    if (!src) continue
    const tx = en?.[s.field]
    out.push({
      key: `${owner}.${s.field}`, owner, field: s.field, section, label: s.label + (s.optional ? ' (opsional)' : ''),
      src, en: tx, status: txStatus(src, tx), multiline: !!s.multiline, optional: !!s.optional,
    })
  }
  return out
}

export const destUnits = (d: Destination) => unitsOf(d, d.en as Record<string, Tx> | undefined, DEST_FIELDS, 'dest', 'Destinasi')
export const placeUnits = (p: Place) => unitsOf(p, p.en as Record<string, Tx> | undefined, PLACE_FIELDS, p.id, p.name || 'Tempat')

/** Counts that matter: optional texts (names) never count as missing. */
export function enProgress(units: GuideUnit[]) {
  const req = units.filter((u) => !u.optional || u.status !== 'missing')
  const done = req.filter((u) => u.status === 'done').length
  return {
    total: req.length,
    done,
    missing: req.filter((u) => u.status === 'missing').length,
    stale: req.filter((u) => u.status === 'stale').length,
    complete: done === req.length,
  }
}

/** Write one English text on an `en` object (mutates and returns it). Empty text removes it. */
export function setGuideEn<E extends object>(en: E, field: string, text: string, src: string): E {
  const map = en as Record<string, Tx | undefined>
  if (text.trim()) map[field] = { text, src }
  else delete map[field]
  return en
}

function localize<T extends object>(obj: T & { en?: object }, locale: string, specs: FieldSpec<string>[]): T {
  const { en, ...rest } = obj
  if (locale !== 'en' || !en) return rest as T
  const out = { ...rest } as Record<string, unknown>
  for (const s of specs) {
    const tx = (en as Record<string, Tx | undefined>)[s.field]
    if (tx?.text.trim()) out[s.field] = fromText(tx.text, s.kind)
  }
  return out as T
}

/** The destination (and its places) as a visitor on `locale` reads it. Missing English keeps the Indonesian. */
export function localizeDestination<D extends Destination & { places?: Place[] }>(d: D, locale: string): D {
  const out = localize(d, locale, DEST_FIELDS) as D
  if (d.places) out.places = d.places.map((p) => localizePlace(p, locale))
  return out
}
export function localizePlace<P extends Place>(p: P, locale: string): P {
  const out = localize(p, locale, PLACE_FIELDS) as P & { destination?: Destination }
  if (locale === 'en') Object.assign(out, autoEnPlace(p))
  if (out.name !== p.name) out.localName = p.name
  const dest = (p as P & { destination?: Destination }).destination
  if (dest) out.destination = localize(dest, locale, DEST_FIELDS)
  return out
}

/** The automatic English of a place's price, hours, tags and badge (see utils/guide-auto-en). */
export function autoEnPlace(p: Pick<Place, 'priceText' | 'openHours' | 'tags' | 'badge'>) {
  return { priceText: autoEnPrice(p.priceText), openHours: autoEnHours(p.openHours), tags: autoEnTags(p.tags), badge: autoEnLabel(p.badge) }
}
