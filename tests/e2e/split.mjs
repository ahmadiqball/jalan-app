import { runCase, Backend, ME, trip, members3 } from './harness.mjs'

const dlg = (t) => t.page.getByRole('dialog')
async function openLog(t) {
  await t.page.getByRole('button', { name: 'Catat', exact: true }).first().click()
  await t.pause(400)
}
async function typeAmount(t, value) {
  const input = dlg(t).locator('label:has-text("Jumlah") input').first()
  await input.fill(String(value))
  await t.pause(200)
}

export async function splitCases() {
  await runCase({ id: 'S1', area: 'Bagi tagihan', title: 'Catat pengeluaran, dibayar satu orang, dibagi rata', story: 'Ahmad membayar makan malam Rp 300.000 untuk bertiga. Ia mencatatnya, lalu tab Orang menunjukkan Ridha dan Aldo masing-masing perlu bayar Rp 100.000 ke Ahmad.' },
    { user: ME, backend: new Backend([trip()]) }, async (t) => {
      await t.go('/trip/t1/expenses')
      await t.shot('tab pengeluaran')
      await openLog(t)
      await typeAmount(t, 300000)
      await dlg(t).locator('label:has-text("Catatan") input').fill('Makan malam ikan bakar')
      await t.shot('form catat, dibayar kamu, dibagi rata')
      await dlg(t).getByRole('button', { name: 'Simpan' }).or(dlg(t).getByRole('button', { name: 'Catat' })).last().click()
      await t.pause(900)
      const saved = t.backend.get('t1').manual?.[0]
      t.check(saved?.amount === 300000, 'pengeluaran Rp 300.000 tersimpan')
      t.check(saved?.payers?.[0]?.id === 'u1', 'yang bayar: Ahmad (kamu)')
      t.check(!saved?.participants && !saved?.shares, 'dibagi rata ke semua')
      await t.page.getByRole('button', { name: /^Orang/ }).click()
      await t.pause(500)
      await t.shot('saldo per orang')
      const body = await t.page.locator('body').innerText()
      // sewa motor 300rb (Ahmad) + makan 300rb (Ahmad) = 600rb / 3 = 200rb each
      t.check(/Ridha → Kamu[\s\S]*Rp 200\.000/.test(body), 'Ridha perlu bayar Rp 200.000 ke Ahmad (termasuk sewa motor)')
      t.check(/Aldo → Kamu[\s\S]*Rp 200\.000/.test(body), 'Aldo perlu bayar Rp 200.000 ke Ahmad')
    })

  await runCase({ id: 'S2', area: 'Bagi tagihan', title: 'Bagi beda-beda: yang dikosongkan ikut membagi sisa', story: 'Belanja Rp 250.000 dibayar Ridha. Ahmad ambil Rp 150.000, sisanya dibagi rata Ridha dan Aldo tanpa diketik.' },
    { user: ME, backend: new Backend([trip()]) }, async (t) => {
      await t.go('/trip/t1/expenses')
      await openLog(t)
      await typeAmount(t, 250000)
      // payer: Ridha instead of me
      await dlg(t).getByRole('button', { name: /Kamu|Ahmad/ }).first().click()
      await t.pause(300)
      await dlg(t).locator('li:has-text("Ridha Putra") [role=checkbox], li:has-text("Ridha Putra") button[role=checkbox]').first().click()
      await dlg(t).locator('li:has-text("Ahmad") [role=checkbox]').first().click()
      await t.pause(300)
      await t.shot('yang bayar diganti ke Ridha')
      // split: Beda-beda
      await dlg(t).getByRole('button', { name: /Dibagi rata|rata/ }).first().click()
      await t.pause(300)
      await dlg(t).getByRole('radio', { name: 'Beda-beda' }).click()
      await dlg(t).getByLabel('Bagian Ahmad').fill('150000')
      await t.pause(400)
      await t.shot('beda-beda, Ahmad 150rb, sisanya otomatis')
      const ph = await dlg(t).getByLabel('Bagian Aldo').getAttribute('placeholder')
      t.check(ph === '50.000', `bagian Aldo otomatis 50.000 (placeholder: ${ph})`)
      await dlg(t).getByRole('button', { name: 'Simpan' }).or(dlg(t).getByRole('button', { name: 'Catat' })).last().click()
      await t.pause(900)
      const m = t.backend.get('t1').manual?.[0]
      t.check(m?.payers?.[0]?.id === 'u2', 'dibayar Ridha')
      const sh = Object.fromEntries((m?.shares || []).map((s) => [s.id, s.amount]))
      t.check(sh.u1 === 150000 && sh.u2 === 50000 && sh.u3 === 50000, `bagian tersimpan ${JSON.stringify(sh)}`)
      await t.page.getByRole('button', { name: /^Orang/ }).click()
      await t.pause(500)
      await t.shot('saldo setelah beda-beda')
    })

  await runCase({ id: 'S3', area: 'Bagi tagihan', title: 'Pajak & servis: bagi selisih sesuai pesanan', story: 'Struk Rp 230.000 tapi pesanan Ahmad 100rb + Ridha 80rb + Aldo 20rb = 200rb. Tombol "Bagi selisih sesuai pesanan" membagi Rp 30.000 pajak/servis proporsional.' },
    { user: ME, backend: new Backend([trip()]) }, async (t) => {
      await t.go('/trip/t1/expenses')
      await openLog(t)
      await typeAmount(t, 230000)
      await dlg(t).getByRole('button', { name: /Dibagi rata|rata/ }).first().click()
      await dlg(t).getByRole('radio', { name: 'Beda-beda' }).click()
      await dlg(t).getByLabel('Bagian Ahmad').fill('100000')
      await dlg(t).getByLabel('Bagian Ridha Putra').fill('80000')
      await dlg(t).getByLabel('Bagian Aldo').fill('20000')
      await t.pause(400)
      await t.shot('struk lebih besar dari pesanan')
      const fit = dlg(t).getByRole('button', { name: 'Bagi selisih sesuai pesanan' })
      t.check(await fit.isVisible(), 'tombol "Bagi selisih sesuai pesanan" muncul')
      await fit.click()
      await t.pause(400)
      await t.shot('selisih dibagi proporsional')
      const vals = await Promise.all(['Ahmad', 'Ridha Putra', 'Aldo'].map((n) => dlg(t).getByLabel('Bagian ' + n).inputValue()))
      t.check(vals.join('|') === '115.000|92.000|23.000', `bagian jadi ${vals.join(' / ')} (115rb / 92rb / 23rb)`)
    })

  await runCase({ id: 'S4', area: 'Bagi tagihan', title: '"Bagi nanti": pengingat sampai dibagi', story: 'Ahmad mencatat bensin Rp 120.000 tapi belum tahu dibagi siapa. Muncul titik di tab, kartu pengingat, dan di Ringkasan. Dari tab Orang ia menekan "Bagi" dan menyelesaikannya.' },
    { user: ME, backend: new Backend([trip()]) }, async (t) => {
      await t.go('/trip/t1/expenses')
      await openLog(t)
      await typeAmount(t, 120000)
      await dlg(t).locator('label:has-text("Catatan") input').fill('Bensin')
      await dlg(t).getByRole('button', { name: /Dibagi rata|rata/ }).first().click()
      await dlg(t).getByRole('radio', { name: 'Bagi nanti' }).click()
      await t.pause(300)
      await t.shot('pilih bagi nanti')
      await dlg(t).getByRole('button', { name: 'Simpan' }).or(dlg(t).getByRole('button', { name: 'Catat' })).last().click()
      await t.pause(900)
      t.check(t.backend.get('t1').manual?.[0]?.splitLater === true, 'tersimpan sebagai belum dibagi')
      const body = await t.page.locator('body').innerText()
      t.check(body.includes('1 pengeluaran belum dibagi'), 'kartu pengingat "1 pengeluaran belum dibagi"')
      await t.shot('kartu pengingat dan badge di Orang')
      await t.go('/trip/t1/overview')
      await t.page.mouse.wheel(0, 500)
      await t.pause(400)
      const ov = await t.page.locator('body').innerText()
      t.check(/belum dibagi/i.test(ov), 'Ringkasan > Perlu diperhatikan menyebut yang belum dibagi')
      await t.shot('ringkasan perlu diperhatikan')
      await t.go('/trip/t1/expenses')
      await t.page.getByRole('button', { name: /^Orang/ }).click()
      await t.pause(400)
      await t.shot('daftar belum dibagi di tab Orang')
      await t.page.getByRole('button', { name: 'Bagi Bensin' }).click()
      await t.pause(500)
      await dlg(t).getByRole('radio', { name: 'Rata' }).click()
      await t.shot('editor terbuka di "Untuk siapa"')
      await dlg(t).getByRole('button', { name: 'Simpan' }).click()
      await t.pause(900)
      t.check(!t.backend.get('t1').manual?.[0]?.splitLater, 'setelah dibagi, tidak lagi "bagi nanti"')
      await t.shot('pengingat hilang')
    })

  await runCase({ id: 'S5', area: 'Bagi tagihan', title: 'Lunas, riwayat, batalkan, dan rincian per orang', story: 'Aldo transfer ke Ahmad. Ahmad menekan "Lunas", saldo Aldo jadi beres. Ia membuka rincian Ridha untuk melihat kenapa angkanya segini, lalu menyalin ringkasan untuk grup WA.' },
    { user: ME, backend: new Backend([trip({ manual: [{ id: 'm1', title: 'Makan malam', cat: 'Makan & minum', dayIdx: 0, amount: 90000, note: '', payers: [{ id: 'u2', amount: 90000 }] }] })]) }, async (t) => {
      await t.go('/trip/t1/expenses')
      await t.page.getByRole('button', { name: /^Orang/ }).click()
      await t.pause(500)
      await t.shot('saldo dan siapa bayar ke siapa')
      await t.page.getByRole('button', { name: /Tandai Aldo sudah bayar/ }).click()
      await t.pause(800)
      const s = t.backend.get('t1').settlements || []
      t.check(s.length === 1 && s[0].from === 'u3' && s[0].to === 'u1' && s[0].amount === 130000, `pembayaran Aldo → Ahmad Rp 130.000 tersimpan`)
      await t.shot('aldo lunas, masuk riwayat')
      t.check((await t.page.locator('body').innerText()).includes('Sudah dibayar'), 'riwayat "Sudah dibayar" tampil')
      await t.page.getByRole('button', { name: 'Lihat rincian Ridha Putra' }).first().click()
      await t.pause(600)
      await t.shot('rincian ridha')
      const sheet = await t.page.getByRole('dialog').innerText()
      t.check(/Perlu bayar[\s\S]*40\.000/.test(sheet), 'rincian Ridha: perlu bayar Rp 40.000')
      await t.page.keyboard.press('Escape')
      await t.pause(300)
      await t.page.getByRole('button', { name: /Salin ringkasan/ }).click()
      await t.pause(300)
      const clip = await t.page.evaluate(() => navigator.clipboard.readText())
      t.check(clip.includes('Ridha Putra → Ahmad: Rp 40.000'), 'ringkasan WA berisi "Ridha Putra → Ahmad: Rp 40.000"')
      await t.page.getByRole('button', { name: /Batalkan pembayaran Aldo/ }).click()
      await t.pause(800)
      t.check((t.backend.get('t1').settlements || []).length === 0, 'batalkan menghapus pembayaran')
      await t.shot('setelah dibatalkan')
    })

  // a member who joined after expenses were recorded
  const joined = trip({
    members: [...members3(), { id: 'u4', name: 'Budi', email: 'budi@test.id', role: 'Bisa ubah', status: 'aktif' }],
    manual: [
      { id: 'm1', title: 'Penginapan malam 1', cat: 'Penginapan', dayIdx: 0, amount: 600000, note: '', payers: [{ id: 'u1', amount: 600000 }], participants: ['u1', 'u2', 'u3'] },
      { id: 'm2', title: 'Bensin', cat: 'Transport', dayIdx: 0, amount: 90000, note: '', payers: [{ id: 'u1', amount: 90000 }], participants: ['u1', 'u2', 'u3'] },
    ],
    joinReview: { members: ['u4'], expenses: ['a1', 'm1', 'm2'], at: '2026-11-29T00:00:00Z' },
  })
  joined.days[0].acts[0].participants = ['u1', 'u2', 'u3']
  await runCase({ id: 'S6', area: 'Bagi tagihan', title: 'Anggota baru bergabung: pengeluaran lama ditanya dulu', story: 'Budi bergabung di hari ke-2. Pengeluaran sebelumnya tidak otomatis dibebankan ke Budi. Ahmad (pemilik) memilih: penginapan ikut dibagi, bensin dan sewa motor tidak.' },
    { user: ME, backend: new Backend([joined]) }, async (t) => {
      await t.go('/trip/t1/expenses')
      await t.shot('banner budi baru bergabung')
      const body = await t.page.locator('body').innerText()
      t.check(body.includes('Budi baru bergabung'), 'banner "Budi baru bergabung" tampil')
      await t.page.getByRole('button', { name: 'Pilih', exact: true }).click()
      await t.pause(500)
      await t.shot('pilih yang ikut dibagi')
      await dlg(t).locator('li:has-text("Bensin") [role=checkbox]').click()
      await dlg(t).locator('li:has-text("Sewa motor") [role=checkbox]').click()
      await t.pause(300)
      await t.shot('hanya penginapan dicentang')
      await dlg(t).getByRole('button', { name: /Simpan \(1\)/ }).click()
      await t.pause(900)
      const tr = t.backend.get('t1')
      t.check(!tr.joinReview, 'pertanyaan ditutup')
      t.check(!tr.manual.find((m) => m.id === 'm1').participants, 'penginapan kini dibagi ke semua termasuk Budi')
      t.check(tr.manual.find((m) => m.id === 'm2').participants?.length === 3, 'bensin tetap untuk 3 orang awal')
      await t.page.getByRole('button', { name: /^Orang/ }).click()
      await t.pause(500)
      await t.shot('saldo budi hanya penginapan')
      t.check(/Budi[\s\S]*Tanggungan 150rb/.test(await t.page.locator('body').innerText()), 'tanggungan Budi 150rb (600rb / 4)')
    })

  await runCase({ id: 'S7', area: 'Bagi tagihan', title: 'Trip sendiri: fitur bagi tagihan disembunyikan', story: 'Trip yang hanya berisi Ahmad tidak menampilkan tab Orang maupun kolom siapa yang bayar.' },
    { user: ME, backend: new Backend([trip({ members: [members3()[0]], people: 1 })]) }, async (t) => {
      await t.go('/trip/t1/expenses')
      await t.shot('pengeluaran trip sendiri')
      t.check(await t.page.getByRole('button', { name: /^Orang/ }).count() === 0, 'tidak ada tampilan Orang')
      await openLog(t)
      await t.shot('form catat tanpa siapa bayar')
      t.check(await dlg(t).getByText('Untuk siapa').count() === 0 && await dlg(t).getByRole('radio', { name: 'Beda-beda' }).count() === 0, 'form tanpa kolom pembagian')
    })
}
