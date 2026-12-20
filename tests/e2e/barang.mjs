import { runCase, Backend, ME, trip } from './harness.mjs'

const dlg = (t) => t.page.getByRole('dialog')

export async function barangCases() {
  await runCase({ id: 'B1', area: 'Barang', title: 'Mulai dari daftar Kelana saat daftar kosong', story: 'Trip pantai baru, daftar barang masih kosong. Ahmad memakai daftar awal Kelana untuk trip pantai dalam satu ketukan.' },
    { user: ME, backend: new Backend([trip({ packing: [] })]) }, async (t) => {
      await t.go('/trip/t1/packing')
      await t.shot('daftar kosong, tawaran daftar kelana')
      t.check(await t.page.getByText('Mulai dari daftar Kelana').isVisible(), 'kartu "Mulai dari daftar Kelana" tampil')
      await t.page.getByRole('button', { name: 'Pakai daftar ini' }).click()
      await t.pause(900)
      const items = t.backend.get('t1').packing.flatMap((g) => g.items)
      t.check(items.length >= 8, `${items.length} barang ditambahkan dari katalog`)
      t.check(items.some((i) => i.recId), 'barang terhubung ke katalog (recId)')
      t.check(items.some((i) => i.shared), 'barang bersama ikut ditandai')
      await t.shot('daftar terisi')
      await t.page.mouse.wheel(0, 900)
      await t.pause(400)
      await t.shot('barang bersama dan pribadi')
    })

  const packed = trip({ packing: [
    { name: 'Elektronik', items: [{ id: 'p1', label: 'Powerbank 10.000 mAh', req: true, done: false, doneBy: ['u3'], recId: 'r-powerbank-10-000-mah' }] },
    { name: 'Bersama', items: [{ id: 'p2', label: 'P3K', req: true, done: false, shared: true }] },
  ] })
  await runCase({ id: 'B2', area: 'Barang', title: 'Centang per orang: centang Aldo tidak ikut tercentang di HP Ahmad', story: 'Aldo sudah mengemas powerbank-nya. Di HP Ahmad powerbank tetap belum tercentang. Ahmad mencentang miliknya sendiri; centang Aldo tetap ada.' },
    { user: ME, backend: new Backend([packed]) }, async (t) => {
      await t.go('/trip/t1/packing')
      const box = t.page.getByRole('checkbox', { name: 'Powerbank 10.000 mAh: sudah dikemas' })
      t.check(await box.getAttribute('aria-checked') !== 'true' && await box.getAttribute('data-state') !== 'checked', 'powerbank belum tercentang untuk Ahmad (meski Aldo sudah)')
      await t.shot('belum tercentang untuk ahmad')
      await box.click()
      await t.pause(900)
      const it = t.backend.get('t1').packing[0].items[0]
      t.check(JSON.stringify([...it.doneBy].sort()) === '["u1","u3"]', `doneBy = ${JSON.stringify(it.doneBy)} (Aldo dan Ahmad)`)
      await t.shot('ahmad mencentang miliknya')
    })

  await runCase({ id: 'B3', area: 'Barang', title: 'Barang bersama: cukup satu orang yang bawa', story: 'P3K cukup dibawa satu orang. Ahmad membuka menu ⋯ dan memilih "Aku yang bawa"; label "Dibawa ..." muncul.' },
    { user: ME, backend: new Backend([packed]) }, async (t) => {
      await t.go('/trip/t1/packing')
      await t.shot('p3k belum ada yang bawa')
      await t.page.getByRole('button', { name: 'Pilihan untuk P3K' }).click()
      await t.pause(400)
      await t.shot('lembar siapa yang bawa')
      await t.page.getByRole('dialog', { name: 'P3K' }).getByRole('button', { name: 'Aku yang bawa' }).click()
      await t.pause(900)
      t.check(t.backend.get('t1').packing[1].items[0].bringer === 'u1', 'P3K dibawa Ahmad (bringer = u1)')
      const txt = await t.page.locator('body').innerText()
      t.check(/Barang bersama: 1 dari 1 sudah ada yang bawa/.test(txt), 'ringkasan: 1 dari 1 barang bersama sudah ada yang bawa')
      await t.shot('dibawa ahmad')
    })

  await runCase({ id: 'B4', area: 'Barang', title: 'Perlu beli: rekomendasi Kelana dengan link afiliasi yang jujur', story: 'Ahmad belum punya powerbank. Ia menandai "perlu beli"; kartu "Perlu dibeli" menampilkan pilihan Kelana, link lewat /go/<id>, dan keterangan komisi.' },
    { user: ME, backend: new Backend([packed]) }, async (t) => {
      await t.go('/trip/t1/packing')
      await t.page.getByRole('button', { name: 'Pilihan untuk Powerbank 10.000 mAh' }).click()
      await t.pause(300)
      await t.page.getByRole('dialog').last().getByRole('button', { name: 'Tandai perlu beli' }).click()
      await t.pause(900)
      t.check(JSON.stringify(t.backend.get('t1').packing[0].items[0].buyBy) === '["u1"]', 'ditandai perlu beli untuk Ahmad saja')
      await t.page.evaluate(() => window.scrollTo(0, 0))
      await t.shot('kartu perlu dibeli')
      const link = t.page.getByRole('link', { name: /Lihat rekomendasi untuk Powerbank/ })
      const href = await link.getAttribute('href').catch(() => null)
      const rel = await link.getAttribute('rel').catch(() => null)
      t.check(href && /^\/go\//.test(href), `link lewat ${href}`)
      t.check(rel?.includes('sponsored'), `rel="${rel}" (ditandai sponsored)`)
      t.check(/Kelana dapat komisi kecil/.test(await t.page.locator('body').innerText()), 'keterangan komisi tampil')
      const [popup] = await Promise.all([t.page.waitForEvent('popup').catch(() => null), link.click()])
      await t.pause(600)
      t.check(t.goClicks.length === 1, 'klik "Lihat" membuka /go/<id> di tab baru (dicegat tes, tidak menghitung klik asli)')
      await popup?.close()
      await t.page.getByRole('button', { name: 'Powerbank 10.000 mAh sudah dibeli' }).click()
      await t.pause(800)
      t.check(!t.backend.get('t1').packing[0].items[0].buyBy, '"Sudah" menghapus tanda perlu beli')
      await t.shot('sudah dibeli')
    })

  await runCase({ id: 'B5', area: 'Barang', title: 'Admin: impor katalog dari spreadsheet dengan pratinjau', story: 'Admin menempel baris dari Google Sheets. Pratinjau menunjukkan baris baru, diperbarui, dan yang dilewati beserta alasannya sebelum disimpan.' },
    { user: ME, admin: true, desktop: true }, async (t) => {
      await t.go('/admin')
      await t.page.getByRole('link', { name: 'Rekomendasi barang' }).click()
      await t.pause(600)
      await t.shot('admin rekomendasi barang')
      await t.page.getByRole('button', { name: /Impor dari spreadsheet/ }).click()
      await t.pause(400)
      const tsv = ['barang\tgrup\twajib\tbersama\tdaftar_awal\tjenis_trip\taktivitas\tlink\tproduk',
        'Powerbank 10.000 mAh\tElektronik\tya\t\tya\t\t\thttps://s.shopee.co.id/AbC123\tAnker PowerCore 10K',
        'Hammock\tPerlengkapan\t\tya\t\tpantai\t\thttps://s.shopee.co.id/XyZ789\tHammock parasut',
        '\tElektronik\t\t\t\t\t\t\t',
        'Senter\tPerlengkapan\t\t\t\tgunung\t\thttp://contoh.com/senter\t'].join('\n')
      await dlg(t).locator('textarea').fill(tsv)
      await t.pause(600)
      await t.shot('pratinjau impor')
      const txt = await dlg(t).innerText()
      t.check(/1 baru/.test(txt) || /2 baru/.test(txt), 'pratinjau menghitung baris baru')
      t.check(/1 diperbarui/.test(txt), 'powerbank yang sudah ada terdeteksi "diperbarui"')
      t.check(/dilewati/i.test(txt), 'baris tanpa nama ditandai dilewati')
      await t.page.mouse.wheel(0, 400)
      await t.shot('detail baris')
    })
}
