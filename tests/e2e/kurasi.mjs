import { runCase, ME } from './harness.mjs'

export async function kurasiCases() {
  await runCase({ id: 'K1', area: 'Rute & Kurasi', title: 'Landing: carousel memakai Rute Kelana yang tayang', story: 'Carousel di halaman depan tidak lagi berisi contoh buatan; isinya rute yang ditayangkan admin, dan tiap kartu membuka halaman rutenya.' },
    { user: null }, async (t) => {
      await t.go('/')
      const heading = t.page.locator('#carousel-heading')
      await heading.scrollIntoViewIfNeeded()
      await t.pause(600)
      await t.shot('carousel rute di landing')
      const cards = t.page.locator('a[href^="/rute/"]')
      const n = await cards.count()
      t.check(n >= 3, `${n} kartu rute di carousel`)
      const names = await t.page.locator('a[href^="/rute/"] h3').allInnerTexts()
      t.check(names.some((x) => /Lombok|Sumba|Bromo|Bali/.test(x)), `kartu memakai rute asli: ${names.slice(0, 4).join(', ')}`)
      t.check(/per orang|\/ orang/i.test(await t.page.locator('a[href^="/rute/"]').first().innerText()), 'kartu menampilkan perkiraan per orang')
      const href = await cards.first().getAttribute('href')
      await cards.first().click()
      await t.page.waitForURL(/\/rute\//)
      await t.page.getByText(/Perkiraan anggaran/i).waitFor().catch(() => {})
      await t.pause(600)
      t.check(new URL(t.page.url()).pathname === href, `kartu membuka ${href}`)
      await t.shot('halaman rute dari carousel')
    })

  await runCase({ id: 'K2', area: 'Bahasa Inggris', title: 'Kurasi versi English: harga dan jam buka otomatis', story: 'Pengunjung English membuka Kurasi Bali. Teks halaman sudah English; harga dan jam buka yang berpola ("Rp 25,000/orang") otomatis jadi English, yang lain tetap seperti ditulis tim.' },
    { user: null }, async (t) => {
      await t.go('/en/kurasi/bali')
      await t.pause(800)
      await t.shot('kurasi bali english')
      const body = await t.page.locator('body').innerText()
      t.check(/per person|\/person/i.test(body), 'harga tampil "per person", bukan "orang"')
      t.check(!/\/orang|per orang/i.test(body), 'tidak ada "orang" tersisa di harga')
      await t.page.locator('a[href*="/en/kurasi/bali/"]').first().click()
      await t.page.waitForURL(/\/en\/kurasi\/bali\/.+/)
      await t.pause(900)
      await t.shot('detail tempat english')
      const detail = await t.page.locator('body').innerText()
      t.check(!/\b(tabs|app|landing)\.[a-z]/.test(detail), 'detail tempat tanpa kunci terjemahan mentah')
    })

  await runCase({ id: 'K3', area: 'Bahasa Inggris', title: 'Admin Kurasi: tab English untuk destinasi dan tempat', story: 'Admin membuka Kurasi Bali, tab English: kolom Indonesia dan English berdampingan, harga/jam buka diisi otomatis, dan "Simpan English" hanya menyimpan yang berubah.' },
    { user: ME, admin: true, desktop: true }, async (t) => {
      await t.go('/admin/guide/dest-bali')
      await t.pause(800)
      await t.shot('editor kurasi bali')
      await t.page.getByRole('tab', { name: /English/ }).click()
      await t.page.getByText('Versi English').waitFor()
      await t.pause(500)
      await t.shot('tab english kurasi')
      const meter = async () => (await t.page.locator('body').innerText()).match(/(\d+) dari (\d+) teks siap/)
      const before = await meter()
      t.check(!!before, `meter kelengkapan: "${before?.[0]}"`)
      t.check(/Otomatis/.test(await t.page.locator('body').innerText()), 'bagian "Otomatis" menampilkan harga/jam yang diterjemahkan aturan')
      await t.page.locator('input[lang=en], textarea[lang=en]').first().fill('Bali, the island of a thousand temples')
      await t.pause(400)
      const after = await meter()
      t.check(before && after && Number(after[1]) === Number(before[1]) + 1, `meter naik "${before?.[0]}" → "${after?.[0]}"`)
      await t.page.getByRole('button', { name: 'Simpan English' }).click()
      await t.pause(1200)
      const puts = t.backend.contentPuts.filter((x) => /\/api\/admin\/(destinations|places)\//.test(x.url))
      t.check(puts.length === 1, `satu simpanan terkirim (${puts.map((x) => new URL(x.url).pathname).join(', ')})`)
      const en = puts[0]?.body?.en
      const field = en && Object.entries(en).find(([, v]) => v?.text === 'Bali, the island of a thousand temples')
      t.check(!!field && field[1].src, `English tersimpan bersama teks Indonesia sumbernya (kolom "${field?.[0]}")`)
      await t.shot('setelah simpan english')
    })
}
