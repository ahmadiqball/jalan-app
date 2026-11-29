import type { Place, PlaceEn } from '~/types/guide'
import { PLACE_FIELDS, enProgress, placeUnits } from '~/utils/guide-i18n'

/**
 * Bulk import of places for one destination, from pasted Excel / Google Sheets
 * cells or a CSV file. Photos are never imported (`gallery` is left alone), and
 * an empty cell never overwrites what a place already has.
 *
 * English copy comes in `<kolom>_en` columns next to the Indonesian ones
 * (nama_en, deskripsi_singkat_en, tentang_en, ...). Written by the team, never
 * machine translated; an empty English cell keeps the English already there.
 *
 * Pure functions only, so the parsing can be checked without the app running.
 */

export const MAX_ROWS = 200

export type ImportStatus = 'new' | 'update' | 'error'

export interface ImportRow {
  /** 1-based position among the data rows (the header is not counted) */
  line: number
  status: ImportStatus
  errors: string[]
  name: string
  /** place type id, as it will be saved */
  type: string
  area: string
  /** the full place to save; absent when the row has errors */
  place?: Place
  /** English copy after this import: texts ready / texts that need it */
  en?: { done: number; total: number }
}

export interface ImportPlan {
  rows: ImportRow[]
  /** header cells that are not importable (photos, unknown columns) */
  ignored: string[]
  delimiter: string
  /** set when nothing can be imported at all, e.g. no "nama" column */
  fatal?: string
}

export interface ImportCtx {
  destinationId: string
  /** the destination's current places, to tell new rows from updates */
  existing: Place[]
  types: readonly { id: string; label: string }[]
  newId: () => string
}

/** columns of the template, in order */
export const TEMPLATE_HEADER = [
  'nama', 'nama_en', 'jenis', 'area', 'harga', 'harga_en', 'tag', 'tag_en',
  'deskripsi_singkat', 'deskripsi_singkat_en', 'tentang', 'tentang_en', 'tips', 'tips_en',
  'good_to_know', 'good_to_know_en', 'place_id', 'lat', 'lng', 'jam_buka', 'jam_buka_en',
  'badge', 'badge_en', 'url',
] as const

const norm = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g, '')

const ALIASES: Record<string, string[]> = {
  name: ['nama', 'namatempat', 'name'],
  type: ['jenis', 'tipe', 'type', 'kategori'],
  area: ['area', 'daerah'],
  priceText: ['harga', 'perkiraanharga', 'price', 'pricetext'],
  tags: ['tag', 'tags'],
  shortDesc: ['deskripsisingkat', 'singkat', 'shortdesc', 'shortdescription'],
  longDesc: ['tentang', 'deskripsipanjang', 'longdesc', 'longdescription'],
  tips: ['tips'],
  goodToKnow: ['goodtoknow', 'perluditahu'],
  gmapsPlaceId: ['placeid', 'googleplaceid', 'gmapsplaceid', 'googlemapsplaceid'],
  lat: ['lat', 'latitude'],
  lng: ['lng', 'lon', 'long', 'longitude'],
  openHours: ['jambuka', 'jamoperasional', 'openhours'],
  badge: ['badge', 'lencana'],
  url: ['url', 'situs', 'website', 'link'],
  // English copy, one column beside each Indonesian one
  nameEn: ['namaen', 'nameen', 'namaenglish'],
  priceTextEn: ['hargaen', 'priceen', 'pricetexten'],
  tagsEn: ['tagen', 'tagsen'],
  shortDescEn: ['deskripsisingkaten', 'singkaten', 'shortdescen'],
  longDescEn: ['tentangen', 'deskripsipanjangen', 'longdescen'],
  tipsEn: ['tipsen'],
  goodToKnowEn: ['goodtoknowen', 'perluditahuen', 'perludiketahuien'],
  openHoursEn: ['jambukaen', 'openhoursen'],
  badgeEn: ['badgeen'],
}

// words people use for a type that is not one of the four labels
const TYPE_ALIASES: Record<string, string> = {
  kuliner: 'makan', restoran: 'makan', wisata: 'aktivitas', villa: 'hotel', hiddengem: 'hidden_gem',
}

