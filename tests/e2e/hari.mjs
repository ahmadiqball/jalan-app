import { runCase, Backend, ME, trip } from './harness.mjs'

/** three dated days, each with its own activity, and Ridha only coming on day 2 */
const threeDays = () => {
  const t = trip({ startIso: '2026-12-24' })
  t.days = [
    { date: 'Kam, 24 Des', long: 'Kamis, 24 Desember', title: 'Pantai', outfit: '', acts: [{ id: 'a1', time: '09:00', title: 'Sewa motor', cat: 'Transport', loc: '', cost: 300000, note: '' }] },
    { date: 'Jum, 25 Des', long: 'Jumat, 25 Desember', title: 'Air terjun', outfit: '', acts: [{ id: 'a2', time: '08:00', title: 'Air terjun Tanggedu', cat: 'Tiket & atraksi', loc: '', cost: 50000, note: '' }], going: ['u2'] },
    { date: 'Sab, 26 Des', long: 'Sabtu, 26 Desember', title: 'Bukit', outfit: '', acts: [{ id: 'a3', time: '16:00', title: 'Bukit Wairinding', cat: 'Tiket & atraksi', loc: '', cost: 20000, note: '' }] },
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

  await runCase({ id: 'H2', area: 'Hari', title: 'HP: "Ubah urutan hari" dari pilihan hari, panah besar di lembar bawah', story: 'Di HP, Ahmad membuka pilihan hari dan memilih "Ubah urutan hari". Di lembar bawah ia menaikkan bukit dua kali sampai jadi hari pertama, lalu Selesai.' },
    { user: ME, backend: new Backend([threeDays()]) }, async (t) => {
      await t.go('/trip/t1/days')
      await t.page.getByRole('button', { name: /Bukit|Sab, 26 Des/ }).first().click()
      await t.page.getByRole('menuitem', { name: 'Ubah urutan hari' }).click()
      const sheet = t.page.getByRole('dialog', { name: 'Ubah urutan hari' })
      await sheet.getByRole('button', { name: 'Geser Bukit ke hari sebelumnya' }).click()
      await sheet.getByRole('button', { name: 'Geser Bukit ke hari sebelumnya' }).click()
      await t.pause(900)
      t.check(order(t) === 'Bukit,Pantai,Air terjun', 'bukit jadi hari pertama: ' + order(t))
      t.check(await sheet.getByRole('button', { name: 'Geser Bukit ke hari sebelumnya' }).isDisabled(), 'di atas, panah naik mati')
      await t.shot('lembar ubah urutan')
      await sheet.getByRole('button', { name: 'Selesai' }).click()
      await t.pause(600)
      t.check(!(await sheet.isVisible()), 'lembar tertutup')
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
}
