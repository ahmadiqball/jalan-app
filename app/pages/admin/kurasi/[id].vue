<script setup lang="ts">
import type { Destination, GuideDetail, Place } from '~/types/guide'
import type { Provider } from '#shared/utils/providers'
import { destUnits, enProgress, placeUnits } from '~/utils/guide-i18n'

useHead({ title: 'Atur destinasi · Kelana' })
const route = useRoute()
const { flash } = useToast()
const { confirm } = useConfirm()
const { getDestination, saveDestination, savePlace, deletePlace } = useGuidesAdmin()
const { templates } = useAdminTemplatesList()
const id = route.params.id as string

// drafts are listed too (labelled) so a destination can be linked ahead of launch;
// the public page only shows the button once the route is live
const templateOptions = computed(() => [
  // 'none', not '': the select can't hold an empty value (reka-ui throws on it)
  { value: 'none', label: '— Tidak ada —' },
  ...templates.value.map((t) => ({ value: t.id, label: t.published === false ? `${t.name} (Draf)` : t.name })),
])


const csv = (a?: string[]) => (a || []).join(', ')
const linesOf = (a?: string[]) => (a || []).join('\n')
const fromCsv = (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean)
const fromLines = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean)
const rid = () => Math.random().toString(36).slice(2, 8)

const loading = ref(true)
const dest = reactive<Record<string, any>>({})
const places = ref<Place[]>([])
// null = the table isn't in the database yet
const providers = ref<Provider[] | null>(null)
// array fields edited as text
const goodForStr = ref('')
const tripTypesStr = ref('')
const aliasesStr = ref('')
const tipsStr = ref('')

onMounted(async () => {
  try {
    const d = (await getDestination(id)) as GuideDetail
    Object.assign(dest, d)
    places.value = d.places || []
    providers.value = d.providers ?? null
    goodForStr.value = csv(d.goodFor)
    tripTypesStr.value = csv(d.tripTypes)
    aliasesStr.value = csv(d.aliases)
    tipsStr.value = linesOf(d.tips)
  } catch {
    flash('Tidak bisa memuat destinasi')
    navigateTo('/admin/kurasi')
    return
  } finally {
    loading.value = false
  }
})

const savingDest = ref(false)
async function saveDest() {
  savingDest.value = true
  try {
    const payload: Destination = {
      ...(dest as Destination),
      id,
      goodFor: fromCsv(goodForStr.value),
      tripTypes: fromCsv(tripTypesStr.value),
      aliases: fromCsv(aliasesStr.value),
      tips: fromLines(tipsStr.value),
    }
    const saved = await saveDestination(payload)
    Object.assign(dest, saved)
    flash('Destinasi disimpan')
  } catch {
    flash('Gagal menyimpan destinasi')
  } finally {
    savingDest.value = false
  }
}

/* ---- Tempat | Rental & open trip | Destinasi | English ---- */
// the open tab lives in the URL (?tab=…) so a refresh keeps it; Tempat is the default
const view = useQueryTab(['tempat', 'rental', 'destinasi', 'english'] as const, 'tempat')
const enTodo = computed(() => {
  const pr = enProgress([...destUnits(dest as Destination), ...places.value.flatMap(placeUnits)])
  return pr.missing + pr.stale
})
const TABS = computed(() => [
  ['tempat', `Tempat`, places.value.length],
  ['rental', 'Rental & open trip', providers.value?.length ?? 0],
  ['destinasi', 'Destinasi', 0],
  ['english', 'English', enTodo.value],
] as const)

