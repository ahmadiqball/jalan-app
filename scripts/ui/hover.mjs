// Hovers every button and link and flags hover states that change the text hue
// (e.g. white -> teal on a terracotta button) or drop contrast below 3:1.
// node --env-file=.env scripts/ui/hover.mjs [/only,/these]
import { start, stop, runCase, Backend, trip, ME } from '../../tests/e2e/harness.mjs'
import { outDir } from './lib.mjs'
process.env.E2E_OUT = outDir('hover')
let pages = ['/beranda', '/trip/t1/overview', '/trip/t1/days', '/trip/t1/budget', '/trip/t1/expenses', '/trip/t1/packing', '/trip/t1/outfit', '/trip/t1/members', '/rute', '/kurasi', '/kurasi/bali', '/akun', '/langganan', '/tersimpan', '/demo', '/share/t1', '/kurasi/bali/pl-dapur-kecil', '/rute/lombok-5-hari', '/kurasi/bali?tab=ringkasan']
if (process.argv[2]) pages = process.argv[2].split(',')
const out = []
await start()
await runCase({ id: 'hover', title: 'hover audit' }, { user: ME, desktop: true, backend: new Backend([trip()]) }, async (t) => {
  const p = t.page
  for (const u of pages) {
    await t.go(u); await t.pause(800)
    const n = await p.evaluate(() => { const els = [...document.querySelectorAll('button, a, [role=button]')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 4 && r.height > 4 && getComputedStyle(e).visibility !== 'hidden' }); els.forEach((e, i) => e.setAttribute('data-ha', i)); return els.length })
    for (let i = 0; i < n; i++) {
      const loc = p.locator(`[data-ha="${i}"]`)
      const read = () => loc.evaluate((e) => {
        // the text colour of the element's first text-bearing node and the nearest opaque background
        let te = e; for (const c of e.querySelectorAll('*')) if ([...c.childNodes].some((x) => x.nodeType === 3 && x.textContent.trim())) { te = c; break }
        let b = e, bg = 'rgba(0, 0, 0, 0)'; while (b) { bg = getComputedStyle(b).backgroundColor; if (!/rgba\(.*, 0\)$/.test(bg) && bg !== 'transparent') break; b = b.parentElement }
        return { fg: getComputedStyle(te).color, bg, label: (e.innerText || e.getAttribute('aria-label') || '').trim().slice(0, 40) }
      }).catch(() => null)
      const a = await read(); if (!a) continue
      try { await loc.hover({ timeout: 800 }) } catch { continue }
      await p.waitForTimeout(260)
      const b = await read(); if (!b) continue
      out.push({ u, ...a, hfg: b.fg, hbg: b.bg })
    }
    await p.mouse.move(0, 0)
  }
  t.check(true, 'ok')
})
await stop()
const rgb = (s) => { const n = (s.match(/[\d.]+/g) || []).map(Number); return s.startsWith('color(srgb') ? n.map((v) => v * 255) : n }
const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b) }
const cr = (a, b) => { const x = lum(rgb(a)), y = lum(rgb(b)); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) }
const hue = (s) => { const [r, g, b] = rgb(s).map((v) => v / 255); const mx = Math.max(r, g, b), mn = Math.min(r, g, b); if (mx - mn < 0.12) return null; let h = mx === r ? (g - b) / (mx - mn) : mx === g ? 2 + (b - r) / (mx - mn) : 4 + (r - g) / (mx - mn); return (h * 60 + 360) % 360 }
const seen = new Set()
for (const r of out) {
  const h1 = hue(r.fg), h2 = hue(r.hfg)
  const hueJump = (h1 === null) !== (h2 === null) ? r.fg !== r.hfg && cr(r.fg, r.hfg) > 1.6 : h1 !== null && Math.min(Math.abs(h1 - h2), 360 - Math.abs(h1 - h2)) > 60
  const translucent = /rgba\(.*, 0?\.\d+\)$/.test(r.hbg) || /\/ 0?\.\d+\)$/.test(r.hbg)
  const low = !translucent && cr(r.hfg, r.hbg) < 3 && cr(r.fg, r.bg) >= 3
  if (!hueJump && !low) continue
  const k = r.u + r.label + r.hfg; if (seen.has(k)) continue; seen.add(k)
  console.log(`${hueJump ? 'HUE' : ''}${low ? ' LOW' : ''}\t${r.u}\t"${r.label}"\t${r.fg} -> ${r.hfg} on ${r.hbg} (cr ${cr(r.hfg, r.hbg).toFixed(1)})`)
}
console.log('checked', out.length)
