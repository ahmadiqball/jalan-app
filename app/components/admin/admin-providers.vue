<script setup lang="ts">
import type { Provider } from '#shared/utils/providers'
import { formatWa, itemExpired } from '#shared/utils/providers'

/**
 * The "Rental & open trip" tab of the destination editor: every provider in a
 * table, one opens in the drawer (?penyedia=<id>, or ?penyedia=baru).
 */
const props = defineProps<{ destinationId: string; destName: string; destPublished: boolean }>()
/** null = the table isn't in the database yet (migration 0016) */
const providers = defineModel<Provider[] | null>({ required: true })
const { flash } = useToast()
const { confirm } = useConfirm()
const { saveProvider, deleteProvider } = useGuidesAdmin()

const rows = computed(() => (providers.value ?? []).map((p) => {
  const late = p.items.filter((it) => itemExpired(it)).length
  return { p, late, gone: p.items.length > 0 && late === p.items.length }
}))
const FILTERS = [
  ['semua', 'Semua', '', () => true],
  ['rental', 'Rental', 'i-lucide-motorbike', (r: Row) => r.p.kind === 'rental'],
  ['open_trip', 'Open trip', 'i-lucide-ticket', (r: Row) => r.p.kind === 'open_trip'],
  ['lewat', 'Tanggal lewat', 'i-lucide-calendar-x', (r: Row) => r.late > 0],
] as const
type Row = { p: Provider; late: number; gone: boolean }
const filter = ref<(typeof FILTERS)[number][0]>('semua')
const chips = computed(() => FILTERS.map(([k, label, icon, test]) => ({ k, label, icon, n: rows.value.filter(test).length })))
const shown = computed(() => rows.value.filter(FILTERS.find((f) => f[0] === filter.value)![3]))

const fmt = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Jakarta' })
const day = (iso?: string) => (iso ? fmt.format(new Date(iso)) : '')

/* ---- the drawer ---- */
const route = useRoute()
const router = useRouter()
const openKey = computed(() => (typeof route.query.penyedia === 'string' ? route.query.penyedia : ''))
const setOpen = (key: string) => router.replace({ query: { ...route.query, penyedia: key || undefined } })
// a new provider is only a draft until saved, so a half-filled one never reaches the public page
const newDraft = (): Provider => ({ id: 'pv-' + crypto.randomUUID().slice(0, 13), destinationId: props.destinationId, kind: filter.value === 'open_trip' ? 'open_trip' : 'rental', name: '', whatsapp: '', items: [], published: true })
const draft = ref<Provider | null>(null)
watch(openKey, (k) => { draft.value = k === 'baru' && providers.value ? newDraft() : null }, { immediate: true })
const editing = computed<Provider | null>(() => (openKey.value === 'baru' ? draft.value : providers.value?.find((p) => p.id === openKey.value) || null))
// a link to a provider that no longer exists closes quietly
watch([openKey, editing], () => { if (openKey.value && !editing.value) setOpen('') }, { immediate: true })

