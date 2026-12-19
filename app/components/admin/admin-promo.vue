<script setup lang="ts">
import { PERIOD_LABELS, PLANS } from '#shared/utils/plans'
import { codeStatus, monthLabel, wibDay, wibLastDay, wibMonth, type CodeStatus, type PromoCode, type PromoCodeStats, type PromoReport, type Referrer, type ReferrerStats, type ReportCounts } from '#shared/utils/promo'
import { rp } from '~/utils/format'

/**
 * Admin: promo codes and referral partners (docs/promo-referral.md §6.1). Two tabs,
 * each a table; a row opens its drawer. Switching a code on or off always asks first.
 */
type CodeRow = PromoCode & { stats: PromoCodeStats }
type RefRow = Referrer & { stats: ReferrerStats }

const { apiFetch } = useApi()
const { flash } = useToast()
const { confirm } = useConfirm()

const tab = ref<'codes' | 'referrers'>('codes')
const codes = ref<CodeRow[]>([])
const referrers = ref<RefRow[]>([])
const loading = ref(true)
const failed = ref(false)

/* ---- month: every number below the picker is for this WIB month ('' = all time) ---- */
const month = ref(wibMonth())
const report = ref<PromoReport | null>(null)
const reportFailed = ref(false)
const monthOptions = computed(() => [...new Set([wibMonth(), ...(report.value?.months ?? [])])].sort().reverse())
const periodLabel = computed(() => (month.value ? monthLabel(month.value) : 'Semua waktu'))
async function loadReport() {
  reportFailed.value = false
  try {
    report.value = await apiFetch<PromoReport>(`/api/admin/promo/report${month.value ? `?month=${month.value}` : ''}`)
  } catch {
    reportFailed.value = true
    report.value = null
  }
}
watch(month, loadReport)

async function load() {
  failed.value = false
  try {
    const [c, r] = await Promise.all([apiFetch<CodeRow[]>('/api/admin/promo/codes'), apiFetch<RefRow[]>('/api/admin/promo/referrers'), loadReport()])
    codes.value = c
    referrers.value = r
  } catch {
    failed.value = true
  } finally {
    loading.value = false
  }
}
onMounted(load)

const ZERO: ReportCounts & { paidOut: number } = { paidUses: 0, buyers: 0, revenue: 0, discountGiven: 0, commission: 0, signups: 0, newAccounts: 0, paidOut: 0 }
const codeNums = (id: string) => report.value?.codes[id] ?? ZERO
const refNums = (id: string) => report.value?.referrers[id] ?? ZERO
const owed = (id: string) => refNums(id).commission - refNums(id).paidOut

const refName = (id: string | null) => (id ? referrers.value.find((r) => r.id === id)?.name || '–' : '–')
const STATUS: Record<CodeStatus, [string, string]> = {
  active: ['Aktif', 'bg-teal-100 text-teal-700'],
  off: ['Nonaktif', 'bg-sand-100 text-ink-2'],
  scheduled: ['Terjadwal', 'bg-[#E4EEF8] text-[#28507A]'],
  ended: ['Berakhir', 'bg-warn-bg text-warn-fg'],
  used_up: ['Habis', 'bg-warn-bg text-warn-fg'],
}
const status = (c: CodeRow) => codeStatus(c, c.stats)
const fmtDay = (day: string) => new Date(day + 'T00:00:00+07:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Jakarta' })
function validity(c: CodeRow) {
  if (!c.startsAt && !c.endsAt) return 'Tanpa batas'
  if (!c.startsAt) return `s.d. ${fmtDay(wibLastDay(c.endsAt!))}`
  if (!c.endsAt) return `mulai ${fmtDay(wibDay(c.startsAt))}`
  return `${fmtDay(wibDay(c.startsAt))} – ${fmtDay(wibLastDay(c.endsAt))}`
}
const discount = (c: PromoCode) => (c.discountType === 'percent' ? `${c.discountValue}%${c.maxDiscount ? ` (maks ${rp(c.maxDiscount)})` : ''}` : rp(c.discountValue))
function scope(c: PromoCode) {
  const parts = [c.plans?.map((p) => PLANS[p].name.replace('Kelana ', '')).join(', '), c.periods?.map((p) => PERIOD_LABELS[p]).join(', ')].filter(Boolean)
  return [parts.join(' · ') || 'Semua paket', c.newUsersOnly ? 'Pengguna baru' : ''].filter(Boolean).join(' · ')
}

