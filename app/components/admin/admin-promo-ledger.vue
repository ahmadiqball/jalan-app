<script setup lang="ts">
import { monthLabel, validatePayoutInput, wibMonth, type LedgerMonth, type Payout, type PayoutInput, type Referrer } from '#shared/utils/promo'
import { rp } from '~/utils/format'

/**
 * One referral partner, month by month: what their codes earned, the commission,
 * what has been transferred and what's still owed. Transfers are recorded by hand
 * after sending the money (Kelana doesn't send it).
 */
const props = defineProps<{ referrer: Referrer }>()
const emit = defineEmits<{ changed: [] }>()
const { apiFetch } = useApi()
const { flash } = useToast()
const { confirm } = useConfirm()

const months = ref<LedgerMonth[]>([])
const payouts = ref<Payout[]>([])
const loading = ref(true)
const failed = ref(false)
async function load() {
  failed.value = false
  try {
    const r = await apiFetch<{ months: LedgerMonth[]; payouts: Payout[] }>(`/api/admin/promo/referrers/${props.referrer.id}/ledger`)
    months.value = r.months
    payouts.value = r.payouts
  } catch {
    failed.value = true
  } finally {
    loading.value = false
  }
}
watch(() => props.referrer.id, load, { immediate: true })

const owed = (m: LedgerMonth) => m.commission - m.paidOut
const totals = computed(() => months.value.reduce((t, m) => ({ commission: t.commission + m.commission, paidOut: t.paidOut + m.paidOut }), { commission: 0, paidOut: 0 }))
const byMonth = (month: string) => payouts.value.filter((p) => p.month === month)
const fmtDay = (d: string) => new Date(d + 'T00:00:00Z').toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })

/* ---- record a transfer ---- */
const today = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10)
const blank = (month = wibMonth(), amount = 0): PayoutInput => ({ month, amount, paidOn: today(), method: '', reference: '', note: '' })
const formOpen = ref(false)
const f = ref<PayoutInput>(blank())
const monthInput = computed({ get: () => f.value.month.slice(0, 7), set: (v: string) => { f.value.month = v ? `${v}-01` : '' } })
const errors = ref<Record<string, string>>({})
const saving = ref(false)
function startTransfer(m?: LedgerMonth) {
  f.value = m ? blank(m.month, Math.max(owed(m), 0)) : blank()
  errors.value = {}
  formOpen.value = true
}
async function save() {
  f.value.amount = Math.round(Number(f.value.amount) || 0)
  errors.value = validatePayoutInput(f.value)
  if (Object.keys(errors.value).length) return
  saving.value = true
  try {
    await apiFetch(`/api/admin/promo/referrers/${props.referrer.id}/payouts`, { method: 'POST', body: f.value })
    flash('Transfer dicatat')
    formOpen.value = false
    await load()
    emit('changed')
  } catch (e) {
    const d = (e as { data?: { message?: string; data?: { errors?: Record<string, string> } } }).data
    if (d?.data?.errors) errors.value = d.data.errors
    flash(d?.message || 'Gagal mencatat transfer')
  } finally {
    saving.value = false
  }
}
async function remove(p: Payout) {
  const ok = await confirm({ title: 'Hapus catatan transfer?', message: `${rp(p.amount)} untuk ${monthLabel(p.month)}, dikirim ${fmtDay(p.paidOn)}. Uangnya tidak ditarik kembali; hanya catatannya yang dihapus.`, confirmLabel: 'Hapus catatan', danger: true })
  if (!ok) return
  try {
    await apiFetch(`/api/admin/promo/referrers/${props.referrer.id}/payouts/${p.id}`, { method: 'DELETE' })
    flash('Catatan transfer dihapus')
    await load()
    emit('changed')
  } catch (e) {
    flash((e as { data?: { message?: string } }).data?.message || 'Gagal menghapus')
  }
}
</script>

