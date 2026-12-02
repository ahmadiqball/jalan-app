import { runCase, Backend, ME, BASE } from './harness.mjs'

/** Supabase Auth's /user endpoint for a Google-made account, faked per test. */
function fakeAuthUser(t, { hasPassword = false, reauthFirst = false } = {}) {
  const user = {
    id: 'user-' + ME.email, aud: 'authenticated', role: 'authenticated', email: ME.email,
    app_metadata: { provider: 'google', providers: ['google'] },
    user_metadata: { name: ME.name, ...(hasPassword ? { has_password: true } : {}) },
    identities: [{ id: 'g1', provider: 'google', identity_data: { email: ME.email } }],
  }
  const puts = []
  let first = true
  return t.ctx.route(/supabase\.co\/auth\/v1\/user/, async (r) => {
    if (r.request().method() === 'PUT') {
      const body = r.request().postDataJSON()
      puts.push(body)
      if (reauthFirst && first) { first = false; return r.fulfill({ status: 400, json: { code: 400, error_code: 'reauthentication_needed', msg: 'Password update requires reauthentication' } }) }
      Object.assign(user.user_metadata, body.data || {})
      return r.fulfill({ json: user })
    }
    return r.fulfill({ json: user })
  }).then(() => puts)
}

export async function accountCases() {
  await runCase({ id: 'A1', area: 'Akun', title: 'Akun Google menambah kata sandi', story: 'Ahmad mendaftar dengan Google. Di halaman Akun terlihat: Google aktif, email dan kata sandi belum. Ia membuat kata sandi (salah ketik dulu, lalu benar); setelah itu email dan kata sandi aktif dan judulnya berubah jadi "Ganti kata sandi".' },
    { user: ME, backend: new Backend([]) }, async (t) => {
      const puts = await fakeAuthUser(t)
      await t.go('/akun')
      await t.page.getByText('Cara masuk').waitFor()
      await t.pause(600)
      await t.shot('akun google tanpa kata sandi')
      const rows = await t.page.locator('ul[aria-busy] li').allInnerTexts()
      t.check(/Google[\s\S]*Aktif/.test(rows[0]) && /Email dan kata sandi[\s\S]*Belum/.test(rows[1]), 'Google aktif, email dan kata sandi belum')
      t.check(await t.page.getByRole('heading', { name: 'Buat kata sandi' }).isVisible(), 'judul "Buat kata sandi"')
      await t.page.getByLabel('Kata sandi baru').fill('pendek')
      t.check(await t.page.getByText('Minimal 8 karakter.').first().isVisible(), 'terlalu pendek: "Minimal 8 karakter."')
      await t.page.getByLabel('Kata sandi baru').fill('jalan-jalan-2026')
      await t.page.getByLabel('Ulangi kata sandi').fill('jalan-jalan-2025')
      t.check(await t.page.getByText('Kedua kata sandi belum sama.').first().isVisible(), 'tidak sama: "Kedua kata sandi belum sama."')
      await t.page.getByLabel('Ulangi kata sandi').fill('jalan-jalan-2026')
      await t.page.getByRole('button', { name: 'Simpan kata sandi' }).click()
      await t.pause(800)
      t.check(puts.length === 1 && puts[0].password === 'jalan-jalan-2026' && puts[0].data?.has_password === true, 'kata sandi dikirim ke Supabase Auth')
      const after = await t.page.locator('ul[aria-busy] li').allInnerTexts()
      t.check(/Email dan kata sandi[\s\S]*Aktif/.test(after[1]), 'email dan kata sandi jadi aktif')
      t.check(await t.page.getByRole('heading', { name: 'Ganti kata sandi' }).isVisible(), 'judul berubah jadi "Ganti kata sandi"')
      await t.shot('kata sandi dibuat')
    })

  await runCase({ id: 'A2', area: 'Akun', title: 'Ganti kata sandi minta masuk ulang dengan Google', story: 'Supabase meminta login yang baru sebelum mengganti kata sandi. Halaman Akun menjelaskannya dan memberi tombol "Masuk ulang dengan Google" yang kembali ke halaman Akun.' },
    { user: ME, backend: new Backend([]) }, async (t) => {
      await fakeAuthUser(t, { hasPassword: true, reauthFirst: true })
      await t.go('/akun')
      await t.page.getByText('Cara masuk').waitFor()
      await t.pause(500)
      await t.page.getByLabel('Kata sandi baru').fill('jalan-jalan-2027')
      await t.page.getByLabel('Ulangi kata sandi').fill('jalan-jalan-2027')
      await t.page.getByRole('button', { name: 'Ganti kata sandi' }).click()
      await t.pause(800)
      const alert = await t.page.getByRole('alert').innerText()
      t.check(/masuk ulang dengan Google/i.test(alert), 'pesan: masuk ulang dengan Google dulu')
      await t.shot('perlu masuk ulang')
      let googleUrl = ''
      // stop at Google's door, so the page (and its sessionStorage) stays on Kelana
      await t.ctx.route(/supabase\.co\/auth\/v1\/authorize/, (r) => { googleUrl = r.request().url(); r.abort() })
      await t.page.getByRole('button', { name: 'Masuk ulang dengan Google' }).click()
      await t.pause(1500)
      t.check(/provider=google/.test(googleUrl), 'tombol membuka login Google')
      // back on Kelana in the same tab: sessionStorage carries where to land after Google
      await t.page.goto(BASE + '/masuk', { waitUntil: 'load' })
      t.check(await t.page.evaluate(() => sessionStorage.getItem('post-login-next')) === '/akun', 'setelah login Google kembali ke /akun')
    })

  await runCase({ id: 'A3', area: 'Akun', title: 'Halaman masuk: Google, email, lupa kata sandi, daftar', story: 'Halaman masuk menawarkan Google lebih dulu, lalu email dan kata sandi. "Lupa kata sandi?" menjelaskan cara tanpa email reset; "Daftar dengan Google" untuk yang belum punya akun.' },
    { user: null }, async (t) => {
      await t.go('/masuk')
      await t.shot('halaman masuk')
      t.check(await t.page.getByRole('button', { name: 'Lanjut dengan Google' }).isVisible(), 'tombol Google di atas')
      t.check(await t.page.getByRole('form', { name: 'Masuk dengan email' }).isVisible(), 'form email langsung terlihat')
      await t.page.getByRole('button', { name: 'Lupa kata sandi?' }).click()
      t.check(/Masuk dengan Google, lalu buat kata sandi baru di halaman Akun/.test(await t.page.locator('body').innerText()), 'lupa kata sandi: masuk dengan Google, buat baru di Akun')
      await t.page.getByRole('button', { name: 'Masuk', exact: true }).click()
      t.check(await t.page.getByText('Isi email dan kata sandinya dulu.').isVisible(), 'kosong: "Isi email dan kata sandinya dulu."')
      t.check(await t.page.getByRole('button', { name: 'Daftar dengan Google' }).isVisible(), '"Belum punya akun? Daftar dengan Google"')
      await t.shot('lupa kata sandi dibuka')
    })
}
