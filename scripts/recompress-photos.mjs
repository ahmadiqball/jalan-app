// Recompress photos already uploaded to Supabase Storage (bucket "guides") the
// same way the admin upload now does in the browser: fit 1600px, WebP q0.82.
//
//   node --env-file=.env scripts/recompress-photos.mjs           # dry run: list what would change
//   node --env-file=.env scripts/recompress-photos.mjs --write   # upload smaller copies, repoint content
//
// Nothing is deleted: each smaller copy is a new file ("<name>-c.webp") and the
// original stays, so links already copied into trips or saved items keep working.
// References are rewritten in destinations, places, templates and app_content.
import { createClient } from '@supabase/supabase-js'
import { chromium } from 'playwright-core'
import { findChromium } from '../tests/e2e/harness.mjs'

const WRITE = process.argv.includes('--write')
const BUCKET = 'guides'
const MIN_BYTES = 400_000 // smaller files are left alone
const MAX_SIDE = 1600
const QUALITY = 0.82

const sb = createClient(process.env.NUXT_SUPABASE_URL, process.env.NUXT_SUPABASE_SERVICE_KEY, { auth: { persistSession: false } })
const publicUrl = (p) => sb.storage.from(BUCKET).getPublicUrl(p).data.publicUrl
const kb = (n) => `${Math.round(n / 1000)} KB`

/** every file in the bucket, with its size */
async function listAll(prefix = '') {
  const out = []
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await sb.storage.from(BUCKET).list(prefix, { limit: 1000, offset })
    if (error) throw error
    for (const o of data) {
      const p = prefix ? `${prefix}/${o.name}` : o.name
      if (!o.id) out.push(...(await listAll(p))) // a folder
      else out.push({ path: p, size: o.metadata?.size ?? 0, type: o.metadata?.mimetype ?? '' })
    }
    if (data.length < 1000) return out
  }
}

const files = (await listAll()).filter((f) => f.size > MIN_BYTES && /^image\/(jpeg|png|webp|avif|bmp)$/.test(f.type) && !/-c\.webp$/.test(f.path))
console.log(`${files.length} foto di atas ${kb(MIN_BYTES)}`)
if (!files.length) process.exit(0)

const browser = await chromium.launch({ executablePath: findChromium(), headless: true, args: ['--no-sandbox'] })
const page = await browser.newPage()
/** the browser's own decoder and WebP encoder, like the upload uses */
async function encode(bytes, type) {
  const b64 = await page.evaluate(async ({ b64, type, max, q }) => {
    const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
    const bmp = await createImageBitmap(new Blob([bin], { type }), { imageOrientation: 'from-image' })
    const s = Math.min(1, max / Math.max(bmp.width, bmp.height))
    const c = new OffscreenCanvas(Math.round(bmp.width * s), Math.round(bmp.height * s))
    const ctx = c.getContext('2d')
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(bmp, 0, 0, c.width, c.height)
    const blob = await c.convertToBlob({ type: 'image/webp', quality: q })
    const buf = new Uint8Array(await blob.arrayBuffer())
    let str = ''
    for (let i = 0; i < buf.length; i += 0x8000) str += String.fromCharCode(...buf.subarray(i, i + 0x8000))
    return btoa(str)
  }, { b64: Buffer.from(bytes).toString('base64'), type, max: MAX_SIDE, q: QUALITY })
  return Buffer.from(b64, 'base64')
}

const swap = new Map() // old public URL -> new public URL
let before = 0, after = 0
for (const f of files) {
  const { data, error } = await sb.storage.from(BUCKET).download(f.path)
  if (error) { console.log(`  lewati ${f.path}: ${error.message}`); continue }
  const small = await encode(new Uint8Array(await data.arrayBuffer()), f.type)
  if (small.length >= f.size * 0.8) { console.log(`  lewati ${f.path}: hanya ${kb(f.size)} -> ${kb(small.length)}`); continue }
  const next = f.path.replace(/\.[^./]+$/, '') + '-c.webp'
  console.log(`  ${f.path}: ${kb(f.size)} -> ${kb(small.length)}`)
  before += f.size; after += small.length
  if (WRITE) {
    const { error: upErr } = await sb.storage.from(BUCKET).upload(next, small, { contentType: 'image/webp', upsert: true, cacheControl: '31536000' })
    if (upErr) { console.log(`    gagal unggah: ${upErr.message}`); continue }
  }
  swap.set(publicUrl(f.path), publicUrl(next))
}
await browser.close()
console.log(`total ${kb(before)} -> ${kb(after)}`)

/** replace every old URL inside a value (string, array or JSON) */
const rewrite = (v) => {
  if (v == null) return v
  let s = JSON.stringify(v)
  for (const [a, b] of swap) s = s.split(a).join(b)
  return JSON.parse(s)
}
const TABLES = [
  ['destinations', ['card_image', 'hero_image']],
  ['places', ['gallery']],
  ['templates', ['data']],
  ['app_content', ['data']],
]
for (const [table, cols] of TABLES) {
  const { data: rows, error } = await sb.from(table).select(['id', ...cols].join(','))
  if (error) { console.log(`${table}: ${error.message}`); continue }
  let n = 0
  for (const row of rows) {
    const patch = {}
    for (const c of cols) {
      const v = rewrite(row[c])
      if (JSON.stringify(v) !== JSON.stringify(row[c])) patch[c] = v
    }
    if (!Object.keys(patch).length) continue
    n++
    if (WRITE) {
      const { error: e } = await sb.from(table).update(patch).eq('id', row.id)
      if (e) console.log(`  ${table}/${row.id}: ${e.message}`)
    }
  }
  console.log(`${table}: ${n} baris ${WRITE ? 'diperbarui' : 'akan diperbarui'}`)
}
if (!WRITE) console.log('Dry run. Jalankan dengan --write untuk menerapkan.')
