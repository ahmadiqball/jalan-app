import { runCase, Backend, ME, trip } from './harness.mjs'

/** three dated days, each with its own activity, and Ridha only coming on day 2 */
const threeDays = () => {
  const t = trip({ startIso: '2026-12-24' })
  t.days = [
    { date: 'Kam, 24 Des', long: 'Kamis, 24 Desember', title: 'Pantai', outfit: '', acts: [{ id: 'a1', time: '09:00', title: 'Sewa motor', cat: 'Transport', place: '', cost: 300000, note: '' }] },
    { date: 'Jum, 25 Des', long: 'Jumat, 25 Desember', title: 'Air terjun', outfit: '', acts: [{ id: 'a2', time: '08:00', title: 'Air terjun Tanggedu', cat: 'Tiket & atraksi', place: '', cost: 50000, note: '' }], going: ['u2'] },
    { date: 'Sab, 26 Des', long: 'Sabtu, 26 Desember', title: 'Bukit', outfit: '', acts: [{ id: 'a3', time: '16:00', title: 'Bukit Wairinding', cat: 'Tiket & atraksi', place: '', cost: 20000, note: '' }] },
  ]
  t.outfitSets = [{ id: 'o1', scope: 'day:1', top: 'Kaos renang', bottom: '', shoes: '', other: '' }]
  return t
}

const order = (t) => t.backend.get('t1').days.map((d) => d.title).join(',')

