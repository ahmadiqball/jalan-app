import { runCase, Backend, ME, trip } from './harness.mjs'

export async function guideCases() {
  await runCase({ id: 'G1', area: 'Panduan', title: 'Panduan di laptop: menu samping mengikuti bagian yang dibaca', story: 'Orang yang belum masuk membuka Panduan dari footer landing. Menu samping berisi semua bagian; mengklik "Patungan" membawa ke bagiannya dan menu menandai Bareng teman › Patungan.' },
    { user: null, desktop: true }, async (t) => {
      await t.go('/')
      await t.page.locator('footer').getByRole('link', { name: 'Panduan' }).click()
      await t.page.getByRole('heading', { name: 'Panduan Kelana', level: 1 }).waitFor()
      t.check(t.page.url().endsWith('/panduan'), 'terbuka tanpa masuk')
      await t.pause(900)
      await t.shot('panduan laptop')
      const nav = t.page.getByRole('navigation', { name: 'Daftar isi' })
      await nav.getByRole('link', { name: 'Bareng teman' }).click()
      await t.pause(500)
      await nav.getByRole('link', { name: 'Patungan' }).click()
      await t.pause(700)
      t.check(await nav.locator('a[aria-current="location"]').innerText() === 'Patungan', 'menu menandai Patungan')
      t.check(await t.page.locator('#together-split').evaluate((el) => { const r = el.getBoundingClientRect(); return r.top >= 0 && r.top < 200 }), 'Patungan di atas layar')
      await t.shot('patungan')
      await nav.getByRole('link', { name: 'Paket' }).click()
      await t.pause(700)
      await t.shot('paket')
    })

  await runCase({ id: 'G2', area: 'Panduan', title: 'Panduan di HP: daftar isi terlipat di atas', story: 'Dari menu akun, Ahmad membuka Panduan di HP. Daftar isi terlipat; dibuka, lalu memilih "Mengundang teman" membawa ke bagiannya dan menutup daftar.' },
    { user: ME, backend: new Backend([trip()]) }, async (t) => {
      await t.go('/beranda')
      await t.page.getByRole('button', { name: /^A/ }).first().click()
      await t.page.getByRole('dialog').last().getByRole('button', { name: 'Panduan' }).click()
      await t.page.getByRole('heading', { name: 'Panduan Kelana', level: 1 }).waitFor()
      await t.pause(700)
      await t.shot('panduan hp')
      await t.page.locator('.doc-toc-phone summary').click()
      await t.shot('daftar isi terbuka')
      await t.page.locator('.doc-toc-phone').getByRole('link', { name: 'Mengundang teman' }).click()
      await t.pause(700)
      t.check(!(await t.page.locator('.doc-toc-phone').evaluate((d) => d.open)), 'daftar isi tertutup lagi')
      t.check(await t.page.locator('#together-invite').evaluate((el) => { const r = el.getBoundingClientRect(); return r.top >= 0 && r.top < 220 }), 'Mengundang teman di atas layar')
      await t.shot('mengundang teman hp')
      await t.page.locator('#plans-compare').scrollIntoViewIfNeeded()
      t.check(await t.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'tidak ada geser ke samping')
      await t.shot('paket hp')
    })

  await runCase({ id: 'G3', area: 'Panduan', title: 'Akun baru: sambutan di Panduan', story: 'Setelah masuk pertama kali, akun baru dibawa ke Panduan dengan catatan sambutan dan tombol ke Beranda. Ikon Panduan di menu akun berupa papan petunjuk jalan.' },
    { user: ME, backend: new Backend([]) }, async (t) => {
      await t.go('/panduan?welcome=1')
      await t.page.getByText('Selamat datang di Kelana, Ahmad!').waitFor()
      await t.shot('sambutan akun baru')
      await t.page.getByRole('link', { name: 'Mulai ke Beranda' }).click()
      await t.page.waitForURL(/\/beranda$/)
      await t.page.getByRole('button', { name: /^A/ }).first().click()
      t.check(await t.page.getByRole('dialog').last().getByRole('button', { name: 'Panduan' }).locator('.i-lucide-signpost').count() === 1, 'ikon papan petunjuk di lembar profil')
      await t.shot('menu akun')
      await t.go('/panduan')
      await t.pause(500)
      t.check(!(await t.page.getByText('Selamat datang di Kelana').isVisible()), 'tanpa ?welcome tidak ada sambutan')
    })
}
