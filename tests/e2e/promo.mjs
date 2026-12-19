import { runCase, Backend, ME } from './harness.mjs'

const NONE = { status: 'none', plan: null, expiresAt: null, cancelledAt: null, maxTrips: 0, maxMembers: 0, maxBudgetVersions: 0, guides: false }
const LIST = { lite: { '1m': 20000, '3m': 54000, '12m': 149000 }, plus: { '1m': 34000, '3m': 89000, '12m': 249000 }, premium: { '1m': 59000, '3m': 149000, '12m': 449000 } }

/** A quote: `fn(plan, period, list)` gives each cell. */
const quote = (fn) => Object.fromEntries(Object.entries(LIST).map(([pl, ps]) => [pl, Object.fromEntries(Object.entries(ps).map(([pe, list]) => [pe, fn(pl, pe, list)]))]))
const tenPercent = quote((pl, pe, list) => ({ amount: list - Math.floor(list / 10), discount: Math.floor(list / 10) }))

/** Fake quote + checkout; returns what the app sent. */
async function fakeBilling(t, { prices, checkout }) {
  const sent = { quote: [], checkout: [], attach: [] }
  await t.ctx.route('**/api/billing/promo/quote', (r) => { const b = r.request().postDataJSON(); sent.quote.push(b); r.fulfill({ json: { code: String(b.code).toUpperCase(), prices } }) })
  await t.ctx.route('**/api/billing/promo/attach', (r) => { sent.attach.push(r.request().postDataJSON()); r.fulfill({ status: 204, body: '' }) })
  await t.ctx.route('**/api/billing/checkout', (r) => { const b = r.request().postDataJSON(); sent.checkout.push(b); return checkout ? checkout(r, b) : r.fulfill({ json: { redirectUrl: '/langganan/saya?order_id=KLNDTEST', orderId: 'KLNDTEST' } }) })
  await t.ctx.route('**/api/billing/orders/KLNDTEST', (r) => r.fulfill({ json: { status: 'pending' } }))
  return sent
}

