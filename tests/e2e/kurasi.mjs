import { runCase, ME } from './harness.mjs'

export async function kurasiCases() {
  await runCase({ id: 'K1', area: 'Rute & Kurasi', title: 'Landing: carousel memakai Rute Kelana yang tayang', story: 'Carousel di halaman depan tidak lagi berisi contoh buatan; isinya rute yang ditayangkan admin, dan tiap kartu membuka halaman rutenya.' },
    { user: null }, async (t) => {
      await t.go('/')
      const heading = t.page.locator('#carousel-heading')
      await heading.scrollIntoViewIfNeeded()
      await t.pause(600)
      await t.shot('carousel rute di landing')
      const cards = t.page.locator('a[href^="/rute/"]')
      const n = await cards.count()
      t.check(n >= 3, `${n} kartu rute di carousel`)
      const names = await t.page.locator('a[href^="/rute/"] h3').allInnerTexts()
      t.check(names.some((x) => /Lombok|Sumba|Bromo|Bali/.test(x)), `kartu memakai rute asli: ${names.slice(0, 4).join(', ')}`)
      t.check(/per orang|\/ orang/i.test(await t.page.locator('a[href^="/rute/"]').first().innerText()), 'kartu menampilkan perkiraan per orang')
      const href = await cards.first().getAttribute('href')
      await cards.first().click()
      await t.page.waitForURL(/\/rute\//)
      await t.page.getByText(/Perkiraan anggaran/i).waitFor().catch(() => {})
      await t.pause(600)
      t.check(new URL(t.page.url()).pathname === href, `kartu membuka ${href}`)
      await t.shot('halaman rute dari carousel')
    })

  await runCase({ id: 'K2', area: 'Bahasa Inggris', title: 'Kurasi versi English: harga dan jam buka otomatis', story: 'Pengunjung English membuka Kurasi Bali. Teks halaman sudah English; harga dan jam buka yang berpola ("Rp 25,000/orang") otomatis jadi English, yang lain tetap seperti ditulis tim.' },
    { user: null }, async (t) => {
      await t.go('/en/kurasi/bali')
      await t.pause(800)
      await t.shot('kurasi bali english')
      const body = await t.page.locator('body').innerText()
      t.check(/per person|\/person/i.test(body), 'harga tampil "per person", bukan "orang"')
      t.check(!/\/orang|per orang/i.test(body), 'tidak ada "orang" tersisa di harga')
      await t.page.locator('a[href*="/en/kurasi/bali/"]').first().click()
      await t.page.waitForURL(/\/en\/kurasi\/bali\/.+/)
      await t.pause(900)
      await t.shot('detail tempat english')
      const detail = await t.page.locator('body').innerText()
      t.check(!/\b(tabs|app|landing)\.[a-z]/.test(detail), 'detail tempat tanpa kunci terjemahan mentah')
    })

  await runCase({ id: 'K3', area: 'Bahasa Inggris', title: 'Admin Kurasi: peta konten English', story: 'Admin membuka Kurasi Banda Neira, tab English: destinasi lalu tiap tempat, Indonesia di samping English, harga/jam buka otomatis. Mengisi satu sel lalu "Simpan English" hanya menyimpan yang berubah.' },
    { user: ME, admin: true, desktop: true }, async (t) => {
      await t.go('/admin/guide/dest-banda')
      await t.pause(800)
      await t.shot('editor kurasi banda neira')
      await t.page.getByRole('tab', { name: /English/ }).click()
      await t.page.getByText('Versi English').waitFor()
      await t.pause(500)
      await t.shot('tab english kurasi')
      const missing = await t.page.locator('[data-en-state="missing"]').count()
      t.check(missing > 0, `teks tanpa English ditandai merah (${missing})`)
      t.check(await t.page.getByLabel('Otomatis').count() > 0, 'harga/jam buka tampil abu-abu sebagai otomatis')
      await t.page.locator('[data-en-state="missing"]').first().click()
      await t.page.locator('textarea[lang=en]').fill('Banda Neira, the old nutmeg islands')
      await t.page.locator('h2#enmap-h').click()
      await t.pause(400)
      t.check(await t.page.locator('[data-en-state="missing"]').count() === missing - 1, 'setelah diisi, sel tidak merah lagi')
      await t.page.getByRole('button', { name: 'Simpan English' }).click()
      await t.pause(1200)
      const puts = t.backend.contentPuts.filter((x) => /\/api\/admin\/(destinations|places)\//.test(x.url))
      t.check(puts.length === 1, `satu simpanan terkirim (${puts.map((x) => new URL(x.url).pathname).join(', ')})`)
      const en = puts[0]?.body?.en
      const field = en && Object.entries(en).find(([, v]) => v?.text === 'Banda Neira, the old nutmeg islands')
      t.check(!!field && field[1].src, `English tersimpan bersama teks Indonesia sumbernya (kolom "${field?.[0]}")`)
      await t.shot('setelah simpan english')
    })
}

/** what an AI chat sends back: the file with "en" filled, wrapped in chatter and a code fence */
function aiAnswer(json, fill) {
  const f = JSON.parse(json)
  f.items.forEach((it, i) => { it.en = fill(it, i) })
  return 'Here is the translated file:\n```json\n' + JSON.stringify(f, null, 2) + '\n```\nLet me know if anything should change!'
}

export async function roundTripCases() {
  await runCase({ id: 'T1', area: 'Bahasa Inggris', title: 'Rute: unduh JSON, terjemahkan dengan AI, unggah, terapkan', story: 'Admin mengunduh JSON berisi teks Lombok yang belum ada English-nya, menyalin prompt, dan menempelkan jawaban AI (lengkap dengan pembuka dan ```json). Pratinjau menunjukkan semua akan disimpan; setelah "Terapkan" dan "Simpan", English ikut tersimpan dan sel merah hilang.' },
    { user: ME, admin: true, desktop: true }, async (t) => {
      await t.go('/admin/template/tpl-lombok-5')
      await t.page.locator('button', { hasText: /^\s*English/ }).filter({ has: t.page.locator('span') }).first().click()
      await t.page.getByText('Versi English').waitFor()
      const missingBefore = await t.page.locator('[data-en-state="missing"]').count()
      const [dl] = await Promise.all([t.page.waitForEvent('download'), t.page.getByRole('button', { name: /Unduh JSON/ }).click()])
      const json = await (await import('fs')).promises.readFile(await dl.path(), 'utf8')
      const file = JSON.parse(json)
      t.check(file.kelana === 'translate-v1' && file.type === 'rute' && file.ref === 'tpl-lombok-5', `file ${dl.suggestedFilename()}: rute tpl-lombok-5`)
      t.check(file.items.length === missingBefore && file.items.every((i) => i.id && i.en === '' && i.context), `${file.items.length} teks, tiap teks punya konteks dan "en" kosong`)
      await t.page.getByRole('button', { name: /Salin prompt/ }).click()
      await t.pause(300)
      const prompt = await t.page.evaluate(() => navigator.clipboard.readText())
      t.check(/Only fill in "en"/.test(prompt) && /Keep place names/.test(prompt), 'prompt tersalin: hanya isi "en", nama tempat tetap')
      await t.page.getByRole('button', { name: /Unggah hasil/ }).click()
      await t.page.getByLabel('Jawaban AI (JSON)').fill(aiAnswer(json, (it, i) => `EN ${i + 1}: ${it.id.split('\n').map((l) => 'translated ' + l.slice(0, 20)).join('\n')}`))
      await t.page.getByLabel('Jawaban AI (JSON)').dispatchEvent('input')
      await t.pause(500)
      await t.shot('pratinjau unggah')
      const willSave = await t.page.getByRole('status').filter({ hasText: 'akan disimpan' }).innerText()
      t.check(new RegExp(`^${file.items.length} akan disimpan`).test(willSave), `pratinjau: "${willSave.split('\n')[0]}"`)
      await t.page.getByRole('button', { name: /^Terapkan/ }).click()
      await t.pause(600)
      t.check(await t.page.locator('[data-en-state="missing"]').count() === 0, 'semua sel merah hilang setelah diterapkan')
      await t.shot('setelah diterapkan')
      await t.page.getByRole('button', { name: /Simpan perubahan|Simpan draf/ }).first().click()
      await t.pause(1200)
      const put = t.backend.contentPuts.filter((x) => /\/api\/admin\/templates\//.test(x.url)).at(-1)
      const en = put?.body?.en
      t.check(en?.intro?.text?.startsWith('EN ') && en.intro.src, 'disimpan: English intro beserta teks Indonesia sumbernya')
      t.check(Object.keys(en?.acts || {}).length > 0 && Object.keys(en?.days || {}).length > 0, `disimpan: English untuk ${Object.keys(en?.days || {}).length} hari dan ${Object.keys(en?.acts || {}).length} aktivitas`)
    })

  await runCase({ id: 'T2', area: 'Bahasa Inggris', title: 'Kurasi: file salah ditolak, file benar diterapkan', story: 'Admin Kurasi Banda Neira mengunggah jawaban AI yang terpotong (ditolak dengan penjelasan) dan file untuk destinasi lain (ditolak). Lalu file yang benar, berisi satu teks kosong: pratinjau melewati yang kosong, sisanya diterapkan dan disimpan lewat "Simpan English".' },
    { user: ME, admin: true, desktop: true }, async (t) => {
      await t.go('/admin/guide/dest-banda')
      await t.page.getByRole('tab', { name: /English/ }).click()
      await t.page.getByText('Versi English').waitFor()
      const [dl] = await Promise.all([t.page.waitForEvent('download'), t.page.getByRole('button', { name: /Unduh JSON/ }).click()])
      const json = await (await import('fs')).promises.readFile(await dl.path(), 'utf8')
      const file = JSON.parse(json)
      t.check(file.type === 'kurasi' && file.items.length > 0 && !file.items.some((i) => /\.(priceText|openHours)$/.test(i.key)), `${file.items.length} teks; harga dan jam buka tidak ikut (otomatis)`)
      await t.page.getByRole('button', { name: /Unggah hasil/ }).click()
      const box = t.page.getByLabel('Jawaban AI (JSON)')
      await box.fill(json.slice(0, Math.floor(json.length / 2)))
      await box.dispatchEvent('input')
      await t.pause(300)
      t.check(/terpotong/.test(await t.page.getByRole('alert').innerText()), 'jawaban terpotong ditolak: "JSON-nya rusak… terpotong"')
      await t.shot('jawaban terpotong ditolak')
      const other = JSON.parse(json); other.ref = 'dest-bali'; other.name = 'Bali'
      await box.fill(JSON.stringify(other)); await box.dispatchEvent('input'); await t.pause(300)
      t.check(/"Bali"/.test(await t.page.getByRole('alert').innerText()), 'file untuk destinasi lain ditolak')
      await box.fill(aiAnswer(json, (it, i) => (i === 0 ? '' : `EN: ${it.id.slice(0, 30)}`)))
      await box.dispatchEvent('input'); await t.pause(400)
      await t.shot('pratinjau satu kosong')
      t.check(await t.page.locator('[data-import-status="empty"]').count() === 1, 'teks kosong dilewati')
      await t.page.getByRole('button', { name: /^Terapkan/ }).click()
      await t.pause(500)
      await t.page.getByRole('button', { name: 'Simpan English' }).click()
      await t.pause(1500)
      const puts = t.backend.contentPuts.filter((x) => /\/api\/admin\/(destinations|places)\//.test(x.url))
      const withEn = puts.filter((x) => x.body?.en && Object.values(x.body.en).some((v) => v?.text?.startsWith('EN: ')))
      t.check(withEn.length === puts.length && puts.length > 1, `${puts.length} simpanan (destinasi dan tempat), semuanya berisi English dari file`)
      await t.shot('setelah simpan')
    })
}
