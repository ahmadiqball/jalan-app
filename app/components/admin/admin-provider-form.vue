<script setup lang="ts">
import type { Provider, ProviderItem, ProviderKind } from '#shared/utils/providers'
import { MAX_PROVIDER_ITEMS, formatWa, itemExpired, normalizeWa, waLink } from '#shared/utils/providers'

/**
 * One rental or open trip provider in the drawer: name, WhatsApp, and the
 * provider's own pictures. Prices are never typed: they are in the picture.
 */
const props = defineProps<{ provider: Provider; isNew?: boolean; busy?: boolean; destName: string }>()
const emit = defineEmits<{ save: [Provider]; remove: []; cancel: [] }>()

const kind = ref<ProviderKind>(props.provider.kind)
const trip = computed(() => kind.value === 'open_trip')
const name = ref(props.provider.name)
const photo = ref(props.provider.photo || '')
const wa = ref(formatWa(props.provider.whatsapp))
const published = ref(props.provider.published)
const items = ref<ProviderItem[]>(props.provider.items.map((it) => ({ ...it })))
const waOk = computed(() => normalizeWa(wa.value))

/* pictures */
const profile = useImageUpload()
const pics = useImageUpload()
const uploading = computed(() => profile.uploading.value || pics.uploading.value)
const profileInput = ref<HTMLInputElement | null>(null)
const picsInput = ref<HTMLInputElement | null>(null)
const swapInput = ref<HTMLInputElement | null>(null)
const swapId = ref('')
const take = (e: Event) => {
  const el = e.target as HTMLInputElement
  const files = [...(el.files || [])]
  el.value = ''
  return files
}
async function onProfile(e: Event) {
  const url = await profile.upload(take(e)[0])
  if (url) photo.value = url
}
async function onPics(e: Event) {
  const urls = await pics.uploadMany(take(e), MAX_PROVIDER_ITEMS - items.value.length)
  items.value.push(...urls.map((image) => ({ id: 'it-' + Math.random().toString(36).slice(2, 10), name: '', image })))
}
function swap(id: string) {
  swapId.value = id
  swapInput.value?.click()
}
async function onSwap(e: Event) {
  const id = swapId.value
  const url = await pics.upload(take(e)[0])
  const it = items.value.find((x) => x.id === id)
  if (url && it) it.image = url
}

/* checks: shown next to the field once you try to save */
const tried = ref(false)
const errs = computed(() => ({
  name: name.value.trim() ? '' : trip.value ? 'Isi nama OT dulu' : 'Isi nama rental dulu',
  wa: waOk.value ? '' : wa.value.trim() ? 'Nomor ini belum benar. Contoh: 0812-3456-7890' : 'Isi nomor WhatsApp dulu',
  items: items.value.length ? '' : trip.value ? 'Unggah minimal satu poster' : 'Unggah gambar pricelist dulu',
}))
const itemErr = (it: ProviderItem) => (trip.value && !it.name.trim() ? 'Isi nama paket dulu' : '')
const root = ref<HTMLElement | null>(null)
function payload(): Provider {
  return {
    ...props.provider,
    kind: kind.value,
    name: name.value.trim(),
    photo: photo.value || undefined,
    whatsapp: waOk.value,
    items: items.value.map((it) => ({ ...it, name: it.name.trim(), until: it.until || undefined })),
    published: published.value,
  }
}
function save() {
  tried.value = true
  if (errs.value.name || errs.value.wa || errs.value.items || items.value.some(itemErr)) {
    nextTick(() => {
      const el = root.value?.querySelector<HTMLElement>('[data-err="true"]')
      el?.scrollIntoView({ block: 'center' })
      el?.focus({ preventScroll: true })
    })
    return
  }
  emit('save', payload())
}

// what was opened, to tell the drawer whether closing would lose edits
const state = () => JSON.stringify([kind.value, name.value, photo.value, wa.value, published.value, items.value])
const opened = state()
defineExpose({ dirty: () => state() !== opened })