/* ---- photos still to add (never imported, easy to forget) ---- */
const noPhoto = computed(() => places.value.filter((p) => !p.gallery?.length))
const destNoPhoto = computed(() => !dest.cardImage && !dest.heroImage)
// one string, so the sentences keep their spaces
const photoNote = computed(() => {
  const parts: string[] = []
  if (destNoPhoto.value) parts.push('Destinasi ini belum punya foto destinasi.')
  const n = noPhoto.value.length
  if (n) {
    const names = noPhoto.value.slice(0, 4).map((x) => x.name).join(', ')
    parts.push(`${n} tempat belum punya foto, jadi kartunya tampil polos: ${names}${n > 4 ? `, dan ${n - 4} lainnya` : ''}.`)
  }
  return parts.join(' ')
})
/** the table's "needs work" filter; the photo note can switch it on */
const need = ref<'' | 'foto' | 'pin' | 'en'>('')
function showNoPhoto() {
  if (noPhoto.value.length) { view.value = 'tempat'; need.value = 'foto' } else view.value = 'destinasi'
}

/* ---- the place drawer: ?tempat=<id>, or ?tempat=baru for a new one ---- */
// in the URL so a refresh (or a link sent to someone) opens the same place
const router = useRouter()
const openKey = computed(() => (typeof route.query.tempat === 'string' ? route.query.tempat : ''))
function setOpen(key: string) {
  router.replace({ query: { ...route.query, tempat: key || undefined } })
}
// a new place is only a draft until saved, so a half-filled place never reaches the public page
const draft = ref<Place | null>(null)
const newDraft = (): Place => ({ id: 'pl-' + rid(), destinationId: id, name: '', type: 'aktivitas' })
watch(openKey, (k) => { if (k === 'baru' && !draft.value) draft.value = newDraft(); if (k !== 'baru') draft.value = null }, { immediate: true })
const editing = computed<Place | null>(() => (openKey.value === 'baru' ? draft.value : places.value.find((p) => p.id === openKey.value) || null))
// a link to a place that no longer exists closes quietly once the list has loaded
watch([openKey, loading], () => { if (!loading.value && openKey.value && !editing.value) setOpen('') })

const form = ref<{ dirty: () => boolean } | null>(null)
const busy = ref(false)
async function requestClose() {
  if (form.value?.dirty()) {
    const ok = await confirm({ title: 'Buang perubahan?', message: 'Ada isian yang belum disimpan di tempat ini.', confirmLabel: 'Buang', danger: true })
    if (!ok) return
  }
  setOpen('')
}
async function openPlace(key: string) {
  if (key === openKey.value) return
  if (openKey.value) {
    if (form.value?.dirty()) {
      const ok = await confirm({ title: 'Buang perubahan?', message: 'Ada isian yang belum disimpan di tempat ini.', confirmLabel: 'Buang', danger: true })
      if (!ok) return
    }
  }
  draft.value = null
  setOpen(key)
}

// bulk import: new places go on top; places that were updated get a new form key,
// because an open form keeps its own copy of the data it was opened with
const importOpen = ref(false)
const revs = reactive<Record<string, number>>({})
// the English tab saved places: an open form must not write back the old English
function onEnglishSaved(saved: Place[]) {
  const byId = new Map(saved.map((p) => [p.id, p]))
  saved.forEach((p) => { revs[p.id] = (revs[p.id] || 0) + 1 })
  places.value = places.value.map((p) => byId.get(p.id) ?? p)
}
function onImported(saved: Place[]) {
  const known = new Set(places.value.map((p) => p.id))
  const byId = new Map(saved.map((p) => [p.id, p]))
  saved.forEach((p) => { if (known.has(p.id)) revs[p.id] = (revs[p.id] || 0) + 1 })
  places.value = [...saved.filter((p) => !known.has(p.id)), ...places.value.map((p) => byId.get(p.id) ?? p)]
}

