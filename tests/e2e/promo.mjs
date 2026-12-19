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

/** A fake monthly report: this month and November, partner r1 at 20%. */
const promoReport = (t) => t.ctx.route(/\/api\/admin\/promo\/report/, (r) => r.fulfill({ json: {
  months: ['2026-12-01', '2026-11-01'],
  summary: { orders: 14, buyers: 13, revenue: 520000, codeOrders: 3, codeRevenue: 102000, discount: 11000, commission: 20400, paidOut: 0, signups: 30, newAccounts: 21 },
  codes: { c1: { paidUses: 3, buyers: 3, revenue: 102000, discountGiven: 11000, commission: 20400, signups: 30, newAccounts: 21 } },
  referrers: { r1: { paidUses: 3, buyers: 3, revenue: 102000, discountGiven: 11000, commission: 20400, paidOut: 0, signups: 30, newAccounts: 21 } },
} }))

export async function promoCases() {
  await runCase({ id: 'PR1', area: 'Promo', title: 'Link promo: harga dicoret dan kode ikut ke pembayaran', story: 'Ahmad membuka link ?kode=rina10 dari seorang kreator. Kode tersimpan, alamatnya dirapikan, dan di halaman Langganan setiap paket menampilkan harga lama dicoret, harga baru, dan "hemat". Memilih Plus membuka tiket pesanan, dan Bayar mengirim kode itu ke pembayaran.' },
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
      await t.page.waitForURL(/langganan\/bayar\?plan=plus&period=1m/)
      await t.page.getByRole('button', { name: 'Bayar Rp 30.600' }).waitFor()
      t.check(sent.checkout.length === 0, 'memilih paket belum membuka pembayaran')
      t.check(await t.page.getByText('Kode RINA10').isVisible(), 'tiket menyebut kode RINA10')
      await t.page.getByRole('button', { name: 'Bayar Rp 30.600' }).click()
      await t.pause(800)
      t.check(sent.checkout.length === 1 && sent.checkout[0].code === 'RINA10' && sent.checkout[0].plan === 'plus', 'pembayaran dibuka dengan kode RINA10')
    })

  await runCase({ id: 'PR2', area: 'Promo', title: 'Kode yang tidak berlaku: alasan jelas, tidak membuka harga penuh', story: 'Ahmad mengetik kode khusus Premium 1 bulan. Paket lain menulis "Kode tidak berlaku untuk paket ini", dan tiket Lite menjelaskan alasannya dengan tombol bayar mati. Lalu ia mencoba kode yang sudah berakhir dan melihat "Kode ini sudah berakhir".' },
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
      await t.page.waitForURL(/langganan\/bayar\?plan=lite/)
      await t.page.getByText('Hapus kodenya untuk bayar harga normal', { exact: false }).waitFor()
      t.check(await t.page.locator('.promo-chip', { hasText: 'Kode ini hanya untuk Premium' }).isVisible(), 'kodenya menyebut alasannya: hanya untuk Premium')
      t.check(await t.page.getByRole('button', { name: /Bayar Rp 20.000/ }).isDisabled(), 'tombol bayar mati selama kodenya tidak berlaku')
      await t.shot('tiket: kode tidak berlaku')
      t.check(sent.checkout.length === 0, 'tidak membuka pembayaran harga penuh')
      await t.go('/langganan')
      await t.page.getByText('PREMONLY').first().waitFor()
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
      await t.page.getByRole('button', { name: /^Bayar Rp/ }).click()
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
      const refs = [{ id: 'r1', name: 'Rina', email: 'rina@test.id', phone: null, socials: { instagram: 'rina.jalan' }, note: null, commissionPercent: 20, createdAt: '2026-12-01T00:00:00Z', stats: { codes: 1, paidUses: 12, buyers: 12, revenue: 400000, discountGiven: 40000, holding: 1, signups: 30, newAccounts: 21 } }]
      await promoReport(t)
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

  await runCase({ id: 'PR9', area: 'Promo', title: 'Admin: komisi per bulan dan catat transfer', story: 'Di laci referral, admin melihat pemakaian, pendapatan, komisi, yang sudah ditransfer dan sisanya per bulan. Menekan sisa bulan lalu membuka form transfer yang sudah terisi jumlahnya; menyimpan mencatat transfer untuk bulan itu.' },
    { user: ME, backend: new Backend([]), admin: true, desktop: true }, async (t) => {
      const posted = []
      const ref = { id: 'r1', name: 'Rina', email: 'rina@test.id', phone: null, socials: {}, note: null, commissionPercent: 20, createdAt: '2026-10-01T00:00:00Z', stats: { codes: 1, paidUses: 9, buyers: 9, revenue: 300000, discountGiven: 30000, holding: 0, signups: 14, newAccounts: 10 } }
      await t.ctx.route('**/api/admin/promo/codes', (r) => r.fulfill({ json: [] }))
      await t.ctx.route('**/api/admin/promo/referrers', (r) => r.fulfill({ json: [ref] }))
      await promoReport(t)
      const ledger = {
        months: [
          { month: '2026-12-01', paidUses: 3, revenue: 102000, commission: 20400, paidOut: 0 },
          { month: '2026-11-01', paidUses: 6, revenue: 198000, commission: 39600, paidOut: 30000 },
        ],
        payouts: [{ id: 'p1', referrerId: 'r1', month: '2026-11-01', amount: 30000, paidOn: '2026-12-05', method: 'BCA', reference: null, note: null, createdAt: '2026-12-05T03:00:00Z' }],
      }
      await t.ctx.route('**/api/admin/promo/referrers/r1/ledger', (r) => r.fulfill({ json: ledger }))
      await t.ctx.route('**/api/admin/promo/referrers/r1/payouts', (r) => { posted.push(r.request().postDataJSON()); r.fulfill({ json: { id: 'p2' } }) })
      await t.go('/admin/promo')
      await t.page.getByRole('tab', { name: /Referral/ }).click()
      const row = await t.page.locator('tr', { hasText: 'Rina' }).innerText()
      t.check(/Rp\s?20\.400[\s\S]*20%/.test(row), 'komisi bulan ini Rp 20.400 dengan 20%')
      await t.shot('referral dengan komisi')
      await t.page.getByRole('button', { name: 'Rina' }).click()
      await t.page.getByText('Komisi per bulan').waitFor()
      t.check(await t.page.getByText(/Rp\s?30\.000 · 5 Des 2026 · BCA/).isVisible(), 'transfer November tercatat di bawah bulannya')
      t.check(await t.page.getByRole('button', { name: /Catat transfer November 2026: sisa Rp\s?9\.600/ }).isVisible(), 'sisa November Rp 9.600')
      await t.shot('rincian per bulan')
      await t.page.getByRole('button', { name: /Catat transfer November 2026/ }).click()
      await t.page.getByLabel('Lewat (opsional)').fill('GoPay')
      await t.shot('form transfer')
      await t.page.getByRole('button', { name: 'Simpan transfer' }).click()
      await t.pause(500)
      t.check(posted.length === 1 && posted[0].month === '2026-11-01' && posted[0].amount === 9600 && posted[0].method === 'GoPay', 'transfer November Rp 9.600 lewat GoPay dikirim')
    })

  /* ---- the order page (ticket) and DOKU's page over it ---- */
  const LITE = (() => {
    const now = Date.now()
    return { status: 'active', plan: 'lite', expiresAt: new Date(now + 18 * 86400_000).toISOString(), cancelledAt: null, maxTrips: 1, maxMembers: 2, maxBudgetVersions: 1, guides: false, creditPool: 20000, creditFrom: new Date(now - 12 * 86400_000).toISOString() }
  })()
  const DOKU_URL = 'https://sandbox.doku.com/checkout-link-v2/FAKEPAGE'
  /** A stand-in DOKU page with its close button (posts what DOKU posts). */
  const fakeDoku = (t) => t.ctx.route('https://sandbox.doku.com/**', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><body style="font:16px sans-serif;padding:20px"><button id="x" onclick="parent.postMessage({func:\'closeJokul\'},\'*\')">X tutup</button><h2>DOKU (palsu)</h2><p>Pilih metode pembayaran</p></body>' }))

  await runCase({ id: 'PR6', area: 'Promo', title: 'Tiket pesanan: naik paket, bayar di jendela DOKU, tutup lalu lanjutkan', story: 'Ahmad punya Lite dengan sisa 18 hari dan memilih Plus 3 bulan di laptop. Tiketnya menulis dari Lite ke Plus, hari tambahan dari sisa Lite, dan tanggal sampai. Bayar membuka halaman DOKU di atas Kelana. Ia menutupnya sebelum bayar: Kelana menulis "Pembayaran belum selesai" dan bisa membuka halaman yang sama lagi. Setelah bayar, "Sudah bayar? Cek lagi" membawanya ke Langganan saya.' },
    { user: ME, backend: new Backend([]), plan: LITE, desktop: true }, async (t) => {
      let status = 'pending'
      const sent = { checkout: [], status: 0 }
      await t.ctx.route('**/api/billing/checkout', (r) => { sent.checkout.push(r.request().postDataJSON()); r.fulfill({ json: { redirectUrl: DOKU_URL, orderId: 'KLNDPOP' } }) })
      await t.ctx.route('**/api/billing/orders/KLNDPOP', (r) => { sent.status++; r.fulfill({ json: { status } }) })
      await t.ctx.route('**/api/billing/orders', (r) => r.fulfill({ json: [] }))
      await fakeDoku(t)
      await t.go('/langganan/bayar?plan=plus&period=3m')
      await t.page.getByRole('button', { name: 'Bayar Rp 89.000' }).waitFor()
      t.check(await t.page.getByRole('heading', { name: 'Tiketmu ke Plus' }).isVisible(), 'judul: Tiketmu ke Plus')
      t.check(await t.page.getByText('sisa 18 hari').isVisible(), 'sisa Lite 18 hari')
      t.check(await t.page.getByText(/\+1\d hari dari sisa Lite/).isVisible(), 'hari tambahan dari sisa Lite')
      await t.shot('tiket naik paket')
      await t.page.getByRole('button', { name: 'Bayar Rp 89.000' }).click()
      const frame = t.page.locator('iframe[title="Halaman pembayaran DOKU"]')
      await frame.waitFor()
      t.check((await frame.getAttribute('src')) === DOKU_URL + '?view=iframe', 'halaman DOKU dibuka di jendela, tampilan iframe')
      t.check(t.page.url().includes('/langganan/bayar'), 'tetap di Kelana')
      await t.pause(400)
      await t.shot('halaman DOKU di atas Kelana')
      await t.page.frameLocator('iframe[title="Halaman pembayaran DOKU"]').getByRole('button', { name: 'X tutup' }).click()
      await t.page.getByText('Pembayaran belum selesai').waitFor()
      t.check(!(await frame.count()), 'jendela DOKU tertutup')
      t.check(sent.status >= 1, 'status pesanan diperiksa saat ditutup')
      await t.shot('pembayaran belum selesai')
      await t.page.getByRole('button', { name: 'Lanjutkan pembayaran' }).click()
      await frame.waitFor()
      t.check(sent.checkout.length === 1, 'membuka halaman yang sama, tanpa pesanan baru')
      await t.page.getByRole('button', { name: 'Tutup', exact: true }).click()
      await t.page.getByText('Pembayaran belum selesai').waitFor()
      status = 'paid'
      await t.page.getByRole('button', { name: 'Sudah bayar? Cek lagi' }).click()
      await t.page.waitForURL(/langganan\/saya/)
      t.check(true, 'sudah bayar: ke Langganan saya')
    })

  await runCase({ id: 'PR7', area: 'Promo', title: 'Tiket di HP: halaman DOKU dibuka penuh', story: 'Di HP, Bayar membuka halaman DOKU sebagai halaman penuh, karena aplikasi e-wallet belum tentu bisa dibuka dari dalam jendela.' },
    { user: ME, backend: new Backend([]), plan: NONE }, async (t) => {
      await t.ctx.route('**/api/billing/checkout', (r) => r.fulfill({ json: { redirectUrl: DOKU_URL, orderId: 'KLNDPHONE' } }))
      await fakeDoku(t)
      await t.go('/langganan/bayar?plan=lite&period=12m')
      await t.page.getByRole('button', { name: 'Bayar Rp 149.000' }).waitFor()
      t.check(await t.page.getByText('Belum ada paket').isVisible(), 'dari: belum ada paket')
      await t.shot('tiket di HP')
      await t.page.getByRole('button', { name: 'Bayar Rp 149.000' }).click()
      await t.page.waitForURL(/sandbox\.doku\.com/)
      t.check(t.page.url() === DOKU_URL, 'pindah ke halaman DOKU')
    })

  await runCase({ id: 'PR8', area: 'Promo', title: 'Tiket saat belum masuk: masuk dulu, lalu kembali ke tiket', story: 'Pengunjung yang belum masuk memilih paket di beranda publik. Ia dibawa ke halaman masuk, dan alamat tiketnya ikut supaya setelah masuk ia kembali ke tiket yang sama.' },
    { user: null }, async (t) => {
      await t.go('/langganan')
      await t.page.locator('.plan', { hasText: 'Premium' }).getByRole('button').click()
      await t.page.waitForURL(/\/masuk/)
      t.check(decodeURIComponent(t.page.url()).includes('next=/langganan/bayar?plan=premium&period=1m'), 'alamat tiket ikut ke halaman masuk')
      await t.go('/langganan/bayar?plan=plus&period=3m')
      await t.page.waitForURL(/\/masuk/)
      t.check(decodeURIComponent(t.page.url()).includes('next=/langganan/bayar?plan=plus&period=3m'), 'membuka tiket langsung: masuk dulu, lalu kembali')
    })
}
