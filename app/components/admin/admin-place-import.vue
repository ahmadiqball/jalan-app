<script setup lang="ts">
import type { Place } from '~/types/guide'
import { PLACE_TYPES, placeTypeLabel } from '~/utils/guide'
import { buildImport, placeTemplateCsv, MAX_ROWS, type ImportPlan, type ImportRow } from '~/utils/place-import'

/**
 * Bulk import of places for a destination: paste cells from Excel / Google
 * Sheets or upload a CSV, check a preview, then save. Photos are not imported.
 * Rows with a problem are skipped; a failed save can be retried on its own.
 */
const props = defineProps<{ open: boolean; destinationId: string; places: Place[]; published?: boolean }>()
const emit = defineEmits<{ 'update:open': [boolean]; imported: [Place[]] }>()
const { savePlace } = useGuidesAdmin()
const { flash } = useToast()

type Step = 'input' | 'preview' | 'running' | 'result'
const step = ref<Step>('input')
const text = ref('')
const fileName = ref('')
const fileInput = ref<HTMLInputElement | null>(null)
const plan = ref<ImportPlan | null>(null)
const problem = ref('')
const done = ref(0)
const total = ref(0)
const savedCount = ref(0)
const failed = ref<{ row: ImportRow; message: string }[]>([])

const rid = () => Math.random().toString(36).slice(2, 8)

function reset() {
  step.value = 'input'
  text.value = ''
  fileName.value = ''
  plan.value = null
  problem.value = ''
  done.value = total.value = savedCount.value = 0
  failed.value = []
}
watch(() => props.open, (o) => { if (o) reset() })
// closing is blocked while saving, so a half-finished import is never abandoned
function onOpen(v: boolean) {
  if (!v && step.value === 'running') return
  emit('update:open', v)
}

async function onPickFile(e: Event) {
  const input = e.target as HTMLInputElement
  const f = input.files?.[0]
  input.value = ''
  if (!f) return
  if (f.size > 2_000_000) { problem.value = 'File terlalu besar (maks 2 MB)'; return }
  text.value = await f.text()
  fileName.value = f.name
  problem.value = ''
}