async function onCreatePlace(p: Place, andAdd = false) {
  busy.value = true
  try {
    const saved = await savePlace({ ...p, destinationId: id })
    places.value = [saved, ...places.value]
    flash(`${saved.name} disimpan`)
    // "Simpan & tambah lagi": a fresh empty form (new key, so it remounts)
    if (andAdd) draft.value = newDraft()
    else setOpen('')
  } catch {
    flash('Gagal menambah tempat')
  } finally {
    busy.value = false
  }
}
async function onSavePlace(p: Place) {
  busy.value = true
  try {
    const saved = await savePlace({ ...p, destinationId: id })
    places.value = places.value.map((x) => (x.id === saved.id ? saved : x))
    flash(`${saved.name} disimpan`)
    setOpen('')
  } catch {
    flash('Gagal menyimpan tempat')
  } finally {
    busy.value = false
  }
}
async function onRemovePlace(p: Place) {
  const ok = await confirm({ title: 'Hapus tempat?', message: `"${p.name}" akan dihapus dari destinasi ini.`, confirmLabel: 'Hapus', danger: true })
  if (!ok) return
  try {
    await deletePlace(p.id)
    places.value = places.value.filter((x) => x.id !== p.id)
    setOpen('')
    flash('Tempat dihapus')
  } catch {
    flash('Gagal menghapus')
  }
}
</script>

