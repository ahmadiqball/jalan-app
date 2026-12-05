// Shared bits for the UI capture tools in scripts/ui (see .claude/skills/ui-pass).
import { chromium } from 'playwright-core'
import fs from 'node:fs'
import path from 'node:path'
import { findChromium, GL_ARGS } from '../../tests/e2e/harness.mjs'

export const BASE = process.env.BASE_URL || 'http://localhost:3000'
/** captures go under scratch/ui (gitignored) */
export const outDir = (tag) => { const d = path.join('scratch/ui', tag); fs.mkdirSync(d, { recursive: true }); return d }

/** a signed-out browser page; WebGL on so MapLibre maps render */
export async function page({ w = 1280, h = 800 } = {}) {
  const browser = await chromium.launch({ executablePath: findChromium(), args: ['--no-sandbox', ...GL_ARGS] })
  const p = await browser.newPage({ viewport: { width: +w, height: +h }, isMobile: +w < 600, hasTouch: +w < 600 })
  p.on('pageerror', (e) => console.log('pageerror', e.message))
  return { browser, p }
}

/** what to flag on any screen: sideways overflow, text under 12px, page height */
export function auditInPage() {
  const W = innerWidth
  const clipped = (e) => { for (let p = e.parentElement; p; p = p.parentElement) { const o = getComputedStyle(p).overflowX; if (o !== 'visible') return true } return false }
  const over = [...document.querySelectorAll('body *')]
    .filter((e) => { const r = e.getBoundingClientRect(); return r.width && r.right > W + 2 && getComputedStyle(e).position !== 'fixed' && !(e instanceof SVGElement) && !clipped(e) })
    .slice(0, 6).map((e) => `${e.tagName.toLowerCase()}.${String(e.className).split(' ')[0]} r=${Math.round(e.getBoundingClientRect().right)}`)
  const tiny = new Set()
  for (const e of document.querySelectorAll('body *')) {
    if (![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue
    const fs = parseFloat(getComputedStyle(e).fontSize)
    if (fs < 12 && e.getBoundingClientRect().width && !e.closest('.maplibregl-ctrl')) tiny.add(`${fs}px:${e.textContent.trim().slice(0, 24)}`)
  }
  return { height: document.documentElement.scrollHeight, overflow: over, tinyText: [...tiny].slice(0, 8) }
}

/** every screen worth checking, signed in with the fake backend's trip t1 */
export const PAGES = [
  ['beranda', '/beranda'], ['overview', '/trip/t1/overview'], ['days', '/trip/t1/days'], ['budget', '/trip/t1/budget'],
  ['expenses', '/trip/t1/expenses'], ['packing', '/trip/t1/packing'], ['outfit', '/trip/t1/outfit'], ['members', '/trip/t1/members'],
  ['rute', '/rute'], ['book', '/rute/lombok-5-hari'], ['kurasi', '/kurasi'], ['kdest', '/kurasi/bali'], ['ktips', '/kurasi/bali?tab=ringkasan'],
  ['place', '/kurasi/bali/pl-dapur-kecil'], ['tersimpan', '/tersimpan'], ['akun', '/akun'], ['langganan', '/langganan'],
  ['saya', '/langganan/saya'], ['arsip', '/arsip'], ['demo', '/demo'], ['share', '/share/t1'],
]

