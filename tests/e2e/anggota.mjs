import { runCase, Backend, ME, trip } from './harness.mjs'

/** Anggota: add someone by name first, invite them by email later.
 *  The trip link only opens the trip for emails already on the list. */
const top = (t) => t.page.getByRole('dialog').last()

export async function anggotaCases() {
  await runCase({ id: 'AG1', area: 'Anggota', title: 'Tambah orang cukup nama, undang dengan email nanti', story: 'Ahmad menambahkan "Budi" tanpa email: Budi muncul dengan tanda Belum diundang dan sudah bisa dipakai di trip. Lalu Ahmad mengetuk Undang di baris Budi dan mengisi emailnya: Budi jadi Menunggu dan tombolnya berganti Kirim link. Email yang sudah dipakai anggota lain ditolak.' },
    { user: ME, backend: new Backend([trip()]), desktop: true }, async (t) => {
      await t.go('/trip/t1/members')
      await t.page.getByRole('button', { name: 'Tambah orang' }).click()
      await top(t).getByPlaceholder('mis. Budi').fill('Budi')
      await t.pause(400)
      await t.shot('form tambah orang')
      await top(t).getByRole('button', { name: 'Tambah', exact: true }).click()
      await t.pause(1200)
      const budi = t.backend.get('t1').members.find((m) => m.name === 'Budi')
      t.check(budi && budi.email === '' && budi.status === 'aktif', 'Budi tersimpan tanpa email')
      const row = t.page.locator('div.flex.items-center.gap-3', { hasText: 'Budi' }).last()
      t.check(await row.getByText('Belum diundang').isVisible(), 'baris Budi: Belum diundang')
      await t.shot('Budi belum diundang')

      await row.getByRole('button', { name: 'Undang' }).click()
      await top(t).getByPlaceholder('email@contoh.com').fill('ridha@test.id')
      await top(t).getByRole('button', { name: 'Undang' }).click()
      t.check(await top(t).getByText(/sudah dipakai Ridha/).isVisible(), 'email anggota lain ditolak')
      await top(t).getByPlaceholder('email@contoh.com').fill('Budi@Test.id')
      await top(t).getByRole('button', { name: 'Undang' }).click()
      await t.pause(1200)
      const after = t.backend.get('t1').members.find((m) => m.name === 'Budi')
      t.check(after.email === 'budi@test.id' && after.status === 'menunggu' && after.id === budi.id, 'email tersimpan di orang yang sama, status menunggu')
      t.check(await row.getByText('Menunggu').isVisible(), 'baris Budi: Menunggu')
      t.check(await row.getByRole('button', { name: 'Kirim link' }).isVisible(), 'tombol Kirim link')
      await t.shot('Budi diundang')
    })

  await runCase({ id: 'AG2', area: 'Anggota', title: 'HP: tambah orang dengan email langsung', story: 'Di HP, Ahmad menambahkan "Sari" sekaligus emailnya dan peran Hanya lihat. Sari langsung berstatus Menunggu dengan peran Hanya lihat.' },
    { user: ME, backend: new Backend([trip()]) }, async (t) => {
      await t.go('/trip/t1/members')
      await t.page.getByRole('button', { name: 'Tambah orang' }).click()
      await top(t).getByPlaceholder('mis. Budi').fill('Sari')
      await top(t).getByPlaceholder('email@contoh.com').fill('sari@test.id')
      await top(t).locator('label:has-text("Peran") button').first().click()
      await t.page.getByRole('dialog', { name: 'Peran' }).getByRole('option', { name: 'Hanya lihat' }).click()
      await t.pause(500)
      await t.shot('form di HP')
      await top(t).getByRole('button', { name: 'Tambah', exact: true }).click()
      await t.pause(1200)
      const sari = t.backend.get('t1').members.find((m) => m.name === 'Sari')
      t.check(sari && sari.email === 'sari@test.id' && sari.status === 'menunggu' && sari.role === 'Hanya lihat', 'Sari tersimpan: email, menunggu, Hanya lihat')
      await t.pause(500)
      await t.shot('daftar anggota di HP')
    })

  await runCase({ id: 'AG3', area: 'Anggota', title: 'Link "Buka trip" dari email undangan membuka tripnya, juga kalau sudah masuk', story: 'Ahmad sudah masuk lalu membuka link dari email undangan (/masuk?next=/trip/t1): ia langsung sampai di trip, bukan di Beranda. Link yang mengarah ke situs lain diabaikan.' },
    { user: ME, backend: new Backend([trip()]), desktop: true }, async (t) => {
      await t.go('/masuk?next=%2Ftrip%2Ft1')
      await t.page.waitForURL(/\/trip\/t1/, { timeout: 8000 }).catch(() => {})
      t.check(/\/trip\/t1/.test(t.page.url()), 'sampai di trip')
      await t.shot('langsung ke trip')
      await t.go('/masuk?next=%2F%2Fexample.com')
      await t.page.waitForURL(/\/beranda/, { timeout: 8000 }).catch(() => {})
      t.check(/localhost:3000\/beranda/.test(t.page.url()), 'link ke situs lain jatuh ke Beranda')
    })
}