<template>
  <section class="flex flex-col gap-3">
    <div class="flex items-center justify-between gap-2">
      <h3 class="font-700 text-[15px]">Komisi per bulan</h3>
      <CoreButton variant="ghost" @click="startTransfer()">+ Catat transfer</CoreButton>
    </div>
    <p v-if="referrer.commissionPercent == null" class="ldg-note">Komisi belum diatur. Isi “Komisi” di data referral di bawah agar komisi terhitung.</p>
    <p v-else class="text-[13px] text-muted -mt-1">{{ referrer.commissionPercent }}% dari yang dibayar pembeli dengan kode {{ referrer.name }}. Bulan dihitung dari tanggal pembayaran (WIB).</p>

    <form v-if="formOpen" class="ldg-form" @submit.prevent="save">
      <div class="grid grid-cols-2 gap-3">
        <label class="ldg-field">
          <span class="ldg-label">Untuk bulan</span>
          <input v-model="monthInput" type="month" class="field" :class="{ 'border-warn-fg': errors.month }">
          <span v-if="errors.month" class="ldg-err">{{ errors.month }}</span>
        </label>
        <label class="ldg-field">
          <span class="ldg-label">Jumlah (Rp)</span>
          <input v-model.number="f.amount" type="number" inputmode="numeric" min="1" step="1" class="field money" :class="{ 'border-warn-fg': errors.amount }">
          <span v-if="errors.amount" class="ldg-err">{{ errors.amount }}</span>
        </label>
        <label class="ldg-field">
          <span class="ldg-label">Tanggal transfer</span>
          <input v-model="f.paidOn" type="date" class="field" :class="{ 'border-warn-fg': errors.paidOn }">
          <span v-if="errors.paidOn" class="ldg-err">{{ errors.paidOn }}</span>
        </label>
        <label class="ldg-field">
          <span class="ldg-label">Lewat (opsional)</span>
          <input v-model="f.method" class="field" maxlength="60" placeholder="BCA, GoPay…">
        </label>
      </div>
      <label class="ldg-field">
        <span class="ldg-label">No. referensi (opsional)</span>
        <input v-model="f.reference" class="field" maxlength="120">
      </label>
      <label class="ldg-field">
        <span class="ldg-label">Catatan (opsional)</span>
        <input v-model="f.note" class="field" maxlength="300">
      </label>
      <div class="flex gap-2 justify-end">
        <CoreButton variant="ghost" @click="formOpen = false">Batal</CoreButton>
        <CoreButton type="submit" :disabled="saving">{{ saving ? 'Menyimpan…' : 'Simpan transfer' }}</CoreButton>
      </div>
    </form>

    <SkeletonRows v-if="loading" :count="3" />
    <p v-else-if="failed" class="ldg-note">Rincian belum bisa dimuat. Pastikan migrasi 0014 sudah dijalankan. <button type="button" class="underline" @click="load">Coba lagi</button></p>
    <p v-else-if="!months.length" class="text-[14px] text-muted">Belum ada pembayaran lewat kode {{ referrer.name }}.</p>
    <div v-else class="ldg-wrap">
      <table class="ldg-table">
        <thead>
          <tr>
            <th scope="col">Bulan</th>
            <th scope="col" class="num">Komisi</th>
            <th scope="col" class="num">Ditransfer</th>
            <th scope="col" class="num">Sisa</th>
          </tr>
        </thead>
        <tbody>
          <template v-for="m in months" :key="m.month">
            <tr>
              <th scope="row">
                {{ monthLabel(m.month) }}
                <span class="ldg-sub">{{ m.paidUses }}× dibayar · {{ rp(m.revenue) }}</span>
              </th>
              <td class="num money">{{ rp(m.commission) }}</td>
              <td class="num money">{{ rp(m.paidOut) }}</td>
              <td class="num money">
                <button v-if="owed(m) > 0" type="button" class="ldg-owed" :aria-label="`Catat transfer ${monthLabel(m.month)}: sisa ${rp(owed(m))}`" :title="`Catat transfer ${monthLabel(m.month)}`" @click="startTransfer(m)">{{ rp(owed(m)) }}</button>
                <span v-else-if="owed(m) < 0" class="ldg-over" title="Ditransfer lebih dari komisinya">+{{ rp(-owed(m)) }}</span>
                <span v-else-if="m.commission > 0" class="ldg-done"><i class="i-lucide-check text-[13px]" aria-hidden="true" /> Lunas</span>
                <span v-else class="text-muted">–</span>
              </td>
            </tr>
            <tr v-for="p in byMonth(m.month)" :key="p.id" class="ldg-pay">
              <td colspan="3">
                <i class="i-lucide-arrow-up-right text-[13px]" aria-hidden="true" />
                {{ rp(p.amount) }} · {{ fmtDay(p.paidOn) }}<template v-if="p.method"> · {{ p.method }}</template><template v-if="p.reference"> · {{ p.reference }}</template><template v-if="p.note"> · {{ p.note }}</template>
              </td>
              <td class="num"><button type="button" class="ldg-x" aria-label="Hapus catatan transfer" @click="remove(p)"><i class="i-lucide-trash-2 text-[14px]" /></button></td>
            </tr>
          </template>
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">Total</th>
            <td class="num money">{{ rp(totals.commission) }}</td>
            <td class="num money">{{ rp(totals.paidOut) }}</td>
            <td class="num money font-800">{{ rp(totals.commission - totals.paidOut) }}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  </section>
