<script setup lang="ts">
import { PLAN_LIST, type BillingPeriod, type PlanId } from '#shared/utils/plans'
import { generateCode, normalizeCode, validateCodeInput, wibDay, wibLastDay, type PromoCode, type PromoCodeInput, type PromoCodeStats, type Referrer } from '#shared/utils/promo'

/**
 * One promo code in the admin drawer. Once anyone used the code (an order or a
 * sign-up), its code, discount, cap and referrer are locked: the database refuses
 * changes, so the fields say so instead of failing on save.
 */
const props = defineProps<{ code: (PromoCode & { stats?: PromoCodeStats }) | null; referrers: Referrer[]; presetReferrer?: string | null }>()
const emit = defineEmits<{ saved: [PromoCode]; cancel: [] }>()
const { apiFetch } = useApi()
const { flash } = useToast()

const PERIODS: [BillingPeriod, string][] = [['1m', '1 bulan'], ['3m', '3 bulan'], ['12m', '1 tahun']]
const locked = computed(() => !!props.code?.stats?.locked)

function fromCode(c: PromoCode | null): PromoCodeInput {
  if (!c) return { code: generateCode(), name: '', referrerId: props.presetReferrer || null, discountType: 'percent', discountValue: 10, maxDiscount: null, plans: null, periods: null, startDate: null, endDate: null, maxUses: null, maxUsesPerUser: 1, newUsersOnly: false, active: true }
  return {
    code: c.code, name: c.name, referrerId: c.referrerId, discountType: c.discountType, discountValue: c.discountValue, maxDiscount: c.maxDiscount,
    plans: c.plans, periods: c.periods, startDate: c.startsAt ? wibDay(c.startsAt) : null, endDate: c.endsAt ? wibLastDay(c.endsAt) : null,
    maxUses: c.maxUses, maxUsesPerUser: c.maxUsesPerUser, newUsersOnly: c.newUsersOnly, active: c.active,
  }
}
const f = ref<PromoCodeInput>(fromCode(props.code))
watch(() => props.code, (c) => { f.value = fromCode(c); errors.value = {} })

const referrerOptions = computed(() => [{ value: 'none', label: 'Tanpa referral (promo biasa)' }, ...props.referrers.map((r) => ({ value: r.id, label: r.name }))])
const allPlans = computed({ get: () => !f.value.plans, set: (v: boolean) => { f.value.plans = v ? null : PLAN_LIST.map((p) => p.id) } })
const allPeriods = computed({ get: () => !f.value.periods, set: (v: boolean) => { f.value.periods = v ? null : PERIODS.map((p) => p[0]) } })
function toggle<T extends string>(list: T[] | null, v: T): T[] {
  const cur = list ?? []
  return cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v]
}
/** Blank number fields mean "no limit". */
const num = (v: unknown) => (v === '' || v == null || Number.isNaN(Number(v)) ? null : Number(v))
const perUserText = computed({ get: () => f.value.maxUsesPerUser ?? '', set: (v) => { f.value.maxUsesPerUser = num(v) } })
const maxUsesText = computed({ get: () => f.value.maxUses ?? '', set: (v) => { f.value.maxUses = num(v) } })
const deep = computed(() => (f.value.discountType === 'percent' && f.value.discountValue >= 50) || (f.value.discountType === 'amount' && f.value.discountValue >= 20000))

