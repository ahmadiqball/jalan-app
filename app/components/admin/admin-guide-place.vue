<script setup lang="ts">
import type { Place } from '~/types/guide'
import { PLACE_TYPES, placeTypeLabel, placeTypeIcon } from '~/utils/guide'

/**
 * One place in the destination editor. A new place (`isNew`) is a draft card:
 * it opens with the cursor in Nama and is only stored when you save it, so a
 * half-filled place never reaches the public page. `busy` is true while the
 * page is saving this place.
 */
const props = defineProps<{ place: Place; isNew?: boolean; busy?: boolean; bare?: boolean }>()
const emit = defineEmits<{ save: [Place]; saveAdd: [Place]; remove: []; cancel: [] }>()

const csv = (a?: string[]) => (a || []).join(', ')
const lines = (a?: string[]) => (a || []).join('\n')
const fromCsv = (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean)
const fromLines = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean)
const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) && v !== '' && v != null ? n : undefined }

// loose model: number inputs bind as strings; save() coerces back
const p = reactive<Record<string, any>>({ ...props.place })
const tagsStr = ref(csv(props.place.tags))
const gallery = ref<string[]>([...(props.place.gallery || [])].slice(0, 5))
const galleryUrl = ref('')
const gtk = ref<string[]>([...(props.place.goodToKnow || [])])
const tipsStr = ref(lines(props.place.tips))
const open = ref(!!props.isNew || !!props.bare)
const root = ref<HTMLElement | null>(null)
const nameInput = ref<HTMLInputElement | null>(null)
const nameError = ref(false)
watch(() => p.name, (v) => { if (String(v || '').trim()) nameError.value = false })

// a new card scrolls into view and puts the cursor in Nama
onMounted(() => {
  if (!props.isNew) return
  nextTick(() => {
    if (props.bare) { nameInput.value?.focus({ preventScroll: true }); return }
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    root.value?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'nearest' })
    nameInput.value?.focus({ preventScroll: true })
  })
})

const { uploading, error: uploadError, uploadMany, clearError } = useImageUpload()
const galleryInput = ref<HTMLInputElement | null>(null)
// several photos at once, as many as still fit; anything refused is listed with the reason
async function onPickGallery(e: Event) {
  const input = e.target as HTMLInputElement
  const files = [...(input.files || [])]
  input.value = ''
  const urls = await uploadMany(files, 5 - gallery.value.length)
  gallery.value.push(...urls.slice(0, 5 - gallery.value.length))
}
/** the cover is the first photo (cards and the place page use it) */
function makeCover(i: number) {
  const [g] = gallery.value.splice(i, 1)
  if (g) gallery.value.unshift(g)
}
function addGalleryUrl() {
  const u = galleryUrl.value.trim()
  if (u && gallery.value.length < 5) { gallery.value.push(u); galleryUrl.value = '' }
}

const typeOptions = PLACE_TYPES.map((t) => ({ value: t.id, label: t.label }))

function payload(): Place {
  return {
    ...(p as Place),
    name: String(p.name || '').trim(),
    lat: num(p.lat),
    lng: num(p.lng),
    tags: fromCsv(tagsStr.value),
    gallery: gallery.value.map((x) => x.trim()).filter(Boolean).slice(0, 5),
    goodToKnow: gtk.value.map((x) => x.trim()).filter(Boolean),
    tips: fromLines(tipsStr.value),
  }
}
// what was opened, to tell the drawer whether closing would lose edits
const opened = JSON.stringify(payload())
defineExpose({ dirty: () => JSON.stringify(payload()) !== opened })
function save(andAdd = false) {
  if (!String(p.name || '').trim()) {
    nameError.value = true
    open.value = true
    nextTick(() => nameInput.value?.focus())
    return
  }
  if (andAdd) emit('saveAdd', payload())
  else emit('save', payload())
}
</script>

