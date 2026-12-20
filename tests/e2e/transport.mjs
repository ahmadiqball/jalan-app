import { runCase, Backend, ME, trip } from './harness.mjs'

const dlg = (t) => t.page.getByRole('dialog')
// three days: Aldo only joins on day 2; two trips, one with Ahmad's car
export const road = (rsvp = { u1: 'y', u2: 'y', u3: 'y' }) => answered(trip({
  vehicles: [{ id: 'v1', kind: 'mobil', name: 'Mobil Ahmad', seats: 4 }],
  days: [
    { date: 'Kam, 24 Des', long: 'Kamis, 24 Desember', title: 'Berangkat', outfit: '', going: ['u1', 'u2'], acts: [
      { id: 'l1', time: '07.00', dur: 120, title: 'Berangkat', cat: 'Transport', from: 'Bandara', place: 'Hotel', cost: 0, note: '', rides: [{ id: 'r1', vehicleId: 'v1', people: ['u1'] }] },
    ] },
    { date: 'Jum, 25 Des', long: 'Jumat, 25 Desember', title: 'Pindah', outfit: '', going: ['u1', 'u2', 'u3'], acts: [
      { id: 'l2', time: '13.00', dur: 120, title: 'Ke pantai', cat: 'Transport', from: 'Hotel', place: 'Pantai', cost: 0, note: '' },
    ] },
  ],
}), rsvp)
// everyone answered "ikut" (Aldo for day 2 only) unless a case leaves someone out
function answered(t, rsvp) {
  t.members = t.members.map((m) => ({ ...m, rsvp: rsvp[m.id] }))
  for (const d of t.days) d.going = d.going.filter((id) => rsvp[id] === 'y')
  return t
}