/* ---- drawers ---- */
const codeOpen = ref(false)
const editingCode = ref<CodeRow | null>(null)
const presetReferrer = ref<string | null>(null)
function openCode(c: CodeRow | null, referrerId: string | null = null) {
  editingCode.value = c
  presetReferrer.value = referrerId
  refOpen.value = false
  codeOpen.value = true
}
async function codeSaved() {
  codeOpen.value = false
  await load()
}
const refOpen = ref(false)
const editingRef = ref<RefRow | null>(null)
function openRef(r: RefRow | null) {
  editingRef.value = r
  refOpen.value = true
}
async function refSaved(r: Referrer) {
  await load()
  editingRef.value = referrers.value.find((x) => x.id === r.id) || null
  if (!editingRef.value) refOpen.value = false
}
async function ledgerChanged() {
  await loadReport()
}
const refCodes = computed(() => (editingRef.value ? codes.value.filter((c) => c.referrerId === editingRef.value!.id) : []))

/* ---- actions ---- */
async function toggleActive(c: CodeRow) {
  const turnOn = !c.active
  const stillBlocked = turnOn && ((c.endsAt && Date.parse(c.endsAt) <= Date.now()) || (c.maxUses != null && c.stats.paidUses + c.stats.holding >= c.maxUses))
  const ok = await confirm(turnOn
    ? { title: `Aktifkan ${c.code}?`, message: stillBlocked ? 'Kode ini tetap tidak bisa dipakai sampai tanggal akhir atau kuotanya diubah.' : 'Pembeli bisa memakai kode ini lagi.', confirmLabel: 'Aktifkan' }
    : { title: `Nonaktifkan ${c.code}?`, message: 'Pembeli tidak bisa memakainya lagi. Pembayaran yang sudah dibuka tetap dapat harga promo.', confirmLabel: 'Nonaktifkan', danger: true })
  if (!ok) return
  try {
    await apiFetch(`/api/admin/promo/codes/${c.id}`, { method: 'PATCH', body: { active: turnOn } })
    c.active = turnOn
    flash(turnOn ? `${c.code} aktif` : `${c.code} nonaktif`)
  } catch (e) {
    flash((e as { data?: { message?: string } }).data?.message || 'Gagal mengubah status')
  }
}
async function copyLink(c: PromoCode) {
  const url = `${window.location.origin}/langganan?kode=${c.code}`
  try {
    await navigator.clipboard.writeText(url)
    flash('Link disalin')
  } catch {
    flash(url)
  }
}
async function removeCode(c: CodeRow) {
  const ok = await confirm({ title: `Hapus ${c.code}?`, message: 'Kode ini belum pernah dipakai, jadi bisa dihapus permanen.', confirmLabel: 'Hapus kode', danger: true })
  if (!ok) return
  try {
    await apiFetch(`/api/admin/promo/codes/${c.id}`, { method: 'DELETE' })
    codes.value = codes.value.filter((x) => x.id !== c.id)
    codeOpen.value = false
    flash('Kode dihapus')
  } catch (e) {
    flash((e as { data?: { message?: string } }).data?.message || 'Gagal menghapus')
  }
}
async function removeRef(r: RefRow) {
  const ok = await confirm({ title: `Hapus ${r.name}?`, message: 'Referral tanpa kode bisa dihapus permanen.', confirmLabel: 'Hapus referral', danger: true })
  if (!ok) return
  try {
    await apiFetch(`/api/admin/promo/referrers/${r.id}`, { method: 'DELETE' })
    referrers.value = referrers.value.filter((x) => x.id !== r.id)
    refOpen.value = false
    flash('Referral dihapus')
  } catch (e) {
    flash((e as { data?: { message?: string } }).data?.message || 'Gagal menghapus')
  }
}

