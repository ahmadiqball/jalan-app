import { runCase, Backend, ME, trip, BASE, OUT } from './harness.mjs'

const contrast = (a, b) => {
  const lum = (hex) => { const c = hex.match(/\d+/g).slice(0, 3).map(Number).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2] }
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m)
  return (x + 0.05) / (y + 0.05)
}

export async function appCases() {
  await runCase({ id: 'P1', area: 'PWA', title: 'Bisa di-install: manifest, ikon, service worker', story: 'Browser mengenali Kelana sebagai aplikasi: manifest dengan nama, ikon biasa dan maskable, mulai di /beranda, mode standalone; service worker aktif.' },
    { user: ME, backend: new Backend([trip()]), sw: true }, async (t) => {
      await t.go('/beranda')
      const m = await (await t.page.request.get(BASE + '/manifest.webmanifest')).json()
      t.check(m.name === 'Kelana' && m.display === 'standalone' && m.start_url === '/beranda', `manifest: ${m.name}, ${m.display}, start ${m.start_url}`)
      t.check(m.icons.some((i) => i.purpose === 'maskable') && m.icons.some((i) => i.sizes === '512x512'), `${m.icons.length} ikon termasuk maskable 512px`)
      const sw = await t.page.evaluate(async () => { const r = await navigator.serviceWorker.ready; return r.active?.scriptURL })
      t.check(/\/sw\.js$/.test(sw || ''), `service worker aktif: ${sw}`)
      await t.page.goto(BASE + '/pwa/maskable-512.png')
      await t.shot('ikon maskable')
    })

  await runCase({ id: 'P2', area: 'PWA', title: 'Offline: halaman yang pernah dibuka tetap terbuka dengan data terakhir', story: 'Ahmad pernah membuka tripnya. Di pesawat (offline) ia membuka lagi: halaman dan data trip tetap tampil dengan penanda offline. Halaman yang belum pernah dibuka menampilkan "Kamu sedang offline".' },
    { user: ME, backend: new Backend([trip()]), sw: true }, async (t) => {
      await t.go('/beranda')
      await t.page.evaluate(() => navigator.serviceWorker.ready)
      await t.go('/beranda')
      await t.go('/trip/t1/days')
      await t.pause(1000)
      await t.shot('online, trip terbuka')
      await t.ctx.setOffline(true)
      // the fake backend must go down too, or the app never notices it's offline
      await t.ctx.route('**/api/**', (r) => r.abort('internetdisconnected'))
      await t.page.reload({ waitUntil: 'load' }).catch(() => {})
      await t.pause(3000)
      await t.shot('offline, trip dibuka ulang')
      const body = await t.page.locator('body').innerText()
      t.check(body.includes('Sumba bareng') && body.includes('Air terjun'), 'trip dan isinya tampil saat offline')
      const raw = body.match(/\b(?:tabs|status|cat|pwa|app)\.[a-zA-Z.]+/g)
      t.check(!raw, raw ? `teks antarmuka tampil sebagai kunci mentah: ${[...new Set(raw)].join(', ')}` : 'teks antarmuka tetap terbaca saat offline (bukan kunci terjemahan)')
      t.check(/offline/i.test(body) && !/Akun gagal dimuat/.test(body), 'penanda offline tampil, bukan halaman error')
      await t.pause(9000) // past the 10 s account-load limit
      const later = await t.page.locator('body').innerText()
      t.check(!/Akun gagal dimuat/.test(later), 'setelah 12 detik offline tetap tidak ke halaman error')
      await t.shot('offline setelah 12 detik')
      await t.page.goto(BASE + '/arsip').catch(() => {})
      await t.pause(1500)
      await t.shot('halaman belum pernah dibuka saat offline')
      t.check(/offline/i.test(await t.page.locator('body').innerText()), 'halaman baru menampilkan "Kamu sedang offline"')
      await t.ctx.setOffline(false)
    })

  await runCase({ id: 'P3', area: 'PWA', title: 'Catat saat offline, tersimpan otomatis saat online lagi', story: 'Di pesawat, Ahmad mencatat kelapa muda Rp 45.000. Ia menutup dan membuka lagi aplikasinya, masih offline: catatannya tetap ada. Sementara itu Ridha menambah pengeluaran dari HP-nya. Begitu online, catatan Ahmad tersimpan dan pengeluaran Ridha ikut muncul; tidak ada yang hilang.' },
    { user: ME, backend: new Backend([trip()]), sw: true }, async (t) => {
      await t.go('/beranda')
      await t.page.evaluate(() => navigator.serviceWorker.ready)
      await t.go('/beranda')
      await t.go('/trip/t1/expenses')
      await t.pause(1000)
      await t.ctx.setOffline(true)
      const down = (r) => r.abort('internetdisconnected')
      await t.ctx.route('**/api/**', down)
      await t.page.getByRole('button', { name: 'Catat', exact: true }).first().click()
      await t.pause(400)
      const dlg = t.page.getByRole('dialog')
      await dlg.locator('label:has-text("Jumlah") input').first().fill('45000')
      await dlg.locator('label:has-text("Catatan") input').fill('Kelapa muda')
      await dlg.getByRole('button', { name: 'Catat' }).last().click()
      await t.pause(1500)
      await t.shot('dicatat saat offline')
      await t.page.reload({ waitUntil: 'load' }).catch(() => {})
      await t.pause(3000)
      const body = await t.page.locator('body').innerText()
      // Hari 1 = sewa motor 300rb + kelapa muda 45rb (the group is collapsed, so check its total)
      t.check(/Rp 345\.000/.test(body) && !/Ada yang salah/.test(body), 'setelah dibuka ulang offline, catatan masih ada: Hari 1 Rp 345.000 (bukan halaman error)')
      await t.shot('dibuka ulang masih offline')
      t.check(!t.backend.get('t1').manual?.length, 'selama offline belum ada yang terkirim ke server')
      // meanwhile Ridha adds an expense from his phone
      t.backend.remoteEdit('t1', (d) => { d.manual.push({ id: 'mRidha', title: 'Bensin dari Ridha', cat: 'Transport', dayIdx: 0, amount: 80000, note: '', payers: [{ id: 'u2', amount: 80000 }] }) })
      await t.ctx.unroute('**/api/**', down)
      await t.ctx.setOffline(false)
      await t.page.evaluate(() => window.dispatchEvent(new Event('online')))
      for (let i = 0; i < 20 && !(t.backend.get('t1').manual || []).some((m) => m.title === 'Kelapa muda'); i++) await t.pause(500)
      const saved = t.backend.get('t1').manual || []
      t.check(saved.some((m) => m.title === 'Kelapa muda'), 'online lagi: catatan offline tersimpan ke server')
      t.check(saved.some((m) => m.title === 'Bensin dari Ridha'), 'pengeluaran Ridha selama itu tidak tertimpa')
      await t.pause(1000)
      t.check(/Rp 425\.000/.test(await t.page.locator('body').innerText()), 'layar Ahmad ikut menghitung pengeluaran Ridha: Hari 1 Rp 425.000')
      await t.shot('online lagi, keduanya ada')
    })

  await runCase({ id: 'M1', area: 'Tampilan', title: 'HP kecil (320px): judul trip di barisnya sendiri', story: 'Di HP 320px, judul trip yang panjang tidak terjepit di samping tombol; tombol ada di baris sendiri.' },
    { user: ME, width: 320, backend: new Backend([trip({ name: 'Liburan keluarga besar ke Sumba Barat Daya' })]) }, async (t) => {
      await t.go('/trip/t1/overview')
      await t.shot('header trip 320px')
      const title = await t.page.getByText('Liburan keluarga besar ke Sumba Barat Daya', { exact: true }).first().boundingBox()
      const back = await t.page.getByRole('link', { name: /Kembali/ }).or(t.page.getByRole('button', { name: /Kembali/ })).first().boundingBox()
      t.check(title && title.width > 240, `judul memakai hampir seluruh lebar (${Math.round(title?.width)}px dari 320)`)
      t.check(back && title.y >= back.y + back.height - 1, 'judul di bawah baris tombol, tidak terjepit di sampingnya')
      const overflow = await t.page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
      t.check(overflow <= 0, `tidak ada scroll samping (lebih ${overflow}px)`)
    })

  await runCase({ id: 'M2', area: 'Tampilan', title: 'Kontras tombol utama memenuhi AA', story: 'Warna terracotta tombol utama digelapkan supaya teks putih terbaca (rasio minimal 4,5:1).' },
    { user: ME, backend: new Backend([trip()]) }, async (t) => {
      await t.go('/trip/t1/expenses')
      const btn = t.page.getByRole('button', { name: 'Catat', exact: true }).first()
      const [bg, fg] = await btn.evaluate((el) => { const s = getComputedStyle(el); return [s.backgroundColor, s.color] })
      const r = contrast(bg, fg)
      t.check(r >= 4.5, `kontras ${r.toFixed(2)}:1 (${bg} dengan ${fg})`)
      await btn.screenshot({ path: `${OUT}/M2/02-tombol.png` })
      await t.shot('tombol utama')
    })

  await runCase({ id: 'C1', area: 'Sinkronisasi', title: 'Dua HP mengubah trip yang sama: tidak ada perubahan yang hilang', story: 'Aldo mencentang P3K di HP-nya. Tanpa tahu itu, Ahmad menandai pembayaran Ridha lunas di HP-nya. Server menolak simpanan Ahmad yang basi (409), HP Ahmad menggabungkan keduanya, dan saat kembali ke tab ia melihat centang Aldo.' },
    { user: ME, backend: new Backend([trip({ manual: [{ id: 'm1', title: 'Makan malam', cat: 'Makan & minum', dayIdx: 0, amount: 90000, note: '', payers: [{ id: 'u2', amount: 90000 }] }], packing: [{ name: 'Bersama', items: [{ id: 'p2', label: 'P3K', req: true, done: false, shared: true }] }] })]) }, async (t) => {
      await t.go('/trip/t1/expenses')
      await t.page.getByRole('button', { name: /^Orang/ }).click()
      await t.pause(400)
      await t.shot('hp ahmad sebelum')
      // Aldo's phone saves first
      t.backend.remoteEdit('t1', (d) => { d.packing[0].items[0].done = true; d.packing[0].items[0].bringer = 'u3' })
      await t.page.getByRole('button', { name: /Tandai Ridha Putra sudah bayar/ }).click()
      await t.pause(2500)
      const statuses = t.backend.puts.map((p) => p._v)
      const final = t.backend.get('t1')
      t.check(t.backend.puts.length >= 2, `simpanan pertama ditolak (versi ${statuses[0]}), dicoba lagi dengan versi ${statuses.at(-1)}`)
      t.check((final.settlements || []).length === 1, 'pembayaran Ridha dari HP Ahmad tersimpan')
      t.check(final.packing[0].items[0].done === true && final.packing[0].items[0].bringer === 'u3', 'centang P3K dari HP Aldo tetap ada')
      await t.shot('ahmad lunas tersimpan')
      // Aldo edits again; Ahmad comes back to the tab
      t.backend.remoteEdit('t1', (d) => { d.manual.push({ id: 'm2', title: 'Kelapa muda', cat: 'Makan & minum', dayIdx: 0, amount: 45000, note: '', payers: [{ id: 'u3', amount: 45000 }] }) })
      await t.page.evaluate(() => window.dispatchEvent(new Event('focus')))
      await t.pause(1500)
      await t.page.getByRole('button', { name: 'Hari', exact: true }).click()
      await t.pause(400)
      await t.page.getByRole('button', { name: /Hari 1/ }).first().click().catch(() => {})
      await t.pause(400)
      t.check((await t.page.locator('body').innerText()).includes('Kelapa muda'), 'kembali ke tab: pengeluaran baru dari Aldo muncul tanpa reload')
      await t.shot('perubahan aldo muncul')
    })

  await runCase({ id: 'A4', area: 'Akun', title: 'Sesi kedaluwarsa: keluar dengan rapi dan diminta masuk lagi', story: 'Login di perangkat ini sudah tidak berlaku (server menjawab 401). Bukan halaman "Ada yang salah": Kelana keluar, memberi tahu, dan membuka halaman masuk yang kembali ke Beranda setelahnya.' },
    { user: ME, backend: new Backend([trip()]) }, async (t) => {
      const no = (r) => r.fulfill({ status: 401, json: { statusCode: 401, statusMessage: 'Harus masuk dulu' } })
      await t.page.context().route('**/api/trips', no)
      await t.page.context().route('**/api/me', no)
      await t.go('/beranda')
      await t.page.waitForURL(/\/masuk/, { timeout: 25000 }).catch(() => {})
      const url = new URL(t.page.url())
      t.check(url.pathname === '/masuk', `dibawa ke halaman masuk (${url.pathname})`)
      t.check(url.searchParams.get('next') === '/beranda', `kembali ke ${url.searchParams.get('next')} setelah masuk`)
      t.check(!(await t.page.getByText('Ada yang salah').count()), 'tidak ada halaman "Ada yang salah"')
      t.check(await t.page.getByText('Sesi kamu sudah berakhir').isVisible().catch(() => false), 'pesan sesi berakhir tampil')
      await t.shot('diminta masuk lagi')
    })
}