function downloadTemplate() {
  const url = URL.createObjectURL(new Blob([placeTemplateCsv()], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = 'templat-impor-tempat.csv'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function toPreview() {
  const p = buildImport(text.value, {
    destinationId: props.destinationId,
    existing: props.places,
    types: PLACE_TYPES,
    newId: () => 'pl-' + rid(),
  })
  if (p.fatal) { problem.value = p.fatal; return }
  problem.value = ''
  plan.value = p
  step.value = 'preview'
}

const rows = computed(() => plan.value?.rows ?? [])
const counts = computed(() => ({
  fresh: rows.value.filter((r) => r.status === 'new').length,
  update: rows.value.filter((r) => r.status === 'update').length,
  error: rows.value.filter((r) => r.status === 'error').length,
}))
const importable = computed(() => rows.value.filter((r) => r.place))
// English after this import, and photos (never imported): both are follow-up work for the admin
const enIncomplete = computed(() => importable.value.filter((r) => r.en && r.en.done < r.en.total).length)
const noPhoto = computed(() => importable.value.filter((r) => !r.place?.gallery?.length).length)

const errMsg = (e: unknown) => {
  const x = e as { data?: { statusMessage?: string }; statusMessage?: string }
  return x?.data?.statusMessage || x?.statusMessage || 'Gagal menyimpan'
}

// four saves at a time: quick enough for 100+ rows without flooding the API
async function run(list: ImportRow[]) {
  step.value = 'running'
  total.value = list.length
  done.value = 0
  failed.value = []
  const out: (Place | undefined)[] = new Array(list.length)
  let next = 0
  async function worker() {
    while (next < list.length) {
      const i = next++
      const row = list[i]!
      try { out[i] = await savePlace(row.place!) }
      catch (e) { failed.value.push({ row, message: errMsg(e) }) }
      done.value++
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, list.length) }, worker))

  const saved = out.filter((p): p is Place => !!p)
  const created = list.filter((r, i) => out[i] && r.status === 'new').length
  savedCount.value = saved.length
  // hand over what was saved right away, so a retry sees those places as existing
  if (saved.length) emit('imported', saved)
  if (!failed.value.length) {
    const missing = saved.filter((p) => !p.gallery?.length).length
    flash(`${saved.length} tempat diimpor (${created} baru, ${saved.length - created} diperbarui)` + (missing ? `. ${missing} belum punya foto, tambahkan lewat kartu tempat.` : ''))
    emit('update:open', false)
    return
  }
  step.value = 'result'
}
const retryFailed = () => run(failed.value.map((f) => f.row))
</script>

<template>
  <CoreDialog :open="open" side="center" :width="840" title="Impor tempat" @update:open="onOpen">
    <!-- 1. paste or upload -->
    <div v-if="step === 'input'" class="flex flex-col gap-4">
      <p class="text-[14px] text-ink-2">
        Masukkan banyak tempat sekaligus. Foto tidak ikut diimpor, tambahkan lewat kartu tempat setelahnya.
      </p>
      <p v-if="published" class="flex items-start gap-2 bg-warn-bg text-warn-fg rounded-card px-4 py-3 text-[14px]" role="note">
        <i class="i-lucide-alert-triangle text-[16px] mt-[2px] shrink-0" aria-hidden="true" />
        <span>Destinasi ini sudah tayang. Tempat yang diimpor langsung terlihat publik.</span>
      </p>

      <div class="flex flex-wrap items-center gap-2">
        <CoreButton variant="ghost" class="!min-h-11 !px-4 !py-2 !text-[14px]" @click="downloadTemplate">
          <i class="i-lucide-download text-[16px]" aria-hidden="true" /> Unduh templat
        </CoreButton>
        <CoreButton variant="ghost" class="!min-h-11 !px-4 !py-2 !text-[14px]" @click="fileInput?.click()">
          <i class="i-lucide-upload text-[16px]" aria-hidden="true" /> Unggah CSV
        </CoreButton>
        <span v-if="fileName" class="text-[14px] text-muted truncate">{{ fileName }}</span>
        <input ref="fileInput" type="file" accept=".csv,.tsv,.txt,text/csv" class="hidden" @change="onPickFile">
      </div>

      <label class="flex flex-col gap-2">
        <span class="text-[14px] font-600 text-ink-2">Atau tempel dari Excel / Google Sheets, termasuk baris judul kolom</span>
        <textarea
          v-model="text"
          rows="9"
          spellcheck="false"
          class="field font-mono text-[14px] resize-y"
          :aria-invalid="!!problem || undefined"
          placeholder="nama&#9;jenis&#9;area&#9;harga&#9;tag …"
          @input="problem = ''"
        />
      </label>
      <p v-if="problem" class="text-[14px] text-warn-fg" role="alert">{{ problem }}</p>

      <details class="text-[14px] text-ink-2">
        <summary class="cursor-pointer min-h-11 flex items-center font-600">Format kolom</summary>
        <ul class="flex flex-col gap-1 pb-2 pl-5 list-disc">
          <li>Hanya <span class="font-600">nama</span> yang wajib. Urutan kolom bebas, asal judulnya sama dengan templat.</li>
          <li><span class="font-600">jenis</span>: {{ PLACE_TYPES.map((t) => t.label).join(', ') }}. Kosong dianggap Aktivitas.</li>
          <li><span class="font-600">tag</span>, <span class="font-600">tips</span>, dan <span class="font-600">good_to_know</span> berisi beberapa isian: pisahkan dengan titik koma (;).</li>
          <li>Versi English diisi di kolom berakhiran <span class="font-600">_en</span> di sebelah kolom Indonesianya (mis. <span class="font-600">tentang_en</span>). Kosong = English yang lama tetap. <span class="font-600">nama_en</span> opsional, isi hanya kalau namanya diterjemahkan (mis. Pantai Pink → Pink Beach). Harga, tag, jam buka, dan badge tidak perlu kolom English: diterjemahkan otomatis (mis. Rp 75.000 per orang → Rp 75,000 per person).</li>
          <li><span class="font-600">lat</span> dan <span class="font-600">lng</span> diisi berpasangan.</li>
          <li>Tempat dengan nama yang sudah ada di destinasi ini diperbarui, bukan digandakan. Sel kosong tidak menimpa isi yang lama, dan foto tidak diubah.</li>
          <li>Kolom foto atau kolom yang tidak dikenal diabaikan. Maksimal {{ MAX_ROWS }} baris sekali impor.</li>
          <li>Kalau menyimpan dari Excel, pilih CSV UTF-8 supaya huruf berakson tidak rusak.</li>
        </ul>
      </details>
    </div>

    <!-- 2. preview -->
    <div v-else-if="step === 'preview' && plan" class="flex flex-col gap-3">
      <p class="text-[14px]" aria-live="polite">
        <span class="font-600">{{ rows.length }} baris:</span>
        {{ counts.fresh }} baru, {{ counts.update }} diperbarui<span v-if="counts.error" class="text-warn-fg font-600">, {{ counts.error }} bermasalah dan akan dilewati</span>
      </p>
      <p v-if="plan.ignored.length" class="text-[14px] text-muted">Kolom yang diabaikan: {{ plan.ignored.join(', ') }}</p>
      <ul v-if="enIncomplete || noPhoto" class="flex flex-col gap-1 text-[14px] text-ink-2" role="note">
        <li v-if="enIncomplete" class="flex items-start gap-2">
          <i class="i-lucide-languages text-[16px] text-ink-2 mt-[2px] shrink-0" aria-hidden="true" />
          <span>{{ enIncomplete }} tempat belum lengkap English-nya. Lengkapi lewat kolom <span class="font-600">_en</span> atau tab <span class="font-600">English</span> setelah impor.</span>
        </li>
        <li v-if="noPhoto" class="flex items-start gap-2">
          <i class="i-lucide-image-off text-[16px] text-ink-2 mt-[2px] shrink-0" aria-hidden="true" />
          <span>{{ noPhoto }} tempat belum punya foto. Foto tidak ikut diimpor, tambahkan lewat kartu tempat.</span>
        </li>
      </ul>
      <p v-if="published" class="flex items-start gap-2 bg-warn-bg text-warn-fg rounded-card px-4 py-3 text-[14px]" role="note">
        <i class="i-lucide-alert-triangle text-[16px] mt-[2px] shrink-0" aria-hidden="true" />
        <span>Destinasi ini sudah tayang. Tempat yang diimpor langsung terlihat publik.</span>
      </p>

      <div class="max-h-[44dvh] overflow-auto border border-sand-line rounded-card bg-white">
        <table class="w-full border-collapse text-[14px]">
          <thead class="sticky top-0 bg-paper text-muted text-left">
            <tr>
              <th scope="col" class="font-400 px-3 py-2 w-10">#</th>
              <th scope="col" class="font-400 px-3 py-2">Status</th>
              <th scope="col" class="font-400 px-3 py-2">Nama</th>
              <th scope="col" class="font-400 px-3 py-2">Jenis</th>
              <th scope="col" class="font-400 px-3 py-2">Area</th>
              <th scope="col" class="font-400 px-3 py-2 whitespace-nowrap">English</th>
              <th scope="col" class="font-400 px-3 py-2">Catatan</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="r in rows" :key="r.line" class="border-t border-sand-line align-top" :class="r.status === 'error' ? 'bg-warn-bg/40' : ''">
              <td class="px-3 py-2 text-muted money">{{ r.line }}</td>
              <td class="px-3 py-2 whitespace-nowrap font-600">
                <span v-if="r.status === 'new'" class="inline-flex items-center gap-1 text-teal-700"><i class="i-lucide-plus text-[14px]" aria-hidden="true" /> Baru</span>
                <span v-else-if="r.status === 'update'" class="inline-flex items-center gap-1 text-ink-2"><i class="i-lucide-refresh-cw text-[14px]" aria-hidden="true" /> Diperbarui</span>
                <span v-else class="inline-flex items-center gap-1 text-warn-fg"><i class="i-lucide-alert-circle text-[14px]" aria-hidden="true" /> Dilewati</span>
              </td>
              <td class="px-3 py-2 font-600">{{ r.name || '(kosong)' }}</td>
              <td class="px-3 py-2 whitespace-nowrap">{{ r.type ? placeTypeLabel(r.type) : '' }}</td>
              <td class="px-3 py-2">{{ r.area }}</td>
              <td class="px-3 py-2 whitespace-nowrap money" :class="r.en && r.en.done === r.en.total ? 'text-teal-700 font-600' : 'text-ink-2'">
                <template v-if="r.en">{{ r.en.done }}/{{ r.en.total }}</template>
              </td>
              <td class="px-3 py-2 text-warn-fg">
                <template v-if="r.errors.length"><span v-for="(m, i) in r.errors" :key="i" class="block">{{ m }}</span></template>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- 3. saving -->
    <div v-else-if="step === 'running'" class="flex flex-col gap-3 py-6" role="status" aria-live="polite">
      <p class="text-[14px]">Mengimpor {{ done }} dari {{ total }}…</p>
      <CoreBar :pct="total ? (done / total) * 100 : 0" />
    </div>

    <!-- 4. some saves failed -->
    <div v-else class="flex flex-col gap-3">
      <p class="text-[14px]" role="status">
        <span class="font-600">{{ savedCount }} tempat</span> berhasil diimpor, <span class="font-600 text-warn-fg">{{ failed.length }} gagal</span>.
      </p>
      <ul class="flex flex-col gap-1 text-[14px]">
        <li v-for="f in failed" :key="f.row.line" class="flex gap-2">
          <i class="i-lucide-alert-circle text-warn-fg text-[16px] mt-[2px] shrink-0" aria-hidden="true" />
          <span><span class="font-600">Baris {{ f.row.line }}, {{ f.row.name }}:</span> {{ f.message }}</span>
        </li>
      </ul>
    </div>

    <template #footer>
      <div class="flex justify-end gap-3 flex-wrap">
        <template v-if="step === 'input'">
          <CoreButton variant="ghost" class="!min-h-11 !px-4 !py-2 !text-[14px]" @click="emit('update:open', false)">Batal</CoreButton>
          <CoreButton variant="primary" class="!min-h-11 !px-5 !py-2 !text-[14px]" :disabled="!text.trim()" @click="toPreview">Lanjut ke pratinjau</CoreButton>
        </template>
        <template v-else-if="step === 'preview'">
          <CoreButton variant="ghost" class="!min-h-11 !px-4 !py-2 !text-[14px]" @click="step = 'input'">Ubah data</CoreButton>
          <CoreButton variant="primary" class="!min-h-11 !px-5 !py-2 !text-[14px]" :disabled="!importable.length" @click="run(importable)">
            Impor {{ importable.length }} tempat
          </CoreButton>
        </template>
        <template v-else-if="step === 'running'">
          <CoreButton variant="primary" class="!min-h-11 !px-5 !py-2 !text-[14px]" disabled>Mengimpor…</CoreButton>
        </template>
        <template v-else>
          <CoreButton variant="ghost" class="!min-h-11 !px-4 !py-2 !text-[14px]" @click="emit('update:open', false)">Tutup</CoreButton>
          <CoreButton variant="primary" class="!min-h-11 !px-5 !py-2 !text-[14px]" @click="retryFailed">Coba lagi yang gagal</CoreButton>
        </template>
      </div>
    </template>
  </CoreDialog>
</template>