</template>

<style scoped>
.ldg-note { font-size: 13.5px; color: var(--warn-fg); background: var(--warn-bg); border-radius: 10px; padding: 10px 12px; }
.ldg-form { display: flex; flex-direction: column; gap: 12px; padding: 14px; background: #FCFBF7; border: 1px solid var(--sand-line-2); border-radius: 12px; }
.ldg-field { display: flex; flex-direction: column; gap: 5px; min-width: 0; }
.ldg-label { font-size: 12.5px; font-weight: 700; color: var(--ink-2); }
.ldg-err { font-size: 12.5px; color: var(--warn-fg); }
.ldg-wrap { border: 1px solid var(--sand-line-2); border-radius: 12px; overflow-x: auto; background: #fff; }
.ldg-table { width: 100%; border-collapse: collapse; font-size: 13.5px; }
.ldg-table thead th { background: #FCFBF7; text-align: left; padding: 8px 10px; font-size: 11.5px; font-weight: 800; letter-spacing: .05em; text-transform: uppercase; color: var(--muted); white-space: nowrap; border-bottom: 1px solid var(--sand-line-2); }
.ldg-table tbody th, .ldg-table td { padding: 9px 10px; border-bottom: 1px solid var(--sand-line); text-align: left; font-weight: 600; white-space: nowrap; }
.ldg-table .num { text-align: right; }
.ldg-table tfoot th, .ldg-table tfoot td { padding: 10px; font-weight: 700; text-align: left; background: #FCFBF7; }
.ldg-table tfoot .num { text-align: right; }
.ldg-sub { display: block; font-size: 12px; font-weight: 500; color: var(--muted); }
.ldg-pay td { padding-top: 4px; padding-bottom: 6px; font-size: 12.5px; font-weight: 500; color: var(--ink-2); white-space: normal; }
.ldg-pay td:first-child { padding-left: 22px; }
.ldg-owed { font-weight: 800; color: var(--warn-fg); text-decoration: underline; text-underline-offset: 3px; }
.ldg-over { color: #28507A; font-weight: 700; }
.ldg-done { display: inline-flex; align-items: center; gap: 3px; color: var(--teal-700, #0E6E76); font-weight: 700; }
.ldg-x { display: inline-grid; place-items: center; width: 30px; height: 30px; border-radius: 8px; color: var(--muted); }
.ldg-x:hover { background: var(--warn-bg); color: var(--warn-fg); }
.ldg-x:focus-visible, .ldg-owed:focus-visible { outline: 2px solid #0E6E76; outline-offset: 2px; }
</style>
