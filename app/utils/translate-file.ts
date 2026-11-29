import type { Tx } from '~/types/domain'
import type { UnitStatus } from '~/utils/route-i18n'

/**
 * English by AI round trip, for Rute and Kurasi Kelana.
 *
 * The team writes Indonesian only. The admin downloads a JSON of every text
 * that still needs English (missing, or the Indonesian changed since), pastes
 * it with TRANSLATE_PROMPT into any AI chat, and uploads the answer. Each item
 * carries the Indonesian it was exported with, so an answer that comes back
 * after the Indonesian was edited again is skipped instead of saving English
 * for text that no longer exists.
 */

/** One text on the English map (route units and Kurasi units both fit). */
export interface MapUnit {
  key: string
  section: string
  label: string
  src: string
  en?: Tx
  status: UnitStatus
  multiline: boolean
  /** names: English is welcome but not required, so they're never "missing" */
  optional?: boolean
}

export const FILE_VERSION = 'translate-v1'

export interface TranslateItem {
  key: string
  /** where it appears, for the translator: "Hari 1 · Langsung ke Gili Air › Judul hari" */
  context: string
  /** the Indonesian */
  id: string
  /** the English, filled in by the AI */
  en: string
}
export interface TranslateFile {
  kelana: typeof FILE_VERSION
  type: 'rute' | 'kurasi'
  /** route id or destination id */
  ref: string
  name: string
  items: TranslateItem[]
}

/** Does this text need (new) English? Optional names only when their English went stale. */
export const needsEnglish = (u: MapUnit) => u.status === 'stale' || (u.status === 'missing' && !u.optional)

export function buildExport(type: TranslateFile['type'], ref: string, name: string, units: MapUnit[]): TranslateFile {
  return {
    kelana: FILE_VERSION,
    type,
    ref,
    name,
    items: units.filter(needsEnglish).map((u) => ({ key: u.key, context: `${u.section} › ${u.label}`, id: u.src, en: '' })),
  }
}

export const exportFileName = (f: TranslateFile) => `kelana-${f.type}-${f.ref}-english.json`

export const TRANSLATE_PROMPT = `You are translating travel content for Kelana, an Indonesian trip-planning app, from Indonesian into English.

I'll paste a JSON file. For every item in "items", write the English translation of "id" into "en". Use "context" to understand where the text appears. Return the whole file as valid JSON, with nothing before or after it.

Rules:
- Only fill in "en". Don't change "kelana", "type", "ref", "name", "key", "context" or "id", and don't add, remove or reorder items.
- Keep place names, landmarks, dishes and local terms as they are (Gili Air, Pelabuhan Bangsal, nasi campur, warung, becak). Add a short explanation only when an English reader would be lost.
- Write natural, friendly, practical English for travellers. Short sentences, no marketing words, no exclamation marks.
- Keep the same line breaks: a text with several lines (one tip or reason per line) gets the same number of lines.
- Comma-separated lists stay comma-separated, in the same order.
- Money: keep "Rp" and write thousands with commas (Rp 75.000 becomes Rp 75,000). Use the 24-hour times as written.
- Don't add notes, comments or text outside the JSON.`

export type ParseResult = { file: TranslateFile } | { error: string }

/** Read what came back from the AI chat: tolerates code fences and text around the JSON. */
export function parseTranslateFile(raw: string): ParseResult {
  let text = raw.trim()
  if (!text) return { error: 'File kosong.' }
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start < 0 || end <= start) return { error: 'Tidak ada JSON di dalamnya. Salin jawaban AI apa adanya, mulai dari tanda {.' }
  text = text.slice(start, end + 1)
  let data: unknown
  try { data = JSON.parse(text) } catch {
    return { error: 'JSON-nya rusak, biasanya karena jawaban AI terpotong. Minta AI mengirim ulang file lengkapnya.' }
  }
  const f = data as Partial<TranslateFile>
  if (!f || f.kelana !== FILE_VERSION || !Array.isArray(f.items)) return { error: 'Ini bukan file terjemahan Kelana. Pakai file dari tombol "Unduh JSON".' }
  if (f.type !== 'rute' && f.type !== 'kurasi') return { error: 'Jenis file tidak dikenal.' }
  const items = f.items.filter((x): x is TranslateItem => !!x && typeof x === 'object' && typeof (x as TranslateItem).key === 'string')
  return { file: { kelana: FILE_VERSION, type: f.type, ref: String(f.ref ?? ''), name: String(f.name ?? ''), items } }
}

export type ImportStatus = 'new' | 'update' | 'same' | 'changed' | 'empty' | 'unknown'
export interface ImportRow {
  key: string
  section: string
  label: string
  /** the Indonesian now */
  src: string
  /** the English from the file */
  en: string
  status: ImportStatus
}
export interface ImportPlan {
  rows: ImportRow[]
  /** what will be saved */
  apply: { key: string; text: string; src: string }[]
  counts: Record<ImportStatus, number>
}

/**
 * What uploading `file` would do to `units`. `expect` must match the editor
 * the file is uploaded into, so a Lombok file can't land on Bali.
 */
export function planImport(file: TranslateFile, units: MapUnit[], expect: { type: TranslateFile['type']; ref: string; name: string }): ImportPlan | { error: string } {
  if (file.type !== expect.type || file.ref !== expect.ref) {
    return { error: `File ini untuk ${file.type === 'rute' ? 'rute' : 'destinasi'} "${file.name || file.ref}", bukan "${expect.name}". Unduh dan terjemahkan file dari halaman ini.` }
  }
  const byKey = new Map(units.map((u) => [u.key, u]))
  const rows: ImportRow[] = []
  const apply: ImportPlan['apply'] = []
  const counts: Record<ImportStatus, number> = { new: 0, update: 0, same: 0, changed: 0, empty: 0, unknown: 0 }
  const seen = new Set<string>()
  for (const it of file.items) {
    if (seen.has(it.key)) continue
    seen.add(it.key)
    const u = byKey.get(it.key)
    const en = typeof it.en === 'string' ? it.en.trim() : ''
    let status: ImportStatus
    if (!u) status = 'unknown'
    else if (!en) status = 'empty'
    // the Indonesian was edited after the export: this English describes old text
    else if ((it.id ?? '').trim() !== u.src.trim()) status = 'changed'
    else if (u.en?.text.trim() === en && u.status === 'done') status = 'same'
    else status = u.en?.text.trim() ? 'update' : 'new'
    counts[status]++
    rows.push({ key: it.key, section: u?.section ?? '', label: u?.label ?? it.context ?? it.key, src: u?.src ?? it.id ?? '', en, status })
    if (u && (status === 'new' || status === 'update')) apply.push({ key: u.key, text: en, src: u.src })
  }
  return { rows, apply, counts }
}
