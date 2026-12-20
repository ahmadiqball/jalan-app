import { runCase, Backend, ME, trip } from './harness.mjs'

/** Phones: every select and menu opens as a bottom sheet; laptops keep dropdowns. */
const top = (t) => t.page.getByRole('dialog').last()

export async function sheetsCases() {
  await runCase({ id: 'SH1', area: 'Lembar HP', title: 'HP: pilihan di editor aktivitas terbuka sebagai lembar di atas lembar; jam satu lembar dua kolom', story: 'Di HP, Ahmad membuka "Sewa motor". Kategori dibuka: lembar berjudul Kategori muncul di atas editor, ia memilih Makan & minum. Jam dibuka: satu lembar dengan kolom jam dan menit; ia memilih 10 dan 30 lalu Selesai.' },
    { user: ME, backend: new Backend([trip()]) }, async (t) => {
      await t.go('/trip/t1/days')
      await t.page.getByRole('button', { name: /^Pilih hari:/ }).click()
      await t.page.getByRole('dialog', { name: 'Pilih hari' }).getByRole('button', { name: /Pantai Walakiri/ }).click()
      await t.page.getByRole('button', { name: 'Buka Sewa motor' }).click()
      await t.pause(600)
      await t.page.locator('label:has-text("Kategori") button').first().click()
      const cat = t.page.getByRole('dialog', { name: 'Kategori' })
      t.check(await cat.isVisible(), 'lembar berjudul Kategori')
      t.check(await cat.getByRole('option', { name: 'Transport' }).getAttribute('aria-selected') === 'true', 'pilihan sekarang ditandai')
      await t.pause(500)
      await t.shot('lembar kategori')
      await cat.getByRole('option', { name: 'Makan & minum' }).click()
      await t.pause(1200)
      t.check(t.backend.get('t1').days[0].acts[0].cat === 'Makan & minum', 'kategori tersimpan')
      t.check(!(await cat.isVisible()), 'lembar pilihan tertutup, editor tetap')
      await t.page.getByRole('button', { name: /^09[.:]00/ }).click()
      const time = t.page.getByRole('dialog', { name: 'Jam' })
      await time.getByRole('listbox', { name: 'Jam' }).getByRole('option', { name: '10' }).click()
      await time.getByRole('listbox', { name: 'Menit' }).getByRole('option', { name: '30' }).click()
      await t.pause(500)
      await t.shot('lembar jam')
      await time.getByRole('button', { name: 'Selesai' }).click()
      await t.pause(1200)
      t.check(t.backend.get('t1').days[0].acts[0].time === '10.30', 'jam tersimpan: ' + t.backend.get('t1').days[0].acts[0].time)
    })

  await runCase({ id: 'SH2', area: 'Lembar HP', title: 'HP: menu profil, menu barang, ikon kategori, dan kalender sebagai lembar', story: 'Di HP: avatar membuka lembar profil dan "Akun" membawa ke halaman Akun. ⋯ di Powerbank membuka lembar dan "Tandai perlu beli" menandainya. Ikon kategori dan kalender tanggal mulai juga terbuka dari bawah.' },
    { user: ME, backend: new Backend([trip()]) }, async (t) => {
      await t.go('/trip/t1/packing')
      await t.page.getByRole('button', { name: 'Pilihan untuk Powerbank' }).click()
      const pack = t.page.getByRole('dialog', { name: 'Powerbank' })
      await t.pause(500)
      await t.shot('lembar barang')
      await pack.getByRole('button', { name: 'Tandai perlu beli' }).click()
      await t.pause(600)
      t.check(await t.page.getByText('Perlu beli').first().isVisible(), 'Powerbank ditandai perlu beli')

      await t.go('/trip/t1/budget')
      await t.page.getByRole('button', { name: /ikon/i }).first().click()
      t.check(await top(t).getByRole('option').count() > 8, 'lembar ikon berisi pilihan ikon')
      await t.pause(500)
      await t.shot('lembar ikon')
      await t.page.keyboard.press('Escape')

      await t.page.getByRole('button', { name: 'Ubah detail' }).click()
      await t.page.getByRole('button', { name: 'Buka kalender' }).click()
      t.check(await t.page.getByRole('dialog', { name: 'Pilih tanggal' }).isVisible(), 'kalender terbuka sebagai lembar')
      await t.pause(500)
      await t.shot('lembar kalender')
      await t.page.keyboard.press('Escape')
      await t.pause(400)
      await t.page.getByRole('button', { name: 'Batal' }).click()
      await t.pause(400)

      await t.page.getByRole('button', { name: /^Akun: / }).click()
      const me = t.page.getByRole('dialog').last()
      t.check(await me.getByRole('button', { name: 'Keluar' }).isVisible() || await me.getByText('Keluar').isVisible(), 'lembar profil berisi Keluar')
      await t.pause(500)
      await t.shot('lembar profil')
      await me.getByRole('button', { name: 'Akun', exact: true }).click()
      await t.page.waitForURL(/\/akun$/)
      t.check(true, 'Akun membuka halaman Akun')
    })

  await runCase({ id: 'SH3', area: 'Lembar HP', title: 'Laptop tetap memakai daftar tarik-turun', story: 'Di laptop, Kategori di editor aktivitas tetap daftar kecil di samping kolomnya, bukan lembar.' },
    { user: ME, desktop: true, backend: new Backend([trip()]) }, async (t) => {
      await t.go('/trip/t1/days')
      await t.page.getByRole('button', { name: /Pantai Walakiri/ }).first().click()
      await t.page.getByRole('button', { name: 'Buka Sewa motor' }).click()
      await t.pause(600)
      await t.page.locator('label:has-text("Kategori") [role=combobox]').first().click()
      t.check(await t.page.getByRole('listbox').first().isVisible(), 'daftar tarik-turun terbuka')
      t.check(!(await t.page.getByRole('dialog', { name: 'Kategori' }).count()), 'bukan lembar')
    })
}