const KINDS = [['rental', 'Rental', 'i-lucide-motorbike'], ['open_trip', 'Open trip', 'i-lucide-ticket']] as const
</script>

<template>
  <div ref="root" class="flex flex-col gap-[22px]">
    <div v-if="isNew" class="flex flex-col gap-[6px]">
      <span id="pf-kind" class="pf-label">Jenis</span>
      <div class="pf-kind" role="group" aria-labelledby="pf-kind">
        <button v-for="[k, label, icon] in KINDS" :key="k" type="button" :aria-pressed="kind === k" @click="kind = k"><i :class="icon" class="text-[17px]" aria-hidden="true" /> {{ label }}</button>
      </div>
    </div>

    <!-- profile photo -->
    <div class="flex items-center gap-4">
      <CoreAvatar v-if="photo || name.trim()" :name="name" :photo="photo" :size="72" class="pf-av" aria-hidden="true" />
      <span v-else class="pf-noav" aria-hidden="true"><i class="i-lucide-image text-[24px]" /></span>
      <div class="flex flex-col items-start gap-[6px] min-w-0">
        <span class="pf-label">Foto profil (opsional)</span>
        <div class="flex items-center gap-4 flex-wrap">
          <CoreButton variant="ghost" class="!min-h-11 !px-4 !py-2 !text-[14px]" :disabled="uploading" @click="profileInput?.click()">
            <i class="i-lucide-upload text-[16px]" aria-hidden="true" /> {{ profile.uploading.value ? 'Mengunggah…' : photo ? 'Ganti foto' : 'Unggah foto' }}
          </CoreButton>
          <button v-if="photo" type="button" class="pf-link danger" @click="photo = ''">Hapus foto</button>
        </div>
        <span class="pf-hint">Kalau kosong, tampil inisial nama.</span>
      </div>
      <input ref="profileInput" type="file" accept="image/*" class="hidden" aria-label="Foto profil" @change="onProfile">
    </div>
    <p v-if="profile.error.value" class="upload-err" role="alert">
      <i class="i-lucide-circle-alert text-[16px] shrink-0 mt-[1px]" aria-hidden="true" /><span class="flex-1">{{ profile.error.value }}</span>
      <button type="button" class="upload-err-x" aria-label="Tutup pesan" @click="profile.clearError"><i class="i-lucide-x text-[14px]" /></button>
    </p>

    <div class="grid grid-cols-1 sm:grid-cols-2 gap-[14px] items-start">
      <label class="flex flex-col gap-[6px]">
        <span class="pf-label">{{ trip ? 'Nama OT' : 'Nama rental' }}</span>
        <input v-model="name" class="field !min-h-11 !py-[8px] !font-600" maxlength="80" placeholder="Nama yang dikenal orang" :data-err="tried && !!errs.name" :aria-invalid="(tried && !!errs.name) || undefined" aria-describedby="pf-name-e">
        <span v-if="tried && errs.name" id="pf-name-e" class="pf-err" role="alert">{{ errs.name }}</span>
      </label>
      <div class="flex flex-col gap-[6px]">
        <label class="flex flex-col gap-[6px]">
          <span class="pf-label">Nomor WhatsApp</span>
          <input v-model="wa" type="tel" inputmode="tel" class="field !min-h-11 !py-[8px]" maxlength="24" placeholder="0812…" :data-err="tried && !!errs.wa" :aria-invalid="(tried && !!errs.wa) || undefined" aria-describedby="pf-wa-e">
        </label>
        <span id="pf-wa-e" class="pf-hint">
          <span v-if="tried && errs.wa" class="pf-err" role="alert">{{ errs.wa }}</span>
          <template v-else>Boleh diawali 0 atau +62.</template>
          <a v-if="waOk" :href="waLink(waOk)" target="_blank" rel="noopener" class="pf-test">Tes buka chat</a>
        </span>
      </div>
    </div>

    <!-- pictures -->
    <div class="flex flex-col gap-3">
      <div>
        <h3 class="font-display text-[19px] font-700">{{ trip ? `Paket open trip (${items.length})` : items.length > 1 ? `Pricelist (${items.length})` : 'Pricelist' }}</h3>
        <p class="text-[14px] text-muted leading-[1.5] mt-1">{{ trip ? 'Satu poster untuk satu paket. Nama paket jadi tombol di kartu.' : 'Unggah gambar dari rental apa adanya. Harga tidak perlu diketik.' }}</p>
      </div>

      <ul v-if="items.length" class="flex flex-col gap-3">
        <li v-for="(it, i) in items" :key="it.id" class="pf-item">
          <a :href="it.image" target="_blank" rel="noopener" class="pf-thumb" :aria-label="`Buka gambar ${it.name || i + 1}`"><img :src="it.image" alt=""></a>
          <div class="flex-1 min-w-0 flex flex-col gap-[10px]">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-[10px] items-start">
              <label class="flex flex-col gap-[6px]">
                <span class="pf-label">{{ trip ? 'Nama paket' : 'Nama gambar (opsional)' }}</span>
                <input v-model="it.name" class="field !min-h-11 !py-[8px]" maxlength="40" :placeholder="trip ? 'mis. Gili Nanggu' : 'mis. Motor'" :data-err="tried && !!itemErr(it)" :aria-invalid="(tried && !!itemErr(it)) || undefined">
                <span v-if="tried && itemErr(it)" class="pf-err" role="alert">{{ itemErr(it) }}</span>
              </label>
              <div class="flex flex-col gap-[6px]" role="group" :aria-label="`Tampil sampai, gambar ${i + 1}`">
                <span class="pf-label flex justify-between gap-2">Tampil sampai (opsional)<button v-if="it.until" type="button" class="font-700 text-teal-700 hover:underline" @click="it.until = undefined">Tanpa batas</button></span>
                <CoreDatePicker :model-value="it.until || ''" @update:model-value="it.until = $event || undefined" />
              </div>
            </div>
            <div class="flex items-center gap-x-4 flex-wrap">
              <span v-if="itemExpired(it)" class="pf-need">Sudah lewat, tidak tampil</span>
              <button type="button" class="pf-link" :disabled="uploading" @click="swap(it.id)">{{ pics.uploading.value && swapId === it.id ? 'Mengunggah…' : 'Ganti gambar' }}</button>
              <button type="button" class="pf-link danger" :aria-label="`Hapus ${it.name || 'gambar ' + (i + 1)}`" @click="items.splice(i, 1)">Hapus</button>
            </div>
          </div>
        </li>
      </ul>

      <button v-if="items.length < MAX_PROVIDER_ITEMS" type="button" class="pf-drop" :class="{ tall: !items.length, bad: tried && errs.items }" :data-err="tried && !!errs.items" :disabled="uploading" @click="swapId = ''; picsInput?.click()">
        <i class="i-lucide-image-plus text-[26px]" aria-hidden="true" />
        <span>{{ pics.uploading.value && !swapId ? 'Mengunggah…' : trip ? (items.length ? 'Tambah poster paket lain' : 'Unggah poster') : (items.length ? 'Tambah gambar lain' : 'Unggah gambar pricelist') }}</span>
        <span class="text-[13px] font-500 text-muted">Bisa pilih beberapa gambar sekaligus</span>
      </button>
      <span v-if="tried && errs.items" class="pf-err" role="alert">{{ errs.items }}</span>
      <p v-if="pics.error.value" class="upload-err" role="alert">
        <i class="i-lucide-circle-alert text-[16px] shrink-0 mt-[1px]" aria-hidden="true" /><span class="flex-1 whitespace-pre-line">{{ pics.error.value }}</span>
        <button type="button" class="upload-err-x" aria-label="Tutup pesan" @click="pics.clearError"><i class="i-lucide-x text-[14px]" /></button>
      </p>
      <input ref="picsInput" type="file" accept="image/*" multiple class="hidden" aria-label="Gambar" @change="onPics">
      <input ref="swapInput" type="file" accept="image/*" class="hidden" aria-label="Gambar pengganti" @change="onSwap">
    </div>

    <label class="flex items-center gap-[10px] min-h-11 text-[15px] cursor-pointer"><CoreCheckbox v-model="published" /> Tayangkan di halaman {{ destName }}</label>

    <!-- the buttons stay in reach while the form scrolls -->
    <div class="pf-foot">
      <button v-if="!isNew" type="button" class="pf-link danger flex items-center gap-[7px]" @click="emit('remove')"><i class="i-lucide-trash-2 text-[15px]" aria-hidden="true" /> {{ trip ? 'Hapus OT' : 'Hapus rental' }}</button>
      <button v-else type="button" class="pf-link quiet" @click="emit('cancel')">Batal</button>
      <CoreButton variant="primary" class="!min-h-11 !px-5 !py-2 !text-[14px]" :disabled="busy || uploading" @click="save">{{ busy ? 'Menyimpan…' : 'Simpan' }}</CoreButton>
    </div>
  </div>