<template>
  <div class="flex-1 w-full max-w-[1000px] mx-auto p-[26px_20px_64px] md:p-[30px_32px_72px] flex flex-col gap-6 anim-rise">
    <NuxtLink to="/admin/kurasi" class="inline-flex items-center gap-1 text-[14px] font-600 text-muted hover:text-teal-700 w-fit"><i class="i-lucide-chevron-left text-[16px]" /> Kurasi Kelana</NuxtLink>

    <div v-if="loading" class="flex flex-col gap-6">
      <CoreSkeleton class="h-8 w-1/3" />
      <div class="card p-[18px_20px] flex flex-col gap-3">
        <CoreSkeleton class="h-10 w-full" />
        <CoreSkeleton class="h-20 w-full" />
        <CoreSkeleton class="h-10 w-2/3" />
      </div>
      <SkeletonRows :count="4" />
    </div>

    <template v-else>
      <div class="flex items-center justify-between gap-3 flex-wrap">
        <div class="font-display text-[24px] font-600">{{ dest.name || 'Destinasi' }}</div>
        <a :href="`/kurasi/${dest.slug}`" target="_blank" rel="noopener" class="text-[14px] font-600 text-teal-600 hover:text-teal-700 flex items-center gap-1"><i class="i-lucide-external-link text-[14px]" /> Pratinjau</a>
      </div>

      <!-- photos are the one thing an import can't bring: keep them on the admin's radar -->
      <section v-if="noPhoto.length || destNoPhoto" class="card border-warn-fg/40 bg-warn-bg p-[14px_18px] flex items-start gap-3" aria-labelledby="photo-h" role="note">
        <i class="i-lucide-image-off text-[20px] text-warn-fg shrink-0 mt-[2px]" aria-hidden="true" />
        <div class="flex-1 min-w-0">
          <h2 id="photo-h" class="text-[14px] font-700">Foto belum lengkap</h2>
          <p class="text-[14px] text-ink-2 leading-[1.5] mt-1">{{ photoNote }}</p>
        </div>
        <CoreButton variant="ghost" class="!min-h-10 !px-3 !py-2 !text-[14px] shrink-0 bg-white" @click="showNoPhoto">Tampilkan</CoreButton>
      </section>

      <div class="flex gap-1 border-b border-sand-line overflow-x-auto" role="tablist" aria-label="Bagian editor">
        <button
          v-for="[k, label, n] in TABS"
          :key="k"
          type="button"
          role="tab"
          :aria-selected="view === k"
          class="px-4 pt-[10px] pb-[12px] text-[14px] border-b-[2.5px] transition-colors flex items-center gap-[6px] whitespace-nowrap"
          :class="view === k ? 'border-teal-600 text-ink font-700' : 'border-transparent text-muted font-500 hover:text-ink-2'"
          @click="view = k"
        >
          {{ label }}
          <span v-if="k === 'tempat' || (k === 'rental' && n)" class="text-muted font-600">{{ n }}</span>
          <span v-else-if="k === 'english' && n" class="min-w-5 h-5 px-[6px] inline-flex items-center justify-center rounded-full bg-warn-bg text-ink text-[12px] font-700" :aria-label="`${n} teks English perlu dikerjakan`">{{ n }}</span>
        </button>
      </div>

      <!-- Tempat: the table; a place opens in the drawer -->
      <div v-if="view === 'tempat'" class="flex flex-col gap-4">
        <div class="flex items-center justify-between gap-3 flex-wrap">
          <p class="text-[14px] text-ink-2 max-w-[520px]">Klik tempat untuk mengubahnya. Tempat baru baru tampil di halaman publik setelah disimpan.</p>
          <div class="flex items-center gap-2 flex-wrap justify-end">
            <CoreButton variant="ghost" class="!min-h-11 !px-4 !py-2 !text-[14px]" @click="importOpen = true">
              <i class="i-lucide-upload text-[16px]" aria-hidden="true" /> Impor
            </CoreButton>
            <CoreButton variant="primary" class="!min-h-11 !px-4 !py-2 !text-[14px]" @click="openPlace('baru')">
              <i class="i-lucide-plus text-[16px]" aria-hidden="true" /> Tambah tempat
            </CoreButton>
          </div>
        </div>
        <AdminPlaceList v-if="places.length" v-model:need="need" :places="places" @edit="openPlace" />
        <button v-else type="button" class="border border-dashed border-sand-line3 rounded-card min-h-[120px] flex flex-col items-center justify-center gap-2 text-muted transition-colors hover:border-teal-600 hover:text-teal-700" @click="openPlace('baru')">
          <i class="i-lucide-plus text-[24px]" aria-hidden="true" /> <span class="text-[14px] font-600">Tambah tempat pertama</span>
        </button>
      </div>

      <!-- Rental & open trip: providers with their pricelists and posters -->
      <AdminProviders v-if="view === 'rental'" v-model="providers" :destination-id="id" :dest-name="dest.name || 'ini'" :dest-published="!!dest.published" />

      <!-- Destinasi: the destination's own fields (v-show keeps nothing extra: the fields live on `dest`) -->
      <div v-show="view === 'destinasi'" class="flex flex-col gap-4">
      <div class="card p-[18px_20px] flex flex-col gap-3">
        <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
          <label class="flex flex-col gap-1"><span class="text-[12px] text-muted font-600">Nama destinasi</span><input v-model="dest.name" class="field !py-[9px] !font-600" placeholder="mis. Bali"></label>
          <label class="flex flex-col gap-1"><span class="text-[12px] text-muted font-600">Slug (URL)</span><input v-model="dest.slug" class="field !py-[9px] money" placeholder="bali"></label>
          <label class="flex flex-col gap-1"><span class="text-[12px] text-muted font-600">Region</span><input v-model="dest.region" class="field !py-[9px]" placeholder="Indonesia"></label>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
          <AdminImageField label="Foto destinasi (utama)" hint="Satu foto asli, sebaiknya persegi. Tampil sebagai perangko di halaman destinasi dan di peta Kurasi, dan di kartu daftar." :model-value="dest.cardImage || ''" @update:model-value="dest.cardImage = $event" />
          <AdminImageField label="Foto cadangan (opsional)" hint="Hanya dipakai kalau foto destinasi kosong." :model-value="dest.heroImage || ''" @update:model-value="dest.heroImage = $event" />
        </div>
        <label class="flex flex-col gap-1"><span class="text-[12px] text-muted font-600">Ringkasan</span><textarea v-model="dest.summary" rows="3" class="field !py-[9px] resize-none" placeholder="Sekilas tentang destinasi…" /></label>
        <div class="grid grid-cols-2 md:grid-cols-4 gap-3">
          <label class="flex flex-col gap-1"><span class="text-[12px] text-muted font-600">Waktu terbaik</span><input v-model="dest.bestTime" class="field !py-[9px]" placeholder="Apr–Okt"></label>
          <label class="flex flex-col gap-1"><span class="text-[12px] text-muted font-600">Durasi ideal</span><input v-model="dest.idealDuration" class="field !py-[9px]" placeholder="5–7 hari"></label>
          <label class="flex flex-col gap-1 col-span-2"><span class="text-[12px] text-muted font-600">Cocok untuk (koma)</span><input v-model="goodForStr" class="field !py-[9px]" placeholder="Pasangan, Keluarga, Solo"></label>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
          <label class="flex flex-col gap-1"><span class="text-[12px] text-muted font-600">Tipe perjalanan (koma)</span><input v-model="tripTypesStr" class="field !py-[9px]" placeholder="Pantai, Budaya, Kuliner"></label>
          <label class="flex flex-col gap-1"><span class="text-[12px] text-muted font-600">Alias untuk cocokkan trip (koma)</span><input v-model="aliasesStr" class="field !py-[9px]" placeholder="bali, ubud, kuta, seminyak"></label>
        </div>
        <label class="flex flex-col gap-1"><span class="text-[12px] text-muted font-600">Tips perjalanan (satu per baris)</span><textarea v-model="tipsStr" rows="3" class="field !py-[9px] resize-none" /></label>
        <label class="flex flex-col gap-1"><span class="text-[12px] text-muted font-600">Rute Kelana terkait (muncul sebagai tombol "Buat trip dari rute")</span><CoreSelect :model-value="dest.itineraryTemplateId || 'none'" :options="templateOptions" @update:model-value="dest.itineraryTemplateId = $event === 'none' ? undefined : $event" /></label>
        <div class="flex flex-wrap items-center gap-5 pt-1">
          <label class="flex items-center gap-2 text-[14px] text-ink-2 cursor-pointer"><CoreCheckbox :model-value="!!dest.published" @update:model-value="dest.published = $event" /> Tayangkan (publik)</label>
          <label class="flex items-center gap-2 text-[14px] text-ink-2 cursor-pointer"><CoreCheckbox :model-value="!!dest.featured" @update:model-value="dest.featured = $event" /> Unggulan di halaman Kurasi Kelana</label>
          <label class="flex items-center gap-2 text-[14px] text-ink-2 cursor-pointer"><CoreCheckbox :model-value="!!dest.isPublic" @update:model-value="dest.isPublic = $event" /> Destinasi publik (tanpa paket)</label>
        </div>
      </div>
        <div class="flex justify-end">
          <CoreButton variant="primary" :disabled="savingDest" @click="saveDest">{{ savingDest ? 'Menyimpan…' : 'Simpan destinasi' }}</CoreButton>
        </div>
      </div>

      <!-- kept mounted (v-show): unsaved English survives switching tabs -->
      <AdminGuideEnglish v-show="view === 'english'" :dest="dest as Destination" :places="places" @saved-dest="Object.assign(dest, $event)" @saved-places="onEnglishSaved" />

      <CoreDialog :open="!!editing" side="right" :width="720" :title="openKey === 'baru' ? 'Tempat baru' : (editing?.name || 'Tempat')" @update:open="!$event && requestClose()">
        <AdminGuidePlace
          v-if="editing"
          ref="form"
          :key="editing.id + ':' + (revs[editing.id] || 0)"
          :place="editing"
          :is-new="openKey === 'baru'"
          :busy="busy"
          bare
          @save="openKey === 'baru' ? onCreatePlace($event) : onSavePlace($event)"
          @save-add="onCreatePlace($event, true)"
          @cancel="requestClose"
          @remove="onRemovePlace(editing)"
        />
      </CoreDialog>

      <AdminPlaceImport v-model:open="importOpen" :destination-id="id" :places="places" :published="!!dest.published" @imported="onImported" />
    </template>
  </div>
</template>