<template>
  <div ref="root" :class="bare ? '' : ['border rounded-[14px] overflow-hidden', isNew ? 'border-teal-600 bg-white' : 'border-sand-line2']">
    <!-- header (in a drawer the drawer has its own title) -->
    <button v-if="!bare" type="button" class="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-sand-100 transition-colors" :aria-expanded="open" @click="open = !open">
      <span class="w-[30px] h-[30px] rounded-[9px] bg-paper flex items-center justify-center shrink-0"><i :class="placeTypeIcon(p.type)" class="text-[16px] text-teal-700" /></span>
      <span class="flex-1 min-w-0">
        <span class="block text-[14px] font-600 truncate">{{ p.name || 'Tempat baru' }}</span>
        <span class="flex flex-wrap items-center gap-x-1 text-[12px] text-muted">{{ placeTypeLabel(p.type) }}<span v-if="p.area"> · {{ p.area }}</span><span v-if="isNew"> · Belum disimpan</span>
          <span v-if="!isNew && !gallery.length" class="ml-1 inline-flex items-center gap-1 rounded-pill bg-warn-bg text-ink font-600 px-2 py-[1px]"><i class="i-lucide-image-off text-[12px]" aria-hidden="true" /> Tanpa foto</span>
        </span>
      </span>
      <i class="i-lucide-chevron-down text-[16px] text-muted transition-transform" :class="open && 'rotate-180'" />
    </button>

    <!-- body -->
    <div v-if="open" class="flex flex-col gap-3" :class="bare ? '' : 'p-[14px] pt-0 border-t border-sand-line2'">
      <div class="grid grid-cols-2 md:grid-cols-4 gap-2" :class="!bare && 'mt-3'">
        <label class="flex flex-col gap-1 col-span-2"><span class="text-[12px] text-muted font-600">Nama</span><input ref="nameInput" v-model="p.name" class="field !py-[8px] !font-600" :class="nameError && '!border-warn-fg'" placeholder="Nama tempat" :aria-invalid="nameError || undefined" :aria-describedby="nameError ? 'place-name-error-' + p.id : undefined" @keydown.enter.prevent="save()"><span v-if="nameError" :id="'place-name-error-' + p.id" class="text-[12px] text-warn-fg" role="alert">Isi nama tempat dulu</span></label>
        <label class="flex flex-col gap-1"><span class="text-[12px] text-muted font-600">Jenis</span><CoreSelect :model-value="p.type" :options="typeOptions" @update:model-value="p.type = $event" /></label>
        <label class="flex flex-col gap-1"><span class="text-[12px] text-muted font-600">Area</span><input v-model="p.area" class="field !py-[8px]" placeholder="mis. Ubud"></label>
      </div>
      <label class="flex flex-col gap-1"><span class="text-[12px] text-muted font-600">Perkiraan harga</span><input v-model="p.priceText" class="field !py-[8px]" placeholder="mis. Rp 750rb / malam · Rp 80–150rb/orang"></label>
      <label class="flex flex-col gap-1"><span class="text-[12px] text-muted font-600">Tag (pisah koma)</span><input v-model="tagsStr" class="field !py-[8px]" placeholder="Pantai, Suasana tenang, Cocok pasangan"></label>
      <label class="flex flex-col gap-1"><span class="text-[12px] text-muted font-600">Deskripsi singkat</span><input v-model="p.shortDesc" class="field !py-[8px]" placeholder="Satu kalimat untuk kartu"></label>
      <label class="flex flex-col gap-1"><span class="text-[12px] text-muted font-600">Tentang (panjang)</span><textarea v-model="p.longDesc" rows="3" class="field !py-[8px] resize-none" placeholder="Paragraf 'Tentang'" /></label>
      <!-- gallery (max 5; foto pertama = sampul) -->
      <div class="flex flex-col gap-[6px]">
        <span class="text-[12px] text-muted font-600 flex items-center justify-between gap-2"><span>Galeri foto (maks 5) · pilih beberapa sekaligus · foto besar otomatis dikecilkan</span><span class="shrink-0">{{ gallery.length }}/5</span></span>
        <span class="text-[12px] text-muted">Foto bertanda <b class="text-teal-700">Sampul</b> tampil sebagai perangko di daftar, di halaman tempat, dan di "Di dekat sini". Foto persegi paling pas. Ketuk <b>Jadikan sampul</b> pada foto lain untuk menggantinya.</span>
        <div class="grid grid-cols-3 sm:grid-cols-5 gap-2">
          <div v-for="(g, i) in gallery" :key="g + i" class="relative aspect-[4/3] rounded-[10px] overflow-hidden border bg-paper" :class="i === 0 ? 'border-teal-600 ring-2 ring-teal-600' : 'border-sand-line2'">
            <img :src="g" alt="" class="w-full h-full object-cover">
            <span v-if="i === 0" class="absolute top-1 left-1 rounded-pill bg-teal-600 text-white text-[12px] font-700 px-[7px] py-[2px] flex items-center gap-1"><i class="i-lucide-star text-[12px]" aria-hidden="true" /> Sampul</span>
            <button v-else type="button" class="absolute left-1 bottom-1 rounded-pill bg-white/95 text-teal-700 text-[12px] font-700 px-[8px] py-[3px] shadow hover:bg-white flex items-center gap-1" @click="makeCover(i)"><i class="i-lucide-star text-[12px]" aria-hidden="true" /> Jadikan sampul</button>
            <button type="button" class="absolute top-1 right-1 w-[20px] h-[20px] rounded-full bg-white/90 flex items-center justify-center text-muted hover:text-warn-fg shadow" title="Hapus" @click="gallery.splice(i, 1)"><i class="i-lucide-x text-[12px]" /></button>
          </div>
          <button v-if="gallery.length < 5" type="button" class="aspect-[4/3] rounded-[10px] border border-dashed border-sand-line3 flex flex-col items-center justify-center gap-1 text-muted hover:border-teal-600 hover:text-teal-700 disabled:opacity-50" :disabled="uploading" @click="galleryInput?.click()">
            <i class="i-lucide-image-plus text-[20px]" /><span class="text-[12px] font-600">{{ uploading ? 'Mengunggah…' : 'Unggah' }}</span>
          </button>
        </div>
        <div v-if="gallery.length < 5" class="flex items-center gap-2">
          <input v-model="galleryUrl" class="field !py-[7px] flex-1 !text-[12px]" placeholder="atau tempel URL gambar lalu Tambah" @keydown.enter.prevent="addGalleryUrl">
          <CoreButton variant="ghost" class="!px-[12px] !py-[8px] !text-[12px] shrink-0" @click="addGalleryUrl">Tambah</CoreButton>
        </div>
        <p v-if="uploadError" class="upload-err" role="alert">
          <i class="i-lucide-circle-alert text-[16px] shrink-0 mt-[1px]" aria-hidden="true" />
          <span class="flex-1">{{ uploadError }}</span>
          <button type="button" class="upload-err-x" aria-label="Tutup pesan" @click="clearError"><i class="i-lucide-x text-[14px]" /></button>
        </p>
        <input ref="galleryInput" type="file" accept="image/*" multiple class="hidden" @change="onPickGallery">
      </div>
      <label class="flex flex-col gap-1"><span class="text-[12px] text-muted font-600">Tips (satu per baris)</span><textarea v-model="tipsStr" rows="3" class="field !py-[8px] resize-none" /></label>
      <div class="flex flex-col gap-1">
        <span class="text-[12px] text-muted font-600">Good to Know — satu kotak = satu poin checklist</span>
        <div class="flex flex-col gap-[6px]">
          <div v-for="(g, i) in gtk" :key="i" class="flex items-center gap-2">
            <i class="i-lucide-check text-teal-600 text-[14px] shrink-0" />
            <input v-model="gtk[i]" class="field !py-[7px] flex-1" placeholder="mis. Pesan jauh hari saat high season">
            <button type="button" class="w-[28px] h-[28px] rounded-full text-muted hover:text-warn-fg hover:bg-warn-bg flex items-center justify-center shrink-0" title="Hapus" @click="gtk.splice(i, 1)"><i class="i-lucide-x text-[14px]" /></button>
          </div>
          <button type="button" class="text-teal-700 font-600 text-[12px] flex items-center gap-1 w-fit mt-[2px]" @click="gtk.push('')"><i class="i-lucide-plus text-[14px]" /> Tambah poin</button>
        </div>
      </div>
      <div class="grid grid-cols-2 md:grid-cols-4 gap-2">
        <label class="flex flex-col gap-1 md:col-span-2"><span class="text-[12px] text-muted font-600">Google Maps place_id</span><input v-model="p.gmapsPlaceId" class="field !py-[8px]" placeholder="ChIJ…"></label>
        <label class="flex flex-col gap-1"><span class="text-[12px] text-muted font-600">Lat</span><input v-model="p.lat" type="number" step="any" class="field !py-[8px] money"></label>
        <label class="flex flex-col gap-1"><span class="text-[12px] text-muted font-600">Lng</span><input v-model="p.lng" type="number" step="any" class="field !py-[8px] money"></label>
      </div>
      <div class="grid grid-cols-2 md:grid-cols-4 gap-2 items-end">
        <label class="flex flex-col gap-1"><span class="text-[12px] text-muted font-600">Jam buka</span><input v-model="p.openHours" class="field !py-[8px]" placeholder="Setiap hari 08–22"></label>
        <label class="flex flex-col gap-1"><span class="text-[12px] text-muted font-600">Badge</span><input v-model="p.badge" class="field !py-[8px]" placeholder="Pilihan Kelana"></label>
        <label class="flex flex-col gap-1 md:col-span-2"><span class="text-[12px] text-muted font-600">URL situs</span><input v-model="p.url" class="field !py-[8px]" placeholder="https://…"></label>
      </div>
      <label class="flex items-center gap-2 text-[14px] text-ink-2 cursor-pointer"><CoreCheckbox :model-value="!!p.featured" @update:model-value="p.featured = $event" /> Tampilkan sebagai unggulan</label>

      <!-- in the drawer the buttons stay in reach at the bottom while the form scrolls -->
      <div class="flex items-center justify-between gap-3 flex-wrap" :class="bare ? 'pl-foot' : 'pt-1'">
        <button v-if="isNew" type="button" class="min-h-11 text-muted text-[14px] font-600 hover:text-ink-2" @click="emit('cancel')">Batal</button>
        <button v-else type="button" class="min-h-11 text-warn-fg text-[14px] font-600 flex items-center gap-2 hover:underline" @click="emit('remove')"><i class="i-lucide-trash-2 text-[14px]" aria-hidden="true" /> Hapus tempat</button>
        <div class="flex items-center gap-2 flex-wrap justify-end">
          <CoreButton v-if="isNew" variant="ghost" class="!min-h-11 !px-4 !py-2 !text-[14px]" :disabled="busy" @click="save(true)">Simpan &amp; tambah lagi</CoreButton>
          <CoreButton variant="primary" class="!min-h-11 !px-5 !py-2 !text-[14px]" :disabled="busy" @click="save()">{{ busy ? 'Menyimpan…' : 'Simpan tempat' }}</CoreButton>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.pl-foot { position: sticky; bottom: -16px; z-index: 3; margin: 4px -18px -16px; padding: 12px 18px; background: var(--paper); border-top: 1px solid var(--sand-line); }
@media (min-width: 768px) { .pl-foot { bottom: -20px; margin: 4px -24px -20px; padding: 14px 24px; } }
</style>