export async function transportCases() {
  await runCase({ id: 'T1', area: 'Transport', title: 'Per orang: siapa naik apa di tiap perjalanan, dan yang belum dapat', story: 'Ridha belum dapat kendaraan di hari pertama; Aldo baru ikut hari kedua. Tabel per orang menunjukkannya, urut dari perjalanan paling awal.' },
    { user: ME, desktop: true, backend: new Backend([road()]) }, async (t) => {
      await t.go('/trip/t1/transport')
      await t.pause(800)
      const rows = await t.page.locator('table.mx tbody tr td.nm b').allTextContents()
      t.check(rows.join(',') === 'Ahmad,Ridha Putra,Aldo', `urutan orang: ${rows.join(', ')} (Aldo terakhir, ikut hari 2)`)
      t.check(await t.page.locator('table.mx').getByText('Mobil Ahmad').count() === 1, 'Ahmad naik Mobil Ahmad di perjalanan pertama')
      t.check(await t.page.locator('table.mx').getByRole('button', { name: 'belum ada' }).count() === 4, 'empat sel "belum ada" (Ridha hari 1, semua di hari 2)')
      await t.shot('per orang')
    })

  await runCase({ id: 'T2', area: 'Transport', title: 'Centang orang yang belum dapat, lalu tambah mobil baru', story: 'Di perjalanan pertama Ridha belum dapat kursi. Ahmad mencentangnya, memilih "+ Transport", lalu membuat "Mobil Ridha". Mobil itu masuk daftar kendaraan rombongan.' },
    { user: ME, desktop: true, backend: new Backend([road()]) }, async (t) => {
      await t.go('/trip/t1/transport?lihat=perjalanan')
      await t.pause(800)
      const card = t.page.locator('#leg-l1')
      await card.getByRole('button', { name: 'Ridha', exact: true }).click()
      await card.getByRole('button', { name: /Transport untuk 1 orang/ }).click()
      await dlg(t).getByRole('button', { name: /^Mobil$/ }).click()
      await dlg(t).getByPlaceholder('mis. Mobil sewa').fill('Mobil Ridha')
      await dlg(t).getByRole('button', { name: 'Tambah', exact: true }).click()
      await t.pause(900)
      const saved = t.backend.get('t1')
      t.check(saved.vehicles.some((v) => v.name === 'Mobil Ridha'), 'Mobil Ridha masuk kendaraan rombongan')
      const rides = saved.days[0].acts[0].rides
      t.check(rides.some((r) => r.people.includes('u2') && saved.vehicles.find((v) => v.id === r.vehicleId)?.name === 'Mobil Ridha'), 'Ridha duduk di Mobil Ridha')
      t.check(!(await card.getByText(/Belum dapat kendaraan/).count()), 'perjalanan pertama tidak lagi ada yang belum dapat')
      await t.shot('ridha dapat mobil')
    })

  await runCase({ id: 'T3', area: 'Transport', title: 'Siapa ikut: ubah hari seseorang, kegiatan ikut menyesuaikan, lalu batalkan', story: 'Di Hari 2 tertulis 3 orang ikut. Ahmad membuka daftar Siapa ikut, mengubah jawaban Ridha supaya tidak ikut hari 2. Jumlah turun, perjalanan hari itu tinggal 2 yang butuh kendaraan. "Batalkan" mengembalikannya.' },
    { user: ME, desktop: true, backend: new Backend([road()]) }, async (t) => {
      await t.go('/trip/t1/days')
      await t.page.getByRole('button', { name: /Jum, 25 Des/ }).first().click()
      t.check(await t.page.getByText('3 orang ikut hari ini').isVisible(), '3 orang ikut di hari 2')
      await t.page.getByRole('button', { name: 'Lihat', exact: true }).click()
      await dlg(t).getByRole('button', { name: 'Ubah jawaban Ridha Putra' }).click()
      const pop = t.page.getByRole('dialog', { name: 'Ridha ikut?' })
      await pop.getByRole('button', { name: /Jumat, 25 Desember/ }).click()
      t.check(await pop.getByText(/ikut \d+ kegiatan di 1 hari/).isVisible(), 'popup menunjukkan akibatnya sebelum disimpan')
      await pop.getByRole('button', { name: 'Simpan jawaban' }).click()
      await t.page.keyboard.press('Escape')
      await t.pause(900)
      t.check(await t.page.getByText('2 orang ikut hari ini').isVisible(), 'sekarang 2 orang')
      t.check(JSON.stringify(t.backend.get('t1').days[1].going) === '["u1","u3"]', 'Ridha tersimpan tidak ikut di hari 2')
      t.check(await t.page.getByText('2 belum dapat kendaraan').isVisible(), 'perjalanan hari 2: tinggal 2 yang butuh kendaraan')
      await t.shot('ridha tidak ikut hari 2')
      await t.page.getByRole('button', { name: 'Batalkan' }).click()
      await t.pause(900)
      t.check(await t.page.getByText('3 orang ikut hari ini').isVisible(), 'Batalkan mengembalikan 3 orang')
    })

  await runCase({ id: 'T4', area: 'Transport', title: '"Kamu ikut?" muncul untuk yang belum menjawab', story: 'Ahmad belum menjawab. Saat membuka trip, popup "Kamu ikut?" muncul. Ia memilih Ikut tapi melewatkan hari pertama, jadi kursinya di Mobil Ahmad hari itu dilepas, dengan pemberitahuan yang bisa dibatalkan.' },
    { user: ME, desktop: false, backend: new Backend([road({ u2: 'y', u3: 'y' })]) }, async (t) => {
      await t.go('/trip/t1/overview')
      const pop = t.page.getByRole('dialog', { name: 'Kamu ikut?' })
      await pop.waitFor({ timeout: 5000 })
      t.check(await pop.getByRole('button', { name: 'Nanti saja' }).isVisible(), 'bisa ditunda')
      await pop.getByRole('button', { name: /Kamis, 24 Desember/ }).click()
      await t.shot('kamu ikut')
      await pop.getByRole('button', { name: 'Simpan jawaban' }).click()
      await t.pause(900)
      const saved = t.backend.get('t1')
      t.check(saved.members.find((m) => m.id === 'u1').rsvp === 'y', 'Ahmad tersimpan Ikut')
      t.check(!saved.days[0].going.includes('u1') && saved.days[1].going.includes('u1'), 'hanya hari 2')
      t.check(saved.days[0].acts[0].rides[0].people.length === 0, 'kursinya di Mobil Ahmad hari 1 dilepas')
      t.check(await t.page.getByText(/Kamu keluar dari kursi kendaraan/).isVisible(), 'pemberitahuan menjelaskan apa yang berubah')
      t.check(await t.page.getByRole('heading', { name: 'Siapa ikut' }).isVisible(), 'kartu Siapa ikut di Ringkasan')
      await t.shot('ringkasan siapa ikut')
    })
}
