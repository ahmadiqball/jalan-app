// E2E harness for the handoff features. Runs against a local build on :3000.
// Every write the app makes (trips, content, admin) goes to an in-memory fake,
// so nothing touches the real Supabase. Public reads (routes, Kurasi, catalog)
// come from the real server.
import { chromium } from 'playwright-core'
import fs from 'fs'
import path from 'path'
import os from 'os'

export const BASE = process.env.BASE_URL || 'http://localhost:3000'
export const OUT = process.env.E2E_OUT || 'scratch/e2e'
const ref = new URL(process.env.NUXT_PUBLIC_SUPABASE_URL).hostname.split('.')[0]

function findChromium() {
  const base = path.join(os.homedir(), '.cache/ms-playwright')
  for (const d of fs.readdirSync(base)) for (const c of ['chrome-linux64/chrome', 'chrome-headless-shell-linux64/chrome-headless-shell']) {
    const p = path.join(base, d, c)
    if (fs.existsSync(p)) return p
  }
  throw new Error('no chromium')
}

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
function session(email, name) {
  const exp = Math.floor(Date.now() / 1000) + 86400
  const user = { id: 'user-' + email, email, aud: 'authenticated', role: 'authenticated', user_metadata: { name }, app_metadata: {} }
  const jwt = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: user.id, email, exp, role: 'authenticated' })}.sig`
  return { access_token: jwt, refresh_token: 'r', token_type: 'bearer', expires_in: 86400, expires_at: exp, user }
}

export const PREMIUM = { status: 'active', plan: 'premium', expiresAt: '2027-06-01T00:00:00Z', cancelledAt: null, maxTrips: 99, maxMembers: 20, maxBudgetVersions: 10, guides: true }

/** Fake trip backend with the same version rules as server/api/trips/[id].put.ts */
export class Backend {
  constructor(trips = []) {
    this.rows = new Map(trips.map((t) => [t.id, { data: structuredClone(t), version: 1 }]))
    this.puts = []
    this.contentPuts = []
    this.emailPrefs = { newsletter: false, promos: false }
    this.emailPuts = []
  }
  list() { return [...this.rows.values()].map((r) => ({ ...structuredClone(r.data), _v: r.version, _role: 'owner' })) }
  get(id) { return this.rows.get(id)?.data }
  /** another member saves from their phone */
  remoteEdit(id, fn) { const r = this.rows.get(id); fn(r.data); r.version++ }
}

let browser
export async function start() { browser = await chromium.launch({ executablePath: findChromium(), headless: true, args: ['--no-sandbox', ...(process.env.UI_GL ? GL_ARGS : [])] }) }
// software WebGL so MapLibre maps render in headless captures (opt-in: slower)
export const GL_ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
export { findChromium }
export async function stop() { await browser.close() }

const results = []
export function report() { return results }

/**
 * One test case = one browser context with its own video.
 * opts: { user: {email,name} | null, backend, desktop, admin, offlineOk }
 */
export async function runCase(meta, opts, fn) {
  const dir = path.join(OUT, meta.id)
  fs.mkdirSync(dir, { recursive: true })
  const viewport = opts.desktop ? { width: 1280, height: 800 } : { width: opts.width || 390, height: 844 }
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: opts.desktop ? 1 : 2, recordVideo: { dir, size: viewport }, serviceWorkers: opts.sw ? 'allow' : 'block', permissions: ['clipboard-read', 'clipboard-write'] })
  const backend = opts.backend || new Backend()
  const user = opts.user
  if (user) {
    await ctx.addInitScript(([k, v, email, name]) => {
      if (!sessionStorage.getItem('e2e-init')) {
        localStorage.setItem(k, v)
        localStorage.setItem('session', JSON.stringify({ authed: true, email, name }))
        sessionStorage.setItem('e2e-init', '1')
      }
    }, [`sb-${ref}-auth-token`, JSON.stringify(session(user.email, user.name)), user.email, user.name])
  }
  await ctx.route(/supabase\.co\/auth/, (r) => r.abort())
  await ctx.route('**/api/me', (r) => r.fulfill({ json: user ? { authed: true, email: user.email, isAdmin: !!opts.admin, subscription: opts.plan || PREMIUM, lockedTripIds: [] } : { authed: false, isAdmin: false, email: '', subscription: { status: 'none' }, lockedTripIds: [] } }))
  await ctx.route('**/api/billing/orders', (r) => r.fulfill({ json: [] }))
  await ctx.route('**/api/email-prefs', (r) => {
    if (r.request().method() === 'PUT') { const b = r.request().postDataJSON(); backend.emailPuts.push(b); Object.assign(backend.emailPrefs, b) }
    r.fulfill({ json: backend.emailPrefs })
  })
  await ctx.route('**/api/saved', (r) => r.fulfill({ json: { guideIds: [], placeIds: [], guides: [], places: [] } }))
  await ctx.route('**/api/trips', (r) => r.fulfill({ json: backend.list() }))
  await ctx.route(/\/api\/trips\/[^/]+$/, async (r) => {
    const id = r.request().url().split('/').pop()
    if (r.request().method() === 'DELETE') { backend.rows.delete(id); return r.fulfill({ json: { ok: true } }) }
    const body = r.request().postDataJSON()
    backend.puts.push(structuredClone(body))
    const { _v, _shareId, _role, ...trip } = body
    const row = backend.rows.get(id)
    if (row && typeof _v === 'number' && _v !== row.version) {
      return r.fulfill({ status: 409, json: { statusCode: 409, statusMessage: 'Trip sudah diubah di tempat lain', data: { ...structuredClone(row.data), _v: row.version, _role: 'owner' } } })
    }
    const next = { data: trip, version: (row?.version || 0) + 1 }
    backend.rows.set(id, next)
    return r.fulfill({ json: { ...trip, _v: next.version, _role: 'owner' } })
  })
  // admin: reads mirror the public data, writes are captured
  await ctx.route('**/api/admin/templates', async (r) => r.fulfill({ response: await r.fetch({ url: BASE + '/api/templates' }) }))
  await ctx.route(/\/api\/admin\/templates\/[^/]+$/, (r) => { backend.contentPuts.push({ url: r.request().url(), body: r.request().postDataJSON() }); r.fulfill({ json: { ok: true } }) })
  // admin Kurasi: reads mirror the public guide data, saves are captured
  await ctx.route('**/api/admin/destinations', async (r) => r.fulfill({ response: await r.fetch({ url: BASE + '/api/guides' }) }))
  await ctx.route(/\/api\/admin\/destinations\/[^/]+$/, async (r) => {
    if (r.request().method() === 'PUT') { backend.contentPuts.push({ url: r.request().url(), body: r.request().postDataJSON() }); return r.fulfill({ json: r.request().postDataJSON() }) }
    const id = r.request().url().split('/').pop()
    const list = await (await r.fetch({ url: BASE + '/api/guides' })).json()
    const slug = list.find((d) => d.id === id)?.slug || id.replace(/^dest-/, '')
    return r.fulfill({ response: await r.fetch({ url: BASE + '/api/guides/' + slug }) })
  })
  await ctx.route(/\/api\/admin\/places\/[^/]+$/, (r) => { backend.contentPuts.push({ url: r.request().url(), body: r.request().postDataJSON() }); r.fulfill({ json: r.request().postDataJSON() }) })
  await ctx.route(/\/api\/admin\/providers\/[^/]+$/, (r) => { backend.contentPuts.push({ url: r.request().url(), body: r.request().postDataJSON() }); r.fulfill({ json: r.request().method() === 'DELETE' ? { ok: true } : { ...r.request().postDataJSON(), uploadedAt: new Date().toISOString() } }) })
  await ctx.route('**/api/admin/clicks', (r) => r.fulfill({ json: { available: true, days: 30, counts: { 'r-powerbank': 12 } } }))
  await ctx.route('**/api/content', async (r) => {
    if (r.request().method() === 'PUT') { backend.contentPuts.push({ url: '/api/content', body: r.request().postDataJSON() }); return r.fulfill({ json: r.request().postDataJSON() }) }
    return r.continue()
  })
  // buy links: record, never hit the real click counter
  const goClicks = []
  await ctx.route(/\/go\/[^/?]+/, (r) => { goClicks.push(r.request().url()); r.fulfill({ status: 200, contentType: 'text/html', body: '<h1>Redirect ke toko (dicegat oleh tes)</h1>' }) })

  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  const checks = []
  let n = 0
  const t = {
    page, ctx, backend, goClicks,
    async shot(label) {
      n++
      const file = `${String(n).padStart(2, '0')}-${label.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.png`
      await page.screenshot({ path: path.join(dir, file) })
      return file
    },
    check(ok, what) { checks.push({ ok: !!ok, what }); if (!ok) console.log(`   ✗ ${what}`) },
    // a fresh service worker downloads its precache in the background, so the
    // network may not go quiet for a while: wait for load, then idle if it comes
    async go(url) { await page.goto(BASE + url, { waitUntil: 'load' }); await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {}); await page.waitForTimeout(500) },
    pause: (ms = 600) => page.waitForTimeout(ms),
  }
  let crash = null
  try { await fn(t) } catch (e) { crash = e.message.split('\n')[0]; console.log('   CRASH', crash); await t.shot('failure').catch(() => {}) }
  const video = await page.video()?.path()
  await ctx.close()
  let videoFile = null
  if (video && fs.existsSync(video)) { videoFile = `${meta.id}.webm`; fs.renameSync(video, path.join(dir, videoFile)) }
  const shots = fs.readdirSync(dir).filter((f) => f.endsWith('.png')).sort()
  const pass = !crash && checks.length > 0 && checks.every((c) => c.ok)
  results.push({ ...meta, pass, crash, checks, shots, video: videoFile, errors: errors.filter((e) => !/Hydration/.test(e)).slice(0, 5) })
  console.log(`${pass ? 'PASS' : 'FAIL'} ${meta.id} ${meta.title}`)
}

/* ---- fixtures ---- */
export const ME = { email: 'ahmad@test.id', name: 'Ahmad' }
export const members3 = () => [
  { id: 'u1', name: 'Ahmad', email: ME.email, role: 'Pemilik', status: 'aktif' },
  { id: 'u2', name: 'Ridha Putra', email: 'ridha@test.id', role: 'Bisa ubah', status: 'aktif' },
  { id: 'u3', name: 'Aldo', email: 'aldo@test.id', role: 'Bisa ubah', status: 'aktif' },
]
export function trip(extra = {}) {
  return {
    id: 't1', name: 'Sumba bareng', place: 'Sumba', mat: 'pantai', cover: '', dates: '', status: 'draft', people: 3, plan: 6000000,
    startIso: undefined,
    budgets: [{ id: 'b1', name: 'Rencana awal', note: '', alloc: { 'Makan & minum': 1500000, 'Transport': 1500000, 'Penginapan': 2000000, 'Tiket & atraksi': 1000000 } }],
    activeBudget: 'b1',
    days: [
      { date: 'Hari 1', long: 'Hari 1', title: 'Pantai Walakiri', outfit: '', acts: [
        { id: 'a1', time: '09:00', title: 'Sewa motor', cat: 'Transport', place: '', cost: 300000, note: '', paid: true, payers: [{ id: 'u1', amount: 300000 }] },
        { id: 'a2', time: '16:00', title: 'Sunset Walakiri', cat: 'Tiket & atraksi', place: '', cost: 60000, note: '', paid: false },
      ] },
      { date: 'Hari 2', long: 'Hari 2', title: 'Air terjun', outfit: '', acts: [] },
    ],
    manual: [],
    packing: [{ name: 'Umum', items: [{ id: 'p1', label: 'Powerbank', req: true, done: false }] }],
    members: members3(),
    outfitSets: [], settlements: [],
    ...extra,
  }
}