</template>

<style scoped>
.pf-label { font-size: 13px; font-weight: 600; color: #566669; }
.pf-hint { font-size: 13px; line-height: 1.45; color: #566669; }
.pf-err { font-size: 13px; font-weight: 600; color: #9A4318; }
.pf-test { margin-left: 6px; display: inline-block; font-weight: 700; color: #0A4F55; text-decoration: underline; text-underline-offset: 3px; }
.pf-kind { display: flex; gap: 4px; padding: 4px; background: #fff; border: 1px solid #D8D0BB; border-radius: 15px; }
.pf-kind button { flex: 1; display: flex; align-items: center; justify-content: center; gap: 8px; min-height: 46px; border-radius: 11px; font-size: 14px; font-weight: 700; color: #33474C; }
.pf-kind button[aria-pressed='true'] { background: #0E6E76; color: #fff; }
.pf-kind button:focus-visible, .pf-drop:focus-visible, .pf-link:focus-visible { outline: 3px solid #0E6E76; outline-offset: 2px; }
.pf-av { border: 2px solid #fff; box-shadow: 0 0 0 1.5px #D8D0BB; }
.pf-noav { width: 72px; height: 72px; flex: none; display: grid; place-items: center; border-radius: 999px; border: 1.5px dashed #A79F88; color: #566669; background: #fff; }
.pf-item { display: flex; gap: 14px; padding: 12px; background: #fff; border: 1px solid #E4DECB; border-radius: 14px; }
.pf-thumb { flex: none; width: 92px; height: 115px; overflow: hidden; border-radius: 6px; background: #F5F1E6; box-shadow: 0 0 0 1px rgba(16, 38, 43, .14); }
.pf-thumb img { width: 100%; height: 100%; object-fit: contain; }
.pf-link { min-height: 44px; font-size: 14px; font-weight: 700; color: #0A4F55; }
.pf-link:hover { text-decoration: underline; text-underline-offset: 3px; }
.pf-link.danger { color: #9A4318; }
.pf-link.quiet { color: #566669; }
.pf-link:disabled { opacity: .55; }
.pf-need { background: #FCE3D3; border-radius: 6px; padding: 2px 8px; font-size: 13px; font-weight: 700; color: #10262B; }
.pf-drop { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; width: 100%; min-height: 104px; padding: 12px; border: 1.5px dashed #A79F88; border-radius: 14px; background: #fff; color: #33474C; font-size: 15px; font-weight: 700; transition: border-color .15s; }
.pf-drop.tall { min-height: 190px; }
.pf-drop.bad { border-color: #9A4318; }
.pf-drop:hover { border-color: #0E6E76; }
.pf-drop:disabled { opacity: .6; }
.pf-foot { position: sticky; bottom: -16px; z-index: 3; display: flex; align-items: center; justify-content: space-between; gap: 12px; margin: 0 -18px -16px; padding: 12px 18px; background: var(--paper); border-top: 1px solid var(--sand-line); }
@media (min-width: 768px) { .pf-foot { bottom: -20px; margin: 0 -24px -20px; padding: 14px 24px; } }
@media (max-width: 400px) { .pf-thumb { width: 72px; height: 90px; } }
</style>
