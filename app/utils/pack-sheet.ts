import type { PackRecItem } from '~/types/content'

/**
 * The Barang catalog as a spreadsheet, so it can be written in Google Sheets or
 * Excel and brought in by pasting the cells (tab-separated) or uploading a .csv
 * (comma or semicolon — Excel in Indonesian locale writes semicolons).
 *
 * One row per item. Columns, any order, headers case-insensitive:
 *   barang*, grup, wajib, bersama, daftar_awal, jenis_trip, aktivitas, link, produk, id
 * Yes/no columns take ya/tidak (also y, yes, 1, true, x, ✓).
 * List columns (jenis_trip, aktivitas) take comma-separated values; empty = all.
 */

export const SHEET_COLUMNS = ['barang', 'grup', 'wajib', 'bersama', 'daftar_awal', 'jenis_trip', 'aktivitas', 'link', 'produk', 'id'] as const
type Col = (typeof SHEET_COLUMNS)[number]

// friendly header spellings people actually type
const ALIASES: Record<string, Col> = {
  barang: 'barang', nama: 'barang', 'nama barang': 'barang', item: 'barang', label: 'barang',
  grup: 'grup', group: 'grup', kelompok: 'grup', kategori: 'grup',
  wajib: 'wajib', required: 'wajib',
  bersama: 'bersama', shared: 'bersama', 'barang bersama': 'bersama',
  daftar_awal: 'daftar_awal', 'daftar awal': 'daftar_awal', starter: 'daftar_awal', awal: 'daftar_awal',
  jenis_trip: 'jenis_trip', 'jenis trip': 'jenis_trip', trip: 'jenis_trip', motif: 'jenis_trip', mats: 'jenis_trip',
  aktivitas: 'aktivitas', 'kategori aktivitas': 'aktivitas', cats: 'aktivitas',
  link: 'link', url: 'link', 'link referral': 'link', 'link afiliasi': 'link', referral: 'link',
  produk: 'produk', 'nama produk': 'produk', product: 'produk',
  id: 'id',
}

const YES = new Set(['ya', 'y', 'yes', '1', 'true', 'x', '✓', 'v', 'iya'])
const yes = (v: string) => YES.has(v.trim().toLowerCase())
const list = (v: string) => v.split(/[,;|]/).map((x) => x.trim()).filter(Boolean)

/** Split text into rows of cells: tab (pasted from a sheet), semicolon or comma, with "quoted" cells. */
export function parseTable(text: string): string[][] {
  const clean = text.replace(/^﻿/, '').replace(/\r\n?/g, '\n')
  const first = clean.split('\n', 1)[0] || ''
  const delim = first.includes('\t') ? '\t' : (first.split(';').length > first.split(',').length ? ';' : ',')
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < clean.length; i++) {
    const c = clean[i]!
    if (quoted) {
      if (c === '"' && clean[i + 1] === '"') { cell += '"'; i++ }
      else if (c === '"') quoted = false
      else cell += c
    } else if (c === '"' && cell === '') quoted = true
    else if (c === delim) { row.push(cell); cell = '' }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = '' }
    else cell += c
  }
  row.push(cell)
  rows.push(row)
  return rows.filter((r) => r.some((x) => x.trim()))
}

export interface SheetRow {
  /** 1-based row number in the sheet (header = 1) */
  line: number
  /** what the row says, even when it can't be imported */
  label: string
  item: PackRecItem | null
  errors: string[]
  warnings: string[]
  /** matched an existing catalog item (by id, else by name) */
  match?: string
}

export interface SheetResult {
  rows: SheetRow[]
  /** header problems that stop the import */
  fatal: string[]
}