const form = ref<{ dirty: () => boolean } | null>(null)
const busy = ref(false)
async function requestClose() {
  if (form.value?.dirty() && !(await confirm({ title: 'Buang perubahan?', message: 'Ada isian yang belum disimpan.', confirmLabel: 'Buang', danger: true }))) return
  setOpen('')
}
async function onSave(p: Provider) {
  busy.value = true
  try {
    const saved = await saveProvider(p)
    const list = providers.value ?? []
    providers.value = list.some((x) => x.id === saved.id) ? list.map((x) => (x.id === saved.id ? saved : x)) : [saved, ...list]
    // a new one must not disappear behind the chip that was on
    if (!shown.value.some((r) => r.p.id === saved.id)) filter.value = 'semua'
    flash(`${saved.name} disimpan`)
    setOpen('')
  } catch (e) {
    flash((e as { data?: { statusMessage?: string } })?.data?.statusMessage || 'Gagal menyimpan. Coba lagi.')
  } finally {
    busy.value = false
  }
}
async function onRemove(p: Provider) {
  const ok = await confirm({ title: p.kind === 'rental' ? 'Hapus rental?' : 'Hapus open trip?', message: `"${p.name}" dan semua gambarnya akan hilang dari halaman ${props.destName}.`, confirmLabel: 'Hapus', danger: true })
  if (!ok) return
  try {
    await deleteProvider(p.id)
    providers.value = (providers.value ?? []).filter((x) => x.id !== p.id)
    setOpen('')
    flash(`${p.name} dihapus`)
  } catch {
    flash('Gagal menghapus')
  }
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <div v-if="!providers" class="card border-warn-fg/40 bg-warn-bg p-[14px_18px] flex items-start gap-3" role="note">
      <i class="i-lucide-database text-[20px] text-warn-fg shrink-0 mt-[2px]" aria-hidden="true" />
      <div>
        <h2 class="text-[14px] font-700">Tabel di database belum dibuat</h2>
        <p class="text-[14px] text-ink-2 leading-[1.5] mt-1">Bagian ini bisa dipakai setelah migrasi <b>0016_guide_providers.sql</b> dijalankan. Halaman Kurasi lain tetap jalan seperti biasa.</p>
      </div>
    </div>

    <template v-else>
      <div class="flex items-center justify-between gap-3 flex-wrap">
        <p class="text-[14px] text-ink-2 leading-[1.5] max-w-[520px]">Klik nama untuk mengubah. Yang tayang langsung muncul di tab "Rental &amp; open trip" halaman {{ destName }}.<template v-if="!destPublished"> Destinasi ini masih draf, jadi belum terlihat pengunjung.</template></p>
        <CoreButton variant="primary" class="!min-h-11 !px-4 !py-2 !text-[14px]" @click="setOpen('baru')"><i class="i-lucide-plus text-[16px]" aria-hidden="true" /> Tambah</CoreButton>
      </div>

      <button v-if="!rows.length" type="button" class="border border-dashed border-sand-line3 rounded-card min-h-[120px] flex flex-col items-center justify-center gap-2 text-muted transition-colors hover:border-teal-600 hover:text-teal-700" @click="setOpen('baru')">
        <i class="i-lucide-plus text-[24px]" aria-hidden="true" /> <span class="text-[14px] font-600">Tambah rental atau open trip pertama</span>
      </button>

      <template v-else>
        <div class="flex flex-wrap gap-2" role="group" aria-label="Saring">
          <button v-for="c in chips" :key="c.k" type="button" class="pv-chip" :aria-pressed="filter === c.k" :disabled="!c.n && filter !== c.k" @click="filter = c.k">
            <i v-if="c.icon" :class="c.icon" class="text-[15px]" aria-hidden="true" /> {{ c.label }} ({{ c.n }})
          </button>
        </div>

        <div class="pv-wrap">
          <table v-if="shown.length" class="pv-table">
            <thead>
              <tr><th scope="col">Nama</th><th scope="col" class="hide-sm">Jenis</th><th scope="col" class="hide-sm">WhatsApp</th><th scope="col" class="hide-sm">Gambar</th><th scope="col" class="hide-md">Diunggah</th><th scope="col">Status</th></tr>
            </thead>
            <tbody>
              <tr v-for="r in shown" :key="r.p.id" @click="setOpen(r.p.id)">
                <td>
                  <div class="flex items-center gap-3 min-w-0">
                    <CoreAvatar :name="r.p.name" :photo="r.p.photo" :size="42" class="pv-av" aria-hidden="true" />
                    <div class="min-w-0">
                      <button type="button" class="pv-open" @click.stop="setOpen(r.p.id)">{{ r.p.name }}</button>
                      <div class="pv-sub">{{ r.p.kind === 'rental' ? 'Rental' : 'Open trip' }}, {{ r.p.items.length }} gambar</div>
                    </div>
                  </div>
                </td>
                <td class="hide-sm"><span class="pv-kind" :class="r.p.kind"><i :class="r.p.kind === 'rental' ? 'i-lucide-motorbike' : 'i-lucide-ticket'" class="text-[16px]" aria-hidden="true" />{{ r.p.kind === 'rental' ? 'Rental' : 'Open trip' }}</span></td>
                <td class="hide-sm whitespace-nowrap tabular-nums text-ink-2">{{ formatWa(r.p.whatsapp) }}</td>
                <td class="hide-sm font-700 text-teal-700">{{ r.p.items.length }}</td>
                <td class="hide-md whitespace-nowrap text-ink-2">{{ day(r.p.uploadedAt) }}</td>
                <td>
                  <span v-if="!r.p.published" class="pv-off">Disembunyikan</span>
                  <span v-else-if="r.gone" class="pv-need">Tanggal lewat</span>
                  <span v-else class="flex items-center gap-x-2 gap-y-1 flex-wrap"><span class="pv-live"><i class="i-lucide-check text-[16px] text-teal-600" aria-hidden="true" />Tayang</span><span v-if="r.late" class="pv-need">{{ r.late }} poster lewat</span></span>
                </td>
              </tr>
            </tbody>
          </table>
          <p v-else class="p-8 text-center text-[14px] text-muted">Tidak ada yang cocok.</p>
        </div>
      </template>
    </template>

    <CoreDialog :open="!!editing" side="right" :width="720" :title="openKey === 'baru' ? 'Tambah rental atau open trip' : (editing?.name || '')" @update:open="!$event && requestClose()">
      <AdminProviderForm
        v-if="editing"
        ref="form"
        :key="editing.id"
        :provider="editing"
        :is-new="openKey === 'baru'"
        :busy="busy"
        :dest-name="destName"
        @save="onSave"
        @cancel="requestClose"
        @remove="onRemove(editing)"
      />
    </CoreDialog>
  </div>
</template>

<style scoped>
.pv-chip { display: inline-flex; align-items: center; gap: 6px; min-height: 40px; padding: 0 14px; border-radius: 999px; font-size: 14px; font-weight: 600; background: #fff; border: 1px solid var(--sand-line-2); color: var(--ink-2); transition: border-color .15s; }
.pv-chip:hover:not(:disabled) { border-color: var(--teal-600); }
.pv-chip[aria-pressed='true'] { background: var(--ink); border-color: var(--ink); color: #fff; }
.pv-chip:disabled { opacity: .5; }
.pv-wrap { background: #fff; border: 1px solid var(--sand-line-2); border-radius: 14px; overflow: hidden; }
.pv-table { width: 100%; border-collapse: collapse; font-size: 14px; }
.pv-table th { padding: 12px; text-align: left; font-size: 13px; font-weight: 700; color: #566669; background: #FCFBF7; white-space: nowrap; }
.pv-table td { padding: 10px 12px; border-top: 1px solid #F0ECE0; vertical-align: middle; }
.pv-table tbody tr { cursor: pointer; transition: background .12s; }
.pv-table tbody tr:hover { background: #FBF9F2; }
.pv-av { border: 2px solid #fff; box-shadow: 0 0 0 1.5px #D8D0BB; }
.pv-open { font-weight: 700; color: var(--ink); text-align: left; overflow-wrap: anywhere; }
tr:hover .pv-open, .pv-open:focus-visible { text-decoration: underline; text-underline-offset: 3px; }
.pv-open:focus-visible { outline: 2px solid var(--teal-600); outline-offset: 2px; border-radius: 4px; }
.pv-sub { display: none; font-size: 13px; color: #566669; margin-top: 2px; }
.pv-kind { display: inline-flex; align-items: center; gap: 6px; font-weight: 600; white-space: nowrap; color: #B8521F; }
.pv-kind.open_trip { color: #0E6E76; }
.pv-live { display: inline-flex; align-items: center; gap: 6px; white-space: nowrap; }
.pv-need { display: inline-block; background: #FCE3D3; border-radius: 6px; padding: 2px 8px; font-size: 13px; font-weight: 700; white-space: nowrap; }
.pv-off { color: #566669; }
@media (max-width: 900px) { .hide-md { display: none; } }
@media (max-width: 640px) { .hide-sm { display: none; } .pv-sub { display: block; } }
</style>