export async function hariCases() {
  await runCase({ id: 'H1', area: 'Hari', title: 'Laptop: seret atau panah di daftar hari; hari yang dibuka langsung, yang lain saat disorot', story: 'Rencana air terjun lebih cocok di hari terakhir. Di daftar hari, Hari 2 yang sedang dibuka sudah menampilkan panah; Ahmad menekan turun. Air terjun pindah ke Sabtu, bukit naik ke Jumat, tanggal dan yang ikut tetap. Lalu ia menyorot Kamis dan menurunkan pantai sekali; air terjun tetap yang terbuka.' },
    { user: ME, desktop: true, backend: new Backend([threeDays()]) }, async (t) => {
      await t.go('/trip/t1/days')
      await t.page.getByRole('button', { name: /Jum, 25 Des/ }).first().click()
      const down = (name) => t.page.getByRole('button', { name: `Geser ${name} ke hari berikutnya` })
      await t.pause(400)
      const opacity = (name) => down(name).evaluate((b) => getComputedStyle(b.parentElement).opacity)
      t.check(await opacity('Air terjun') === '1', 'panah tampil di hari yang dibuka')
      t.check(await opacity('Pantai') === '0', 'panah hari lain tersembunyi sampai disorot')
      await down('Air terjun').click()
      await t.pause(900)
      const saved = t.backend.get('t1')
      t.check(order(t) === 'Pantai,Bukit,Air terjun', 'urutan: ' + order(t))
      t.check(saved.days.map((d) => d.date).join(',') === 'Kam, 24 Des,Jum, 25 Des,Sab, 26 Des', 'tanggal tetap di tempatnya')
      t.check(JSON.stringify(saved.days[1].going) === '["u2"]', 'yang ikut tetap pada tanggal Jumat')
      t.check(saved.outfitSets[0].scope === 'day:2', 'outfit ikut air terjun ke hari 3')
      t.check(await t.page.getByText('Air terjun Tanggedu').isVisible(), 'hari yang terbuka ikut ke air terjun')
      t.check(await down('Air terjun').isDisabled(), 'di hari terakhir panah turun mati')
      await t.shot('air terjun di sabtu')
      await t.page.getByRole('button', { name: /Kam, 24 Des/ }).first().hover()
      await t.pause(400)
      t.check(await opacity('Pantai') === '1', 'panah muncul saat hari lain disorot')
      await t.shot('sorot kamis')
      await down('Pantai').click()
      await t.pause(900)
      t.check(order(t) === 'Bukit,Pantai,Air terjun', 'pantai turun sekali: ' + order(t))
      t.check(await t.page.getByText('Air terjun Tanggedu').isVisible(), 'air terjun tetap yang terbuka')
      // drag: air terjun (last) onto the top half of the first row
      const row = (i) => t.page.locator(`[data-day-row="${i}"]`)
      await row(2).dragTo(row(0), { targetPosition: { x: 60, y: 6 } })
      await t.pause(900)
      t.check(order(t) === 'Air terjun,Bukit,Pantai', 'seret ke atas: ' + order(t))
      t.check(t.backend.get('t1').outfitSets[0].scope === 'day:0', 'outfit ikut saat diseret')
      await row(0).dragTo(row(1), { targetPosition: { x: 60, y: 50 } })
      await t.pause(900)
      t.check(order(t) === 'Bukit,Air terjun,Pantai', 'seret ke bawah satu: ' + order(t))
      await t.shot('setelah diseret')
    })

  await runCase({ id: 'H2', area: 'Hari', title: 'HP: pilih hari di lembar bawah; "Ubah urutan" di kepalanya, seret pegangan atau chevron', story: 'Di HP, Ahmad mengetuk tombol hari: lembar "Pilih hari" terbuka dengan "Ubah urutan" di atas dan "Tambah hari" di bawah. Ia masuk ke Ubah urutan, menaikkan bukit dua kali dengan chevron, lalu menyeret air terjun lewat pegangannya ke paling atas. Selesai membawanya kembali ke daftar hari; mengetuk satu hari menutup lembar.' },
    { user: ME, backend: new Backend([threeDays()]) }, async (t) => {
      await t.go('/trip/t1/days')
      await t.page.getByRole('button', { name: /^Pilih hari:/ }).click()
      const sheet = t.page.getByRole('dialog', { name: 'Pilih hari' })
      t.check(await sheet.getByRole('button', { name: 'Tambah hari' }).isVisible(), 'Tambah hari terlihat di kaki lembar')
      await t.shot('lembar pilih hari')
      await sheet.getByRole('button', { name: 'Ubah urutan' }).click()
      const sort = t.page.getByRole('dialog', { name: 'Ubah urutan hari' })
      const up = sort.getByRole('button', { name: 'Geser Bukit ke hari sebelumnya' })
      await up.click()
      await up.click()
      await t.pause(700)
      t.check(order(t) === 'Bukit,Pantai,Air terjun', 'chevron dua kali: ' + order(t))
      // drag "Air terjun" by its grip to above the first row
      const grip = await sort.getByLabel('Seret Air terjun').boundingBox()
      const first = await sort.locator('[data-sort-row="0"]').boundingBox()
      await t.page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2)
      await t.page.mouse.down()
      for (let k = 1; k <= 8; k++) await t.page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2 + ((first.y + 6) - (grip.y + grip.height / 2)) * k / 8)
      await t.shot('sedang diseret')
      await t.page.mouse.up()
      await t.pause(700)
      t.check(order(t) === 'Air terjun,Bukit,Pantai', 'seret pegangan ke atas: ' + order(t))
      await t.shot('setelah diseret')
      await sort.getByRole('button', { name: 'Selesai' }).click()
      await sheet.getByRole('button', { name: /Pantai/ }).click()
      await t.pause(600)
      t.check(!(await sheet.isVisible()), 'memilih hari menutup lembar')
      t.check(await t.page.getByText('Sewa motor').isVisible(), 'hari pantai terbuka')
    })

  await runCase({ id: 'H3', area: 'Hari', title: 'Hapus hari; hari sesudahnya naik bersama outfitnya', story: 'Ahmad menghapus Hari 1. Air terjun dan bukit naik satu tanggal, outfit air terjun tetap menempel padanya.' },
    { user: ME, desktop: true, backend: new Backend([threeDays()]) }, async (t) => {
      await t.go('/trip/t1/days')
      await t.page.getByRole('button', { name: /Kam, 24 Des/ }).first().click()
      await t.page.getByRole('button', { name: 'Hapus hari ini' }).click()
      await t.page.getByRole('button', { name: /Hapus hari/ }).last().click()
      await t.pause(900)
      t.check(order(t) === 'Air terjun,Bukit', 'sisa: ' + order(t))
      t.check(t.backend.get('t1').outfitSets[0].scope === 'day:0', 'outfit air terjun ikut naik ke hari 1')
    })

  await runCase({ id: 'H4', area: 'Hari', title: 'HP: "Tambah aktivitas" di ujung daftar; saat digulir hanya tombol hari yang menempel', story: 'Di HP, tombol tambah tidak lagi di kepala hari: di ujung daftar ada baris "Tambah aktivitas" dengan jam mulai berikutnya. Saat halaman digulir, yang tetap di atas hanya tombol hari yang ramping, bukan seluruh kepala hari.' },
    { user: ME, backend: new Backend([threeDays()]) }, async (t) => {
      await t.go('/trip/t1/days')
      const add = t.page.getByRole('button', { name: /Tambah aktivitas/ })
      t.check(await add.count() === 1, 'satu tombol tambah, di daftar')
      t.check(/mulai/.test(await add.innerText()), 'menyebut jam mulai berikutnya: ' + (await add.innerText()).replace(/\s+/g, ' '))
      await t.page.mouse.wheel(0, 600)
      await t.pause(600)
      const picker = await t.page.getByRole('button', { name: /^Pilih hari:/ }).boundingBox()
      const topbar = await t.page.locator('[data-topbar]').boundingBox()
      t.check(picker && picker.y >= topbar.y + topbar.height - 2 && picker.y < topbar.y + topbar.height + 20, `tombol hari menempel di bawah bar (y=${Math.round(picker?.y)})`)
      const title = await t.page.getByText('Sabtu, 26 Desember', { exact: true }).first().boundingBox()
      t.check(!title || title.y < topbar.y, 'kepala hari ikut tergulir')
      await t.shot('digulir')
      await add.click()
      t.check(await t.page.getByRole('dialog').isVisible(), 'membuka lembar aktivitas baru')
    })
}