/** tab, semicolon or comma, whichever splits the header line the most */
export function detectDelimiter(text: string): string {
  const first = text.replace(/^﻿/, '').split(/\r?\n/).find((l) => l.trim()) || ''
  const count = (d: string) => first.split(d).length - 1
  let best = ','
  let max = 0
  for (const d of ['\t', ';', ',']) {
    if (count(d) > max) { best = d; max = count(d) }
  }
  return best
}

/** RFC 4180-style parser: quoted cells may hold the delimiter, quotes ("") and line breaks */
export function parseDelimited(text: string, delim: string): string[][] {
  const s = text.replace(/^﻿/, '')
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!
    if (quoted) {
      if (c === '"') {
        if (s[i + 1] === '"') { cell += '"'; i++ } else quoted = false
      } else cell += c
    } else if (c === '"' && cell === '') {
      quoted = true
    } else if (c === delim) {
      row.push(cell); cell = ''
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') i++
      row.push(cell); cell = ''
      rows.push(row); row = []
    } else cell += c
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row) }
  return rows.filter((r) => r.some((x) => x.trim() !== ''))
}

const nameKey = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim()

/** "-8,65" and "-8.65" both work; anything else is NaN */
function toNumber(s: string): number {
  const t = s.replace(/\s/g, '')
  return Number(/^-?\d+,\d+$/.test(t) ? t.replace(',', '.') : t)
}

function splitList(s: string, withComma = false): string[] {
  return s.split(withComma ? /[;|,\n]/ : /[;|\n]/).map((x) => x.trim()).filter(Boolean)
}

