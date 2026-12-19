<script setup lang="ts">
import { SOCIALS, validateReferrerInput, type Referrer, type ReferrerInput } from '#shared/utils/promo'

/** A referral partner: who they are and how to reach them. Their codes are listed by the page. */
const props = defineProps<{ referrer: Referrer | null }>()
const emit = defineEmits<{ saved: [Referrer]; cancel: [] }>()
const { apiFetch } = useApi()
const { flash } = useToast()

const LABELS: Record<(typeof SOCIALS)[number], string> = { instagram: 'Instagram', tiktok: 'TikTok', x: 'X', threads: 'Threads', youtube: 'YouTube' }
const fromReferrer = (r: Referrer | null): ReferrerInput & { socials: Record<string, string> } => ({
  name: r?.name || '', email: r?.email || '', phone: r?.phone || '', note: r?.note || '', commissionPercent: r?.commissionPercent ?? null,
  socials: Object.fromEntries(SOCIALS.map((k) => [k, r?.socials?.[k] || ''])),
})
const f = ref(fromReferrer(props.referrer))
watch(() => props.referrer, (r) => { f.value = fromReferrer(r); errors.value = {} })

const errors = ref<Record<string, string>>({})
const saving = ref(false)
async function save() {
  if ((f.value.commissionPercent as unknown) === '') f.value.commissionPercent = null
  errors.value = validateReferrerInput(f.value)
  if (Object.keys(errors.value).length) return
  saving.value = true
  try {
    const saved = props.referrer
      ? await apiFetch<Referrer>(`/api/admin/promo/referrers/${props.referrer.id}`, { method: 'PUT', body: f.value })
      : await apiFetch<Referrer>('/api/admin/promo/referrers', { method: 'POST', body: f.value })
    flash(props.referrer ? 'Referral disimpan' : 'Referral dibuat')
    emit('saved', saved)
  } catch (e) {
    const d = (e as { data?: { message?: string; data?: { errors?: Record<string, string> } } }).data
    if (d?.data?.errors) errors.value = d.data.errors
    flash(d?.message || 'Gagal menyimpan referral')
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <form class="flex flex-col gap-4" @submit.prevent="save">
    <label class="rf-field">
      <span class="rf-label">Nama</span>
      <input v-model="f.name" class="field" maxlength="80" placeholder="Orang, komunitas, atau kreator" :class="{ 'border-warn-fg': errors.name }">
      <span v-if="errors.name" class="rf-err">{{ errors.name }}</span>
    </label>
    <div class="grid sm:grid-cols-2 gap-4">
      <label class="rf-field">
        <span class="rf-label">Email (opsional)</span>
        <input v-model="f.email" type="email" class="field" :class="{ 'border-warn-fg': errors.email }">
        <span class="rf-hint">Dipakai juga agar mereka tidak bisa memakai kodenya sendiri.</span>
        <span v-if="errors.email" class="rf-err">{{ errors.email }}</span>
      </label>
      <label class="rf-field">
        <span class="rf-label">WhatsApp / telepon (opsional)</span>
        <input v-model="f.phone" type="tel" class="field" maxlength="30">
        <span v-if="errors.phone" class="rf-err">{{ errors.phone }}</span>
      </label>
    </div>
    <fieldset class="rf-field">
      <legend class="rf-label">Media sosial (opsional, tanpa @)</legend>
      <div class="grid sm:grid-cols-2 gap-3">
        <label v-for="k in SOCIALS" :key="k" class="rf-social">
          <span class="text-[13px] text-ink-2 w-[78px] shrink-0">{{ LABELS[k] }}</span>
          <input v-model="f.socials[k]" class="field flex-1 min-w-0" maxlength="60" :aria-label="LABELS[k]">
        </label>
      </div>
      <span v-if="errors.socials" class="rf-err">{{ errors.socials }}</span>
    </fieldset>
    <label class="rf-field">
      <span class="rf-label">Komisi (opsional)</span>
      <span class="rf-pct">
        <input v-model.number="f.commissionPercent" type="number" inputmode="decimal" min="0" max="100" step="0.5" class="field" :class="{ 'border-warn-fg': errors.commissionPercent }">
        <span aria-hidden="true">%</span>
      </span>
      <span class="rf-hint">Dari yang dibayar pembeli dengan kode mereka. Mengubahnya tidak mengubah komisi pembelian yang sudah terjadi.</span>
      <span v-if="errors.commissionPercent" class="rf-err">{{ errors.commissionPercent }}</span>
    </label>
    <label class="rf-field">
      <span class="rf-label">Catatan (opsional)</span>
      <textarea v-model="f.note" class="field min-h-[80px]" maxlength="500" placeholder="Contoh: transfer tiap tanggal 5 ke BCA" />
    </label>
    <div class="flex gap-2 justify-end pt-1">
      <CoreButton variant="ghost" @click="emit('cancel')">Batal</CoreButton>
      <CoreButton type="submit" :disabled="saving">{{ saving ? 'Menyimpan…' : referrer ? 'Simpan' : 'Tambah referral' }}</CoreButton>
    </div>
  </form>
</template>

<style scoped>
.rf-field { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.rf-label { font-size: 13px; font-weight: 700; color: var(--ink-2); }
.rf-hint { font-size: 12.5px; color: var(--muted); }
.rf-err { font-size: 13px; color: var(--warn-fg); }
.rf-social { display: flex; align-items: center; gap: 8px; }
.rf-pct { display: flex; align-items: center; gap: 8px; max-width: 160px; }
.rf-pct span { font-weight: 700; color: var(--ink-2); }
</style>