const errors = ref<Record<string, string>>({})
const saving = ref(false)
async function save() {
  const input: PromoCodeInput = { ...f.value, code: normalizeCode(f.value.code), maxDiscount: f.value.discountType === 'percent' ? f.value.maxDiscount || null : null }
  errors.value = validateCodeInput(input)
  if (Object.keys(errors.value).length) return
  saving.value = true
  try {
    const saved = props.code
      ? await apiFetch<PromoCode>(`/api/admin/promo/codes/${props.code.id}`, { method: 'PUT', body: input })
      : await apiFetch<PromoCode>('/api/admin/promo/codes', { method: 'POST', body: input })
    flash(props.code ? 'Kode disimpan' : 'Kode dibuat')
    emit('saved', saved)
  } catch (e) {
    const d = (e as { data?: { message?: string; data?: { errors?: Record<string, string> } } }).data
    if (d?.data?.errors) errors.value = d.data.errors
    flash(d?.message || 'Gagal menyimpan kode')
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <form class="flex flex-col gap-5" @submit.prevent="save">
    <p v-if="locked" class="pf-lock" role="note">
      <i class="i-lucide-lock text-[16px] shrink-0 mt-[1px]" aria-hidden="true" />
      <span>Sudah dipakai — kode, diskon, batas diskon dan referral tidak bisa diubah. Buat kode baru untuk penawaran lain.</span>
    </p>

    <label class="pf-field">
      <span class="pf-label">Nama (hanya untuk tim)</span>
      <input v-model="f.name" class="field" maxlength="80" placeholder="Contoh: Early access Desember" :class="{ 'border-warn-fg': errors.name }">
      <span v-if="errors.name" class="pf-err">{{ errors.name }}</span>
    </label>

    <div class="pf-field">
      <label class="pf-label" for="pf-code">Kode</label>
      <div class="flex gap-2">
        <input id="pf-code" v-model="f.code" class="field money uppercase flex-1" maxlength="30" :disabled="locked" :class="{ 'border-warn-fg': errors.code }" @blur="f.code = normalizeCode(f.code)">
        <CoreButton variant="ghost" :disabled="locked" @click="f.code = generateCode()"><i class="i-lucide-shuffle text-[14px]" aria-hidden="true" /> Buat otomatis</CoreButton>
      </div>
      <span class="pf-hint">4–24 huruf atau angka. Spasi dan tanda hubung dibuang.</span>
      <span v-if="errors.code" class="pf-err">{{ errors.code }}</span>
    </div>

    <div class="pf-field">
      <span class="pf-label">Referral</span>
      <div v-if="locked" class="field bg-sand-100 text-ink-2">{{ referrerOptions.find((o) => o.value === (f.referrerId || 'none'))?.label }}</div>
      <CoreSelect v-else :model-value="f.referrerId || 'none'" :options="referrerOptions" aria-label="Referral" @update:model-value="f.referrerId = $event === 'none' ? null : $event" />
    </div>

    <fieldset class="pf-field" :disabled="locked">
      <legend class="pf-label">Diskon</legend>
      <div class="flex flex-wrap gap-2 items-start">
        <div class="pf-seg" role="radiogroup" aria-label="Jenis diskon">
          <button type="button" role="radio" :aria-checked="f.discountType === 'percent'" :class="{ on: f.discountType === 'percent' }" @click="f.discountType = 'percent'">Persen</button>
          <button type="button" role="radio" :aria-checked="f.discountType === 'amount'" :class="{ on: f.discountType === 'amount' }" @click="f.discountType = 'amount'; f.maxDiscount = null">Nominal</button>
        </div>
        <label v-if="f.discountType === 'percent'" class="flex items-center gap-2">
          <input v-model.number="f.discountValue" type="number" min="1" max="100" class="field money w-[96px]" aria-label="Persen diskon"><span class="text-[14px] text-ink-2">%</span>
        </label>
        <CoreMoneyInput v-else v-model="f.discountValue" input-class="field money w-[160px]" aria-label="Nominal diskon" />
      </div>
      <span v-if="errors.discountValue" class="pf-err">{{ errors.discountValue }}</span>
      <label v-if="f.discountType === 'percent'" class="pf-field mt-3">
        <span class="pf-label">Batas diskon (opsional)</span>
        <CoreMoneyInput :model-value="f.maxDiscount || 0" input-class="field money w-[160px]" placeholder="Tanpa batas" @update:model-value="f.maxDiscount = $event || null" />
        <span class="pf-hint">Contoh: 20%, tapi paling banyak Rp 25.000.</span>
        <span v-if="errors.maxDiscount" class="pf-err">{{ errors.maxDiscount }}</span>
      </label>
    </fieldset>
    <p class="pf-hint -mt-3">Sisa bayar di bawah Rp 10.000 (tapi tidak gratis) dibulatkan ke Rp 10.000.</p>

    <fieldset class="pf-field">
      <legend class="pf-label">Paket</legend>
      <label class="pf-check"><CoreCheckbox v-model="allPlans" /> Semua paket</label>
      <div v-if="!allPlans" class="flex flex-wrap gap-3">
        <label v-for="p in PLAN_LIST" :key="p.id" class="pf-check"><CoreCheckbox :model-value="!!f.plans?.includes(p.id)" @update:model-value="f.plans = toggle<PlanId>(f.plans, p.id)" /> {{ p.name.replace('Kelana ', '') }}</label>
      </div>
      <span v-if="errors.plans" class="pf-err">{{ errors.plans }}</span>
    </fieldset>
    <fieldset class="pf-field">
      <legend class="pf-label">Periode</legend>
      <label class="pf-check"><CoreCheckbox v-model="allPeriods" /> Semua periode</label>
      <div v-if="!allPeriods" class="flex flex-wrap gap-3">
        <label v-for="[id, label] in PERIODS" :key="id" class="pf-check"><CoreCheckbox :model-value="!!f.periods?.includes(id)" @update:model-value="f.periods = toggle<BillingPeriod>(f.periods, id)" /> {{ label }}</label>
      </div>
      <span v-if="errors.periods" class="pf-err">{{ errors.periods }}</span>
    </fieldset>

    <div class="grid sm:grid-cols-2 gap-4">
      <div class="pf-field">
        <span class="pf-label">Mulai berlaku</span>
        <div class="flex items-center gap-2">
          <CoreDatePicker :model-value="f.startDate || ''" placeholder="Langsung" @update:model-value="f.startDate = $event || null" />
          <button v-if="f.startDate" type="button" class="pf-clear" aria-label="Hapus tanggal mulai" @click="f.startDate = null"><i class="i-lucide-x text-[14px]" /></button>
        </div>
        <span class="pf-hint">Dari 00.00 WIB.</span>
      </div>
      <div class="pf-field">
        <span class="pf-label">Berlaku sampai</span>
        <div class="flex items-center gap-2">
          <CoreDatePicker :model-value="f.endDate || ''" placeholder="Tanpa batas" @update:model-value="f.endDate = $event || null" />
          <button v-if="f.endDate" type="button" class="pf-clear" aria-label="Hapus tanggal akhir" @click="f.endDate = null"><i class="i-lucide-x text-[14px]" /></button>
        </div>
        <span class="pf-hint">Sampai 23.59 WIB hari itu.</span>
        <span v-if="errors.endDate" class="pf-err">{{ errors.endDate }}</span>
      </div>
    </div>

    <div class="grid sm:grid-cols-2 gap-4">
      <label class="pf-field">
        <span class="pf-label">Kuota total</span>
        <input v-model="maxUsesText" type="number" min="1" class="field money" placeholder="Tanpa batas">
        <span class="pf-hint">Untuk semua orang. Pembayaran yang masih terbuka ikut dihitung.</span>
        <span v-if="errors.maxUses" class="pf-err">{{ errors.maxUses }}</span>
      </label>
      <label class="pf-field">
        <span class="pf-label">Batas per orang</span>
        <input v-model="perUserText" type="number" min="1" class="field money" placeholder="Tanpa batas">
        <span class="pf-hint">Kosong = tanpa batas. Kode yang membuat paket gratis tetap sekali per orang.</span>
        <span v-if="errors.maxUsesPerUser" class="pf-err">{{ errors.maxUsesPerUser }}</span>
      </label>
    </div>

    <label class="pf-check items-start">
      <CoreCheckbox v-model="f.newUsersOnly" />
      <span><span class="font-600">Khusus pengguna baru</span><br><span class="pf-hint">Hanya untuk yang belum pernah punya paket. Bisa dinyalakan atau dimatikan kapan saja.</span></span>
    </label>
    <label v-if="!code" class="pf-check"><CoreCheckbox v-model="f.active" /> Langsung aktif</label>

    <p v-if="deep" class="pf-tip" role="note">
      <i class="i-lucide-lightbulb text-[16px] shrink-0 mt-[1px]" aria-hidden="true" />
      <span>Diskon besar: sebaiknya pakai kode otomatis, isi kuota total, dan batasi ke paket 1 bulan.</span>
    </p>

    <div class="flex gap-2 justify-end pt-2">
      <CoreButton variant="ghost" @click="emit('cancel')">Batal</CoreButton>
      <CoreButton type="submit" :disabled="saving">{{ saving ? 'Menyimpan…' : code ? 'Simpan kode' : 'Buat kode' }}</CoreButton>
    </div>
  </form>
</template>

<style scoped>
.pf-field { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.pf-label { font-size: 13px; font-weight: 700; color: var(--ink-2); }
.pf-hint { font-size: 12.5px; color: var(--muted); line-height: 1.45; font-weight: 400; }
.pf-err { font-size: 13px; color: var(--warn-fg); }
.pf-check { display: inline-flex; align-items: center; gap: 8px; font-size: 14px; cursor: pointer; min-height: 32px; }
.pf-seg { display: inline-flex; padding: 3px; background: #F1ECDF; border-radius: 999px; }
.pf-seg button { min-height: 36px; padding: 0 14px; border-radius: 999px; font-size: 14px; font-weight: 600; color: var(--ink-2); }
.pf-seg button.on { background: #fff; color: var(--ink); box-shadow: 0 1px 3px rgba(16, 38, 43, .15); }
.pf-clear { display: inline-flex; align-items: center; justify-content: center; width: 32px; height: 32px; border-radius: 999px; color: var(--muted); }
.pf-clear:hover { background: #F1ECDF; color: var(--ink); }
.pf-lock, .pf-tip { display: flex; gap: 10px; padding: 12px 14px; border-radius: 12px; font-size: 14px; color: var(--ink-2); }
.pf-lock { background: #F1ECDF; }
.pf-tip { background: #FFF4D6; }
fieldset:disabled .pf-seg { opacity: .55; }
</style>