const SOCIAL_URL: Record<string, (h: string) => string> = {
  instagram: (h) => `https://instagram.com/${h}`,
  tiktok: (h) => `https://tiktok.com/@${h}`,
  x: (h) => `https://x.com/${h}`,
  threads: (h) => `https://threads.net/@${h}`,
  youtube: (h) => `https://youtube.com/@${h}`,
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <div class="flex items-center justify-between gap-3 flex-wrap">
      <div class="pm-seg" role="tablist" aria-label="Promo">
        <button type="button" role="tab" :aria-selected="tab === 'codes'" :class="{ on: tab === 'codes' }" @click="tab = 'codes'">Kode <b>{{ codes.length }}</b></button>
        <button type="button" role="tab" :aria-selected="tab === 'referrers'" :class="{ on: tab === 'referrers' }" @click="tab = 'referrers'">Referral <b>{{ referrers.length }}</b></button>
      </div>
      <CoreButton v-if="tab === 'codes'" @click="openCode(null)">+ Kode baru</CoreButton>
      <CoreButton v-else @click="openRef(null)">+ Referral baru</CoreButton>
    </div>

    <div v-if="!loading && !failed" class="pm-month">
      <label class="flex items-center gap-2">
        <span class="text-[13px] font-700 text-ink-2">Bulan</span>
        <select v-model="month" class="field pm-select" aria-label="Bulan">
          <option v-for="m in monthOptions" :key="m" :value="m">{{ monthLabel(m) }}</option>
          <option value="">Semua waktu</option>
        </select>
      </label>
      <span class="text-[12.5px] text-muted">Dihitung dari pembayaran yang lunas, menurut tanggal bayar (WIB).</span>
    </div>
    <p v-if="reportFailed && !loading && !failed" class="pm-warn">Angka per bulan belum bisa dimuat. Pastikan migrasi 0014 sudah dijalankan. <button type="button" class="underline" @click="loadReport">Coba lagi</button></p>
    <dl v-if="report && !loading && !failed" class="pm-sum">
      <div><dt>Pendapatan</dt><dd>{{ rp(report.summary.revenue) }}</dd><span>{{ report.summary.orders }} pembayaran · {{ report.summary.buyers }} pembeli</span></div>
      <div><dt>Lewat kode</dt><dd>{{ rp(report.summary.codeRevenue) }}</dd><span>{{ report.summary.codeOrders }} pembayaran · diskon {{ rp(report.summary.discount) }}</span></div>
      <div><dt>Komisi</dt><dd>{{ rp(report.summary.commission) }}</dd><span>sudah ditransfer {{ rp(report.summary.paidOut) }}</span></div>
      <div><dt>Belum ditransfer</dt><dd :class="{ 'text-warn-fg': report.summary.commission - report.summary.paidOut > 0 }">{{ rp(Math.max(report.summary.commission - report.summary.paidOut, 0)) }}</dd><span>{{ periodLabel }}</span></div>
      <div><dt>Datang lewat kode</dt><dd>{{ report.summary.signups }}</dd><span>{{ report.summary.newAccounts }} akun baru</span></div>
    </dl>

    <SkeletonRows v-if="loading" :count="5" />
    <div v-else-if="failed" class="pm-empty">
      <i class="i-lucide-cloud-off text-[22px]" aria-hidden="true" />
      <span>Data promo belum bisa dimuat. Pastikan migrasi 0013 sudah dijalankan.</span>
      <CoreButton variant="ghost" @click="load">Coba lagi</CoreButton>
    </div>

    <!-- CODES -->
    <template v-else-if="tab === 'codes'">
      <div v-if="!codes.length" class="pm-empty">
        <i class="i-lucide-ticket-percent text-[22px]" aria-hidden="true" />
        <span>Belum ada kode promo.</span>
        <CoreButton variant="ghost" @click="openCode(null)">Buat kode pertama</CoreButton>
      </div>
      <div v-else class="pm-wrap">
        <table class="pm-table">
          <thead>
            <tr>
              <th scope="col">Kode</th>
              <th scope="col" class="hide-sm">Referral</th>
              <th scope="col">Diskon</th>
              <th scope="col" class="hide-md">Berlaku</th>
              <th scope="col" class="num" title="Semua waktu, untuk batas pemakaian">Terpakai</th>
              <th scope="col" class="num hide-sm">Pendapatan</th>
              <th scope="col">Status</th>
              <th scope="col"><span class="sr-only">Aksi</span></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="c in codes" :key="c.id" class="pm-row" @click="openCode(c)">
              <td>
                <button type="button" class="text-left" @click.stop="openCode(c)">
                  <span class="block font-700 money">{{ c.code }}</span>
                  <span class="block text-[12.5px] text-muted">{{ c.name }}</span>
                </button>
              </td>
              <td class="hide-sm">{{ refName(c.referrerId) }}</td>
              <td>
                <span class="block money">{{ discount(c) }}</span>
                <span class="block text-[12.5px] text-muted">{{ scope(c) }}</span>
              </td>
              <td class="hide-md text-[13px]">{{ validity(c) }}</td>
              <td class="num money">
                {{ c.stats.paidUses }}<template v-if="c.maxUses != null"> / {{ c.maxUses }}</template>
                <span v-if="c.stats.holding" class="block text-[12px] text-muted">+{{ c.stats.holding }} terbuka</span>
              </td>
              <td class="num money hide-sm">
                {{ rp(codeNums(c.id).revenue) }}
                <span class="block text-[12px] text-muted">{{ codeNums(c.id).paidUses }}× dibayar</span>
              </td>
              <td><span class="pm-pill" :class="STATUS[status(c)][1]">{{ STATUS[status(c)][0] }}</span></td>
              <td class="whitespace-nowrap text-right" @click.stop>
                <button type="button" role="switch" class="pm-switch" :class="{ on: c.active }" :aria-checked="c.active" :aria-label="`${c.code} aktif`" @click="toggleActive(c)"><span /></button>
                <button type="button" class="pm-icon" title="Salin link" aria-label="Salin link" @click="copyLink(c)"><i class="i-lucide-link text-[15px]" /></button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>

    <!-- REFERRERS -->
    <template v-else>
      <div v-if="!referrers.length" class="pm-empty">
        <i class="i-lucide-users text-[22px]" aria-hidden="true" />
        <span>Belum ada referral. Tambahkan orang atau komunitas, lalu buat kode untuk mereka.</span>
        <CoreButton variant="ghost" @click="openRef(null)">Tambah referral</CoreButton>
      </div>
      <div v-else class="pm-wrap">
        <table class="pm-table">
          <thead>
            <tr>
              <th scope="col">Nama</th>
              <th scope="col" class="num hide-sm">Kode</th>
              <th scope="col" class="num">Akun baru</th>
              <th scope="col" class="num">Akun lama</th>
              <th scope="col" class="num">Pembeli</th>
              <th scope="col" class="num hide-sm">Pemakaian</th>
              <th scope="col" class="num hide-md">Pendapatan</th>
              <th scope="col" class="num">Komisi</th>
              <th scope="col" class="num">Belum ditransfer</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="r in referrers" :key="r.id" class="pm-row" @click="openRef(r)">
              <td>
                <button type="button" class="text-left" @click.stop="openRef(r)">
                  <span class="block font-700">{{ r.name }}</span>
                  <span class="block text-[12.5px] text-muted truncate max-w-[220px]">{{ r.email || r.phone || Object.values(r.socials)[0] || '' }}</span>
                </button>
              </td>
              <td class="num money hide-sm">{{ r.stats.codes }}</td>
              <td class="num money">{{ refNums(r.id).newAccounts }}</td>
              <td class="num money">{{ refNums(r.id).signups - refNums(r.id).newAccounts }}</td>
              <td class="num money">{{ refNums(r.id).buyers }}</td>
              <td class="num money hide-sm">{{ refNums(r.id).paidUses }}</td>
              <td class="num money hide-md">{{ rp(refNums(r.id).revenue) }}</td>
              <td class="num money">
                {{ rp(refNums(r.id).commission) }}
                <span class="block text-[12px] text-muted">{{ r.commissionPercent == null ? 'belum diatur' : `${r.commissionPercent}%` }}</span>
              </td>
              <td class="num money" :class="{ 'text-warn-fg font-700': owed(r.id) > 0 }">{{ owed(r.id) > 0 ? rp(owed(r.id)) : refNums(r.id).commission > 0 ? 'Lunas' : '–' }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="text-[12.5px] text-muted">Angka untuk {{ periodLabel }}. Akun baru: dibuat paling lama 24 jam sebelum datang lewat kode. Komisi dihitung dari yang dibayar pembeli dengan kode partner, dengan persen yang berlaku saat pembelian.</p>
    </template>

    <!-- code drawer -->
    <CoreDialog v-model:open="codeOpen" :title="editingCode ? editingCode.code : 'Kode baru'" :width="560">
      <template v-if="editingCode">
        <p class="pm-cap">{{ periodLabel }}</p>
        <div class="pm-stats">
          <div><dt>Pemakaian</dt><dd>{{ codeNums(editingCode.id).paidUses }}</dd></div>
          <div><dt>Pembeli</dt><dd>{{ codeNums(editingCode.id).buyers }}</dd></div>
          <div><dt>Pendapatan</dt><dd>{{ rp(codeNums(editingCode.id).revenue) }}</dd></div>
          <div><dt>Diskon</dt><dd>{{ rp(codeNums(editingCode.id).discountGiven) }}</dd></div>
        </div>
      </template>
      <AdminPromoCodeForm :code="editingCode" :referrers="referrers" :preset-referrer="presetReferrer" @saved="codeSaved" @cancel="codeOpen = false" />
      <div v-if="editingCode" class="flex flex-wrap gap-2 mt-6 pt-4 border-t border-sand-line">
        <CoreButton variant="ghost" @click="copyLink(editingCode)"><i class="i-lucide-link text-[14px]" aria-hidden="true" /> Salin link</CoreButton>
        <CoreButton v-if="!editingCode.stats.locked" variant="danger" @click="removeCode(editingCode)">Hapus kode</CoreButton>
      </div>
    </CoreDialog>

    <!-- referrer drawer -->
    <CoreDialog v-model:open="refOpen" :title="editingRef ? editingRef.name : 'Referral baru'" :width="560">
      <template v-if="editingRef">
        <p class="pm-cap">{{ periodLabel }}</p>
        <div class="pm-stats">
          <div><dt>Akun baru</dt><dd>{{ refNums(editingRef.id).newAccounts }}</dd></div>
          <div><dt>Akun lama</dt><dd>{{ refNums(editingRef.id).signups - refNums(editingRef.id).newAccounts }}</dd></div>
          <div><dt>Pembeli</dt><dd>{{ refNums(editingRef.id).buyers }}</dd></div>
          <div><dt>Pendapatan</dt><dd>{{ rp(refNums(editingRef.id).revenue) }}</dd></div>
        </div>
        <div v-if="Object.keys(editingRef.socials).length" class="flex flex-wrap gap-2 mb-4">
          <a v-for="(h, k) in editingRef.socials" :key="k" :href="SOCIAL_URL[k]?.(h!)" target="_blank" rel="noopener" class="pm-social">{{ k }}: {{ h }}</a>
        </div>
        <div class="flex items-center justify-between mb-2">
          <h3 class="font-700 text-[15px]">Kode milik {{ editingRef.name }}</h3>
          <CoreButton variant="ghost" @click="openCode(null, editingRef.id)">+ Kode baru</CoreButton>
        </div>
        <ul v-if="refCodes.length" class="flex flex-col gap-2 mb-6">
          <li v-for="c in refCodes" :key="c.id">
            <button type="button" class="pm-code" @click="openCode(c)">
              <span class="font-700 money">{{ c.code }}</span>
              <span class="text-[13px] text-muted">{{ discount(c) }} · {{ c.stats.paidUses }} pemakaian</span>
              <span class="pm-pill ml-auto" :class="STATUS[status(c)][1]">{{ STATUS[status(c)][0] }}</span>
            </button>
          </li>
        </ul>
        <p v-else class="text-[14px] text-muted mb-6">Belum ada kode.</p>
        <AdminPromoLedger :referrer="editingRef" class="mb-6" @changed="ledgerChanged" />
        <h3 class="font-700 text-[15px] mb-3">Data referral</h3>
      </template>
      <AdminPromoReferrerForm :referrer="editingRef" @saved="refSaved" @cancel="refOpen = false" />
      <div v-if="editingRef && !refCodes.length" class="mt-6 pt-4 border-t border-sand-line">
        <CoreButton variant="danger" @click="removeRef(editingRef)">Hapus referral</CoreButton>
      </div>
    </CoreDialog>
  </div>
</template>

<style scoped>
.pm-month { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 14px; }
.pm-select { min-height: 40px; padding-right: 32px; min-width: 170px; }
.pm-warn { font-size: 13.5px; color: var(--warn-fg); background: var(--warn-bg); border-radius: 10px; padding: 10px 12px; }
.pm-sum { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 10px; }
.pm-sum > div { background: #fff; border: 1px solid var(--sand-line-2); border-radius: 14px; padding: 12px 14px; display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.pm-sum dt { font-size: 11.5px; font-weight: 800; letter-spacing: .06em; text-transform: uppercase; color: var(--muted); }
.pm-sum dd { font-family: var(--font-display, inherit); font-size: 22px; font-weight: 800; font-variant-numeric: tabular-nums; }
.pm-sum span { font-size: 12.5px; color: var(--ink-2); }
.pm-cap { font-size: 12px; font-weight: 800; letter-spacing: .06em; text-transform: uppercase; color: var(--muted); margin-bottom: 6px; }
.pm-seg { display: inline-flex; padding: 3px; background: #F1ECDF; border-radius: 999px; }
.pm-seg button { min-height: 38px; padding: 0 16px; border-radius: 999px; font-size: 14px; font-weight: 600; color: var(--ink-2); }
.pm-seg button b { margin-left: 4px; font-weight: 800; color: var(--muted); }
.pm-seg button.on { background: #fff; color: var(--ink); box-shadow: 0 1px 3px rgba(16, 38, 43, .15); }
.pm-empty { display: flex; flex-direction: column; align-items: center; gap: 8px; padding: 36px 16px; color: var(--ink-2); background: #fff; border: 1px dashed var(--sand-line-3); border-radius: 14px; font-size: 14px; text-align: center; }
.pm-wrap { background: #fff; border: 1px solid var(--sand-line-2); border-radius: 14px; overflow-x: auto; }
.pm-table { width: 100%; border-collapse: collapse; font-size: 14px; }
.pm-table th { background: #FCFBF7; border-bottom: 1px solid var(--sand-line-2); text-align: left; padding: 10px 12px; font-size: 12px; font-weight: 800; letter-spacing: .06em; text-transform: uppercase; color: var(--muted); white-space: nowrap; }
.pm-table td { padding: 11px 12px; border-bottom: 1px solid var(--sand-line); vertical-align: middle; }
.pm-table tr:last-child td { border-bottom: 0; }
.pm-table .num { text-align: right; }
.pm-row { cursor: pointer; transition: background .12s; }
.pm-row:hover { background: #FCFBF7; }
.pm-pill { display: inline-flex; padding: 3px 9px; border-radius: 999px; font-size: 12px; font-weight: 700; white-space: nowrap; }
.pm-switch { position: relative; display: inline-flex; vertical-align: middle; width: 40px; height: 24px; border-radius: 999px; background: #D9D2C1; transition: background .15s; }
.pm-switch span { position: absolute; top: 3px; left: 3px; width: 18px; height: 18px; border-radius: 999px; background: #fff; box-shadow: 0 1px 2px rgba(0, 0, 0, .25); transition: translate .15s; }
.pm-switch.on { background: #0E6E76; }
.pm-switch.on span { translate: 16px 0; }
.pm-icon { display: inline-flex; vertical-align: middle; align-items: center; justify-content: center; width: 34px; height: 34px; margin-left: 4px; border-radius: 999px; color: var(--muted); }
.pm-icon:hover { background: #F1ECDF; color: var(--ink); }
.pm-stats { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; margin-bottom: 20px; }
.pm-stats > div { padding: 10px 12px; background: #fff; border: 1px solid var(--sand-line-2); border-radius: 12px; }
.pm-stats dt { font-size: 11.5px; font-weight: 800; letter-spacing: .06em; text-transform: uppercase; color: var(--muted); }
.pm-stats dd { margin-top: 2px; font-size: 17px; font-weight: 700; font-variant-numeric: tabular-nums; }
.pm-code { display: flex; align-items: center; gap: 10px; width: 100%; padding: 10px 12px; background: #fff; border: 1px solid var(--sand-line-2); border-radius: 12px; text-align: left; }
.pm-code:hover { border-color: var(--teal-600); }
.pm-social { display: inline-flex; padding: 4px 10px; border-radius: 999px; background: #fff; border: 1px solid var(--sand-line-2); font-size: 13px; text-transform: none; }
.pm-social:hover { border-color: var(--teal-600); }
@media (max-width: 900px) { .pm-table .hide-md { display: none; } }
@media (max-width: 640px) { .pm-table .hide-sm { display: none; } .pm-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (prefers-reduced-motion: reduce) { .pm-switch, .pm-switch span { transition: none; } }
</style>