export function buildImport(text: string, ctx: ImportCtx): ImportPlan {
  const delimiter = detectDelimiter(text)
  const grid = parseDelimited(text, delimiter)
  const empty = (fatal: string): ImportPlan => ({ rows: [], ignored: [], delimiter, fatal })
  if (!grid.length) return empty('Belum ada data. Tempel baris judul kolom beserta isinya.')

  // header -> column index per field
  const col: Record<string, number> = {}
  const ignored: string[] = []
  grid[0]!.forEach((raw, i) => {
    const n = norm(raw)
    const field = Object.keys(ALIASES).find((f) => ALIASES[f]!.includes(n))
    if (field && !(field in col)) col[field] = i
    else if (raw.trim()) ignored.push(raw.trim())
  })
  if (!('name' in col)) return empty('Kolom "nama" tidak ada di baris pertama. Pakai templat supaya nama kolomnya sesuai.')

  const data = grid.slice(1)
  if (!data.length) return empty('Hanya ada baris judul. Tambahkan baris tempatnya di bawahnya.')
  if (data.length > MAX_ROWS) return empty(`Maksimal ${MAX_ROWS} baris sekali impor, sedangkan datamu ${data.length}. Bagi jadi beberapa bagian.`)

  const cell = (r: string[], f: string) => (f in col ? (r[col[f]!] ?? '').trim() : '')
  const existingByName = new Map(ctx.existing.map((p) => [nameKey(p.name), p]))
  const firstSeen = new Map<string, number>()

  const rows = data.map((r, idx): ImportRow => {
    const line = idx + 1
    const errors: string[] = []

    const name = cell(r, 'name').replace(/\s+/g, ' ')
    if (!name) errors.push('Nama kosong')
    else if (name.length > 120) errors.push('Nama terlalu panjang (maks 120 huruf)')
    const key = nameKey(name)
    if (name) {
      const dup = firstSeen.get(key)
      if (dup) errors.push(`Nama sama dengan baris ${dup}`)
      else firstSeen.set(key, line)
    }

    const rawType = cell(r, 'type')
    let type = ''
    if (rawType) {
      const n = norm(rawType)
      const hit = ctx.types.find((t) => norm(t.id) === n || norm(t.label) === n)
      type = hit?.id || TYPE_ALIASES[n] || ''
      if (!type) errors.push(`Jenis "${rawType}" tidak dikenal. Pilihan: ${ctx.types.map((t) => t.label).join(', ')}`)
    }

    const rawLat = cell(r, 'lat')
    const rawLng = cell(r, 'lng')
    let lat: number | undefined
    let lng: number | undefined
    if (rawLat || rawLng) {
      if (!rawLat || !rawLng) errors.push('Isi lat dan lng bersamaan')
      else {
        const la = toNumber(rawLat)
        const ln = toNumber(rawLng)
        if (!(la >= -90 && la <= 90)) errors.push('Lat harus angka antara -90 dan 90')
        else lat = la
        if (!(ln >= -180 && ln <= 180)) errors.push('Lng harus angka antara -180 dan 180')
        else lng = ln
      }
    }

    const url = cell(r, 'url')
    if (url && !/^https?:\/\/\S+$/i.test(url)) errors.push('URL harus diawali http:// atau https://')

    // only filled cells are written; empty ones leave an existing place as it is
    const fields: Partial<Place> = {}
    const text = (f: keyof Place, c: string) => { const v = cell(r, c); if (v) (fields as Record<string, unknown>)[f] = v }
    text('area', 'area')
    text('priceText', 'priceText')
    text('shortDesc', 'shortDesc')
    text('longDesc', 'longDesc')
    text('gmapsPlaceId', 'gmapsPlaceId')
    text('openHours', 'openHours')
    text('badge', 'badge')
    if (url) fields.url = url
    const tags = splitList(cell(r, 'tags'), true)
    if (tags.length) fields.tags = tags
    const tips = splitList(cell(r, 'tips'))
    if (tips.length) fields.tips = tips
    const gtk = splitList(cell(r, 'goodToKnow'))
    if (gtk.length) fields.goodToKnow = gtk
    if (lat !== undefined && lng !== undefined) { fields.lat = lat; fields.lng = lng }

    const existing = name ? existingByName.get(key) : undefined
    if (errors.length) {
      return { line, status: 'error', errors, name, type: type || existing?.type || '', area: fields.area || existing?.area || '' }
    }
    // an update keeps the place's own name, type (unless given), photos and everything not in the file
    const place: Place = existing
      ? { ...existing, ...fields, destinationId: ctx.destinationId, type: type || existing.type }
      : { id: ctx.newId(), destinationId: ctx.destinationId, name, type: type || 'aktivitas', ...fields }
    // English cells: each is written against the Indonesian it now sits next to;
    // an empty cell keeps the English the place already had
    const en: PlaceEn = { ...(existing?.en || {}) }
    for (const spec of PLACE_FIELDS) {
      const raw = cell(r, spec.field + 'En')
      if (!raw) continue
      const text = spec.kind === 'text' ? raw : splitList(raw, spec.kind === 'csv').join(spec.kind === 'csv' ? ', ' : '\n')
      const idValue = place[spec.field]
      const src = Array.isArray(idValue) ? idValue.join(spec.kind === 'csv' ? ', ' : '\n') : String(idValue ?? '')
      en[spec.field] = { text, src }
    }
    if (Object.keys(en).length) place.en = en
    const progress = enProgress(placeUnits(place))
    return {
      line,
      status: existing ? 'update' : 'new',
      errors,
      name: place.name,
      type: place.type,
      area: place.area || '',
      place,
      en: { done: progress.done, total: progress.total },
    }
  })

  return { rows, ignored, delimiter }
}

/** the template as a file: ";" separated with a BOM, which Excel with Indonesian settings opens in columns */
export function templateCsv(): string {
  const q = (v: string) => (/[;"\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)
  const rows: string[][] = [
    [...TEMPLATE_HEADER],
    ['Contoh Pantai Berpasir Putih', 'White Sand Beach (contoh)', 'aktivitas', 'Nama kecamatan', 'Gratis', 'Free', 'Pantai; Sunset', 'Beach; Sunset', 'Satu kalimat untuk kartu', 'One line for the card', 'Paragraf Tentang yang lebih panjang', 'A longer About paragraph', 'Datang sore; Bawa air minum', 'Come in the afternoon; Bring water', 'Tidak ada fasilitas makan; Parkir terbatas', 'No food stalls; Limited parking', '', '', '', 'Setiap hari 06-18', 'Daily 06-18', '', '', 'https://contoh.com'],
    ['Contoh Warung Makan Laut', '', 'makan', 'Nama kecamatan', 'Rp 40-80rb/orang', 'Rp 40-80k/person', 'Seafood', 'Seafood', 'Ikan bakar dekat pelabuhan', 'Grilled fish by the harbour', '', '', '', '', 'Tunai saja', 'Cash only', '', '', '', '', '', '', '', ''],
  ]
  return '﻿' + rows.map((r) => r.map(q).join(';')).join('\r\n')
}