export function readSheet(text: string, opts: { existing: PackRecItem[]; mats: string[]; cats: string[]; groups: string[] }): SheetResult {
  const table = parseTable(text)
  if (!table.length) return { rows: [], fatal: ['Belum ada isi. Tempel dari spreadsheet atau pilih file CSV.'] }
  const header = table[0]!.map((h) => ALIASES[h.trim().toLowerCase()])
  if (!header.includes('barang')) {
    return { rows: [], fatal: ['Kolom "barang" tidak ditemukan. Baris pertama harus berisi judul kolom, mis. barang, grup, wajib, link.'] }
  }
  const at = (cells: string[], col: Col) => {
    const i = header.indexOf(col)
    return i < 0 ? '' : (cells[i] ?? '').trim()
  }
  const matKeys = new Set(opts.mats)
  const catByLower = new Map(opts.cats.map((c) => [c.toLowerCase(), c]))
  const byId = new Map(opts.existing.map((r) => [r.id, r]))
  const byName = new Map(opts.existing.map((r) => [r.label.trim().toLowerCase(), r]))
  const seen = new Set<string>()

  const rows = table.slice(1).map((cells, i): SheetRow => {
    const line = i + 2
    const errors: string[] = []
    const warnings: string[] = []
    const label = at(cells, 'barang')
    if (!label) return { line, label: '', item: null, errors: ['Nama barang kosong'], warnings }
    const key = label.toLowerCase()
    if (seen.has(key)) warnings.push('Nama barang dobel di sheet; yang terakhir dipakai')
    seen.add(key)

    const link = at(cells, 'link')
    if (link && !/^https:\/\/\S+$/i.test(link)) errors.push('Link harus diawali https://')

    const rawMats = list(at(cells, 'jenis_trip')).map((m) => m.toLowerCase()).filter((m) => m !== 'semua')
    const badMats = rawMats.filter((m) => !matKeys.has(m))
    if (badMats.length) warnings.push(`Jenis trip tidak dikenal: ${badMats.join(', ')} (diabaikan)`)
    const rawCats = list(at(cells, 'aktivitas')).filter((c) => c.toLowerCase() !== 'semua')
    const badCats = rawCats.filter((c) => !catByLower.has(c.toLowerCase()))
    if (badCats.length) warnings.push(`Aktivitas tidak dikenal: ${badCats.join(', ')} (diabaikan)`)

    const group = at(cells, 'grup') || 'Lain-lain'
    if (!opts.groups.includes(group)) warnings.push(`Grup baru: ${group}`)

    const id = at(cells, 'id')
    const prev = (id && byId.get(id)) || byName.get(key)
    const item: PackRecItem = {
      id: prev?.id || id || 'r-' + slug(label),
      label,
      groups: [group],
      ...(yes(at(cells, 'wajib')) ? { req: true } : {}),
      ...(yes(at(cells, 'bersama')) ? { shared: true } : {}),
      ...(yes(at(cells, 'daftar_awal')) ? { starter: true } : {}),
      ...(rawMats.length - badMats.length ? { mats: rawMats.filter((m) => matKeys.has(m)) } : {}),
      ...(rawCats.length - badCats.length ? { cats: rawCats.filter((c) => catByLower.has(c.toLowerCase())).map((c) => catByLower.get(c.toLowerCase())!) } : {}),
      ...(link && !errors.length ? { url: link } : {}),
      ...(at(cells, 'produk') ? { product: at(cells, 'produk') } : {}),
    }
    return { line, label, item: errors.length ? null : item, errors, warnings, match: prev?.id }
  })
  return { rows, fatal: [] }
}

/** Apply a read sheet: "gabung" updates matches and adds new rows; "ganti" replaces the catalog. */
export function mergeSheet(existing: PackRecItem[], rows: SheetRow[], mode: 'gabung' | 'ganti'): PackRecItem[] {
  const incoming = rows.map((r) => r.item).filter((x): x is PackRecItem => !!x)
  // last row wins for a repeated name
  const byKey = new Map<string, PackRecItem>()
  for (const it of incoming) byKey.set(it.label.toLowerCase(), it)
  const fresh = [...byKey.values()]
  if (mode === 'ganti') return uniqueIds(fresh)
  const out = existing.map((r) => fresh.find((f) => f.id === r.id) || r)
  for (const f of fresh) if (!out.some((r) => r.id === f.id)) out.push(f)
  return uniqueIds(out)
}

/** The catalog as CSV (comma, quoted), ready to open in Sheets/Excel and edit. */
export function toCsv(recs: PackRecItem[]): string {
  const yn = (v?: boolean) => (v ? 'ya' : '')
  const q = (v: string) => (/[",\n;]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)
  const lines = [SHEET_COLUMNS.join(',')]
  for (const r of recs) {
    lines.push([
      r.label, r.groups?.[0] || '', yn(r.req), yn(r.shared), yn(r.starter),
      (r.mats || []).join(', '), (r.cats || []).join(', '), r.url || '', r.product || '', r.id,
    ].map((v) => q(String(v))).join(','))
  }
  return lines.join('\n') + '\n'
}

/** A small filled-in example to start from. */
export function packTemplateCsv(): string {
  return toCsv([
    { id: '', label: 'KTP', groups: ['Dokumen'], req: true, starter: true },
    { id: '', label: 'Powerbank 10.000 mAh', groups: ['Elektronik'], starter: true, url: 'https://s.shopee.co.id/contoh', product: 'Powerbank 10.000 mAh fast charging' },
    { id: '', label: 'Kotak P3K', groups: ['Perlengkapan'], shared: true, starter: true },
    { id: '', label: 'Dry bag 10 liter', groups: ['Perlengkapan'], mats: ['pantai', 'pulau'], cats: ['Tiket & atraksi'], url: 'https://s.shopee.co.id/contoh2' },
  ]).replace(/,\n/g, '\n')
}

function slug(s: string): string {
  return s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || Math.random().toString(36).slice(2, 8)
}

function uniqueIds(list: PackRecItem[]): PackRecItem[] {
  const seen = new Set<string>()
  return list.map((r) => {
    let id = r.id
    let n = 2
    while (seen.has(id)) id = `${r.id}-${n++}`
    seen.add(id)
    return id === r.id ? r : { ...r, id }
  })
}