export async function promoCases() {
  await runCase({ id: 'PR1', area: 'Promo', title: 'Link promo: harga dicoret dan kode ikut ke pembayaran', story: 'Ahmad membuka link ?kode=rina10 dari seorang kreator. Kode tersimpan, alamatnya dirapikan, dan di halaman Langganan setiap paket menampilkan harga lama dicoret, harga baru, dan "hemat". Memilih Plus mengirim kode itu ke pembayaran.' },
    { user: ME, backend: new Backend([]), plan: NONE }, async (t) => {
      const sent = await fakeBilling(t, { prices: tenPercent })
      await t.go('/beranda?kode=rina10')
      await t.pause(500)
      t.check(!t.page.url().includes('kode='), 'parameter kode dihapus dari alamat')
      t.check(await t.page.evaluate(() => JSON.parse(localStorage.getItem('kelana-promo') || '{}').code) === 'RINA10', 'kode tersimpan di perangkat')
      await t.go('/langganan')
      await t.page.getByText('RINA10').first().waitFor()
      t.check(sent.quote.length >= 1 && sent.quote[0].code === 'RINA10', 'harga diperiksa dengan kode')
      t.check(await t.page.locator('s', { hasText: 'Rp 34.000' }).isVisible(), 'harga lama Plus dicoret')
      t.check(await t.page.getByText('Rp 30.600').isVisible(), 'harga baru Plus Rp 30.600')
      t.check(await t.page.getByText('hemat Rp 3.400').isVisible(), 'chip hemat Rp 3.400')
      await t.shot('harga dengan kode')
      await t.page.locator('.plan', { hasText: 'Plus' }).getByRole('button').click()
      await t.pause(800)
      t.check(sent.checkout.length === 1 && sent.checkout[0].code === 'RINA10' && sent.checkout[0].plan === 'plus', 'pembayaran dibuka dengan kode RINA10')
    })

  await runCase({ id: 'PR2', area: 'Promo', title: 'Kode yang tidak berlaku: alasan jelas, tidak membuka harga penuh', story: 'Ahmad mengetik kode khusus Premium 1 bulan. Paket lain menulis "Kode tidak berlaku untuk paket ini", dan menekan Lite menjelaskan alasannya tanpa membuka pembayaran. Lalu ia mencoba kode yang sudah berakhir dan melihat "Kode ini sudah berakhir".' },
    { user: ME, backend: new Backend([]), plan: NONE }, async (t) => {
      let prices = quote((pl, pe, list) => (pl === 'premium' && pe === '1m' ? { amount: 49000, discount: 10000 } : { reason: 'not_eligible', plans: ['premium'], periods: ['1m'] }))
      const sent = { checkout: [] }
      await t.ctx.route('**/api/billing/promo/quote', (r) => r.fulfill({ json: { code: String(r.request().postDataJSON().code).toUpperCase(), prices } }))
      await t.ctx.route('**/api/billing/checkout', (r) => { sent.checkout.push(r.request().postDataJSON()); r.fulfill({ json: { redirectUrl: '/langganan/saya', orderId: 'x' } }) })
      await t.go('/langganan')
      await t.page.getByRole('button', { name: 'Punya kode promo?' }).click()
      await t.page.getByLabel('Kode promo').fill('prem-only')
      await t.page.getByRole('button', { name: 'Pakai' }).click()
      await t.page.getByText('PREMONLY').waitFor()
      t.check((await t.page.getByText('Kode tidak berlaku untuk paket ini').count()) === 2, 'Lite dan Plus: kode tidak berlaku')
      t.check(await t.page.getByText('Rp 49.000').isVisible(), 'Premium: harga dengan kode')
      await t.shot('kode khusus premium')
      await t.page.locator('.plan', { hasText: 'Lite' }).getByRole('button').click()
      await t.pause(400)
      t.check(await t.page.getByText(/Kode ini hanya untuk Premium/).first().isVisible(), 'alasan: hanya untuk Premium')
      t.check(sent.checkout.length === 0, 'tidak membuka pembayaran harga penuh')
      prices = quote(() => ({ reason: 'ended' }))
      await t.page.getByRole('button', { name: 'Hapus kode' }).click()
      await t.page.getByLabel('Kode promo').fill('LAMA2026')
      await t.page.getByRole('button', { name: 'Pakai' }).click()
      await t.page.getByText('Kode ini sudah berakhir').waitFor()
      t.check(await t.page.getByText('Kode ini sudah berakhir').isVisible(), 'kode berakhir dijelaskan')
      t.check((await t.page.locator('s').count()) === 0, 'tidak ada harga dicoret')
      await t.shot('kode berakhir')
    })

  await runCase({ id: 'PR3', area: 'Promo', title: 'Pembayaran dengan kode masih terbuka di paket lain', story: 'Ahmad sudah membuka pembayaran Lite dengan kode sekali pakai, lalu mencoba Plus. Kelana menawarkan melanjutkan pembayaran yang sudah dibuka.' },
    { user: ME, backend: new Backend([]), plan: NONE }, async (t) => {
      await fakeBilling(t, {
        prices: tenPercent,
        checkout: (r) => r.fulfill({ status: 400, json: { statusCode: 400, statusMessage: 'Kode promo', message: 'Selesaikan pembayaran Kelana Lite 1 bulan yang sudah dibuka', data: { reason: 'open_elsewhere', redirectUrl: '/langganan/saya?order_id=KLNDTEST', plan: 'lite', period: '1m' } } }),
      })
      await t.page.addInitScript(() => localStorage.setItem('kelana-promo', JSON.stringify({ code: 'SEKALI', savedAt: Date.now() })))
      await t.go('/langganan')
      await t.page.getByText('SEKALI').first().waitFor()
      await t.page.locator('.plan', { hasText: 'Plus' }).getByRole('button').click()
      await t.page.getByText('Pembayaran masih terbuka').waitFor()
      t.check(await t.page.getByText('Selesaikan pembayaran Kelana Lite 1 bulan yang sudah dibuka').isVisible(), 'pesan menyebut pembayaran Lite')
      await t.shot('pembayaran masih terbuka')
      await t.page.getByRole('button', { name: 'Lanjutkan pembayaran' }).click()
      await t.page.waitForURL(/order_id=KLNDTEST|langganan\/saya/)
      t.check(/langganan\/saya/.test(t.page.url()), 'dibawa ke pembayaran yang terbuka')
    })

  await runCase({ id: 'PR4', area: 'Promo', title: 'Riwayat: kode dipakai dan lanjutkan pembayaran', story: 'Di Langganan saya, pesanan dengan kode menulis kodenya dan hematnya; pesanan gratis menulis "Gratis dengan kode"; pesanan yang belum dibayar punya tautan "Lanjutkan pembayaran".' },
    { user: ME, backend: new Backend([]) }, async (t) => {
      await t.ctx.route('**/api/billing/orders', (r) => r.fulfill({ json: [
        { id: 'KLNDA1', plan: 'plus', period: '1m', amount: 30600, status: 'pending', paymentType: null, createdAt: new Date().toISOString(), paidAt: null, promoCode: 'RINA10', discountAmount: 3400, resumeUrl: 'https://example.test/pay' },
        { id: 'KLNPB2', plan: 'lite', period: '1m', amount: 0, status: 'paid', paymentType: 'promo', createdAt: '2026-12-01T00:00:00Z', paidAt: '2026-12-01T00:00:00Z', promoCode: 'GRATIS', discountAmount: 20000, resumeUrl: null },
      ] }))
      await t.go('/langganan/saya')
      await t.page.getByText('Kode RINA10 · hemat Rp 3.400').waitFor()
      t.check(await t.page.getByText('Gratis dengan kode GRATIS').isVisible(), 'pesanan gratis menyebut kodenya')
      t.check(await t.page.getByRole('link', { name: 'Lanjutkan pembayaran' }).getAttribute('href') === 'https://example.test/pay', 'tautan lanjutkan pembayaran')
      await t.shot('riwayat dengan kode')
    })

  await runCase({ id: 'PR5', area: 'Promo', title: 'Admin: kode dan referral, nonaktifkan dengan konfirmasi', story: 'Admin membuka Promo & referral. Tabel kode menampilkan diskon, pemakaian, dan status. Mematikan kode meminta konfirmasi dulu. Tab Referral menampilkan Akun baru dan Akun lama. Kode baru dibuat dari laci.' },
    { user: ME, backend: new Backend([]), admin: true, desktop: true }, async (t) => {
      const patches = []
      const posts = []
      const codes = [
        { id: 'c1', code: 'RINA10', name: 'Rina IG', referrerId: 'r1', discountType: 'percent', discountValue: 10, maxDiscount: null, plans: null, periods: null, startsAt: null, endsAt: null, maxUses: 100, maxUsesPerUser: 1, newUsersOnly: false, active: true, createdAt: '2026-12-01T00:00:00Z', stats: { paidUses: 12, buyers: 12, holding: 1, revenue: 400000, discountGiven: 40000, signups: 30, newAccounts: 21, locked: true } },
        { id: 'c2', code: 'AWAL2027', name: 'Early access', referrerId: null, discountType: 'amount', discountValue: 10000, maxDiscount: null, plans: ['premium'], periods: ['1m'], startsAt: '2027-01-31T17:00:00Z', endsAt: null, maxUses: null, maxUsesPerUser: 1, newUsersOnly: true, active: true, createdAt: '2026-12-02T00:00:00Z', stats: { paidUses: 0, buyers: 0, holding: 0, revenue: 0, discountGiven: 0, signups: 0, newAccounts: 0, locked: false } },
      ]
      const refs = [{ id: 'r1', name: 'Rina', email: 'rina@test.id', phone: null, socials: { instagram: 'rina.jalan' }, note: null, createdAt: '2026-12-01T00:00:00Z', stats: { codes: 1, paidUses: 12, buyers: 12, revenue: 400000, discountGiven: 40000, holding: 1, signups: 30, newAccounts: 21 } }]
      await t.ctx.route('**/api/admin/promo/codes', (r) => {
        if (r.request().method() === 'POST') { const b = r.request().postDataJSON(); posts.push(b); codes.unshift({ ...b, id: 'c3', startsAt: null, endsAt: null, createdAt: new Date().toISOString(), stats: { paidUses: 0, buyers: 0, holding: 0, revenue: 0, discountGiven: 0, signups: 0, newAccounts: 0, locked: false } }); return r.fulfill({ json: codes[0] }) }
        return r.fulfill({ json: codes })
      })
      await t.ctx.route(/\/api\/admin\/promo\/codes\/[^/]+$/, (r) => { patches.push({ url: r.request().url(), method: r.request().method(), body: r.request().postDataJSON() }); r.fulfill({ json: { ok: true } }) })
      await t.ctx.route('**/api/admin/promo/referrers', (r) => r.fulfill({ json: refs }))
      await t.go('/admin/promo')
      await t.page.getByText('RINA10').first().waitFor()
      t.check(await t.page.getByText('12 / 100').isVisible(), 'pemakaian 12 dari 100')
      t.check(await t.page.getByText('Terjadwal').isVisible(), 'kode yang belum mulai: Terjadwal')
      await t.shot('tabel kode')
      await t.page.getByRole('switch', { name: 'RINA10 aktif' }).click()
      await t.page.getByText('Nonaktifkan RINA10?').waitFor()
      t.check(patches.length === 0, 'belum berubah sebelum konfirmasi')
      await t.shot('konfirmasi nonaktif')
      await t.page.getByRole('button', { name: 'Nonaktifkan' }).click()
      await t.pause(400)
      t.check(patches.length === 1 && patches[0].method === 'PATCH' && patches[0].body.active === false, 'kode dinonaktifkan setelah konfirmasi')
      await t.page.getByRole('tab', { name: /Referral/ }).click()
      await t.page.getByRole('columnheader', { name: 'Akun baru' }).waitFor()
      const row = await t.page.locator('tr', { hasText: 'Rina' }).innerText()
      t.check(/21[\s\S]*9/.test(row), 'Akun baru 21, Akun lama 9')
      await t.shot('tabel referral')
      await t.page.getByRole('tab', { name: /Kode/ }).click()
      await t.page.getByRole('button', { name: '+ Kode baru' }).click()
      await t.page.getByLabel('Nama (hanya untuk tim)').fill('Komunitas pendaki')
      await t.page.getByLabel('Kode', { exact: true }).fill('naik-gunung')
      await t.pause(500)
      await t.shot('laci kode baru')
      await t.page.getByRole('button', { name: 'Buat kode' }).click()
      await t.pause(600)
      t.check(posts.length === 1 && posts[0].code === 'NAIKGUNUNG' && posts[0].discountType === 'percent' && posts[0].maxUsesPerUser === 1, 'kode baru dikirim dengan kode yang dirapikan')
    })
}
