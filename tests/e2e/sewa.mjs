import { BASE, runCase, ME } from './harness.mjs'

// Example providers, never real ones. They are added to the guide the browser
// receives, so the real database needs none (and isn't touched).
const pic = (c, label) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1000"><rect width="800" height="1000" fill="${c}"/><text x="60" y="140" font-size="64" fill="#fff" font-family="sans-serif">CONTOH ${label}</text></svg>`)}`
const provider = (id, kind, name, n, items) => ({ id, destinationId: 'dest-bali', kind, name, whatsapp: '628120000000' + n, published: true, uploadedAt: '2026-12-20T03:00:00Z', items: items.map(([label, c], i) => ({ id: id + i, name: label, image: pic(c, label) })) })
const PROVIDERS = [
  provider('pv-1', 'rental', 'Contoh Rental Satu', 1, [['', '#10262B']]),
  provider('pv-2', 'open_trip', 'Contoh OT Satu', 2, [['Paket A', '#0E6E76'], ['Paket B', '#8F3F17'], ['Paket C', '#2F6B54']]),
]
async function withProviders(ctx, url, providers) {
  await ctx.route(url, async (r) => {
    const guide = await (await r.fetch({ url: BASE + '/api/guides/bali' })).json()
    await r.fulfill({ json: { ...guide, providers } })
  })
}

export async function sewaCases() {
  await runCase({ id: 'S1', area: 'Rute & Kurasi', title: 'Rental & open trip: dari daftar tempat sampai chat', story: 'Di Kurasi Bali, strip di daftar tempat membuka tab "Rental & open trip". Di HP daftar rental dan open trip bergantian. Satu OT dengan tiga paket: tombol nama paket mengganti poster, dan WhatsApp menyebut paket yang sedang dilihat.' },
    { user: ME }, async (t) => {
      const p = t.page
      await withProviders(t.ctx, '**/api/member/guides/bali', PROVIDERS)
      await t.go('/kurasi/bali')
      await p.locator('.kstrip').click()
      await t.pause()
      t.check(new URL(p.url()).searchParams.get('tab') === 'rental', 'strip membuka tab Rental & open trip')
      t.check(await p.locator('.pcard:visible').count() === 1, 'di HP satu daftar dulu: rental')
      await t.shot('rental')
      await p.getByRole('button', { name: 'Open trip (1)' }).click()
      const card = p.locator('.pcard:visible')
      const chat = async () => decodeURIComponent(await card.locator('.pcard-wa').getAttribute('href'))
      t.check(/^https:\/\/wa\.me\/6281200000002\?text=.*Paket A/.test(await chat()), 'WhatsApp menyebut Paket A')
      await card.getByRole('button', { name: 'Pilih paket Paket C' }).click()
      await t.pause(900)
      t.check(await card.getByText('Paket 3 dari 3').count() === 1 && /Paket C/.test(await chat()), 'pilih Paket C: poster dan pesan WhatsApp ikut')
      await t.shot('open trip paket ketiga')
      await card.getByRole('button', { name: /^Perbesar/ }).click()
      await p.getByRole('dialog').waitFor()
      await t.shot('poster diperbesar')
      await p.getByRole('button', { name: 'Tutup' }).click()
      t.check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'tidak bergeser ke samping')
    })

  await runCase({ id: 'S2', area: 'Rute & Kurasi', title: 'Admin: tambah open trip', story: 'Admin membuka tab "Rental & open trip", menambah OT dengan poster. Isian kosong dijelaskan di tempatnya; nomor boleh diawali 0 dan tersimpan untuk wa.me.' },
    { user: ME, admin: true, desktop: true }, async (t) => {
      const p = t.page
      await withProviders(t.ctx, '**/api/admin/destinations/dest-bali', PROVIDERS)
      await t.ctx.route('**/api/admin/upload', (r) => r.fulfill({ json: { url: '/img/photo-ubud.jpg' } }))
      await t.go('/admin/kurasi/dest-bali?tab=rental')
      t.check(await p.locator('.pv-open').count() === 2, 'dua penyedia di tabel')
      await t.shot('daftar')
      await p.getByRole('button', { name: 'Tambah', exact: true }).click()
      const d = p.getByRole('dialog')
      await d.getByRole('button', { name: 'Open trip', exact: true }).click()
      await d.getByRole('button', { name: 'Simpan', exact: true }).click()
      t.check(await d.getByText('Unggah minimal satu poster').count() === 1 && t.backend.contentPuts.length === 0, 'form kosong tidak terkirim, dan dijelaskan kenapa')
      await d.getByLabel('Nama OT').fill('Contoh OT Baru')
      await d.getByLabel('Nomor WhatsApp').fill('0812-0000-0009')
      await d.locator('input[type=file][multiple]').setInputFiles({ name: 'poster.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>') })
      await d.getByLabel('Nama paket').fill('Paket Baru')
      await t.shot('form terisi')
      await d.getByRole('button', { name: 'Simpan', exact: true }).click()
      await d.waitFor({ state: 'detached' })
      const put = t.backend.contentPuts[0]?.body
      t.check(put?.whatsapp === '6281200000009' && put.kind === 'open_trip' && put.items[0].name === 'Paket Baru', 'tersimpan dengan nomor siap wa.me')
      t.check(await p.locator('.pv-open').count() === 3, 'OT baru ada di tabel')
    })
}
