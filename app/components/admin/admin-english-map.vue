<script setup lang="ts">
import { buildExport, exportFileName, needsEnglish, parseTranslateFile, planImport, TRANSLATE_PROMPT, type ImportPlan, type ImportStatus, type MapUnit, type TranslateFile } from '~/utils/translate-file'

/**
 * The English of a route or a Kurasi destination as a map of the page: each
 * section in the order a visitor reads it, Indonesian beside English. Only
 * problems are colored: red = no English yet, orange = the Indonesian changed
 * after the English was written. The main way to fill it is the AI round
 * trip (download JSON, copy prompt, upload the answer); a cell can still be
 * edited by hand for small fixes.
 */
interface AutoRow { label: string; id: string; en: string }
const props = defineProps<{
  units: MapUnit[]
  /** what the file is for; checked on upload */
  target: { type: TranslateFile['type']; ref: string; name: string }
  /** grouping key per unit (Kurasi groups by place, not by its name) */
  groupOf?: (u: MapUnit) => string
  /** read-only rows translated by rules (price, hours…), per group */
  auto?: Record<string, AutoRow[]>
  previewHref?: string
}>()
const emit = defineEmits<{
  set: [key: string, text: string, src: string]
  apply: [entries: { key: string; text: string; src: string }[]]
}>()
const { flash } = useToast()

const groupKey = (u: MapUnit) => props.groupOf?.(u) ?? u.section
const isMissing = (u: MapUnit) => u.status === 'missing' && !u.optional
const isStale = (u: MapUnit) => u.status === 'stale'

const counts = computed(() => {
  const required = props.units.filter((u) => !(u.optional && u.status === 'missing'))
  return {
    missing: props.units.filter(isMissing).length,
    stale: props.units.filter(isStale).length,
    ready: required.filter((u) => u.status === 'done').length,
    total: required.length,
  }
})
const todo = computed(() => props.units.filter(needsEnglish).length)

const sections = computed(() => {
  const out: { key: string; name: string; units: MapUnit[]; missing: number; stale: number }[] = []
  for (const u of props.units) {
    const k = groupKey(u)
    let s = out.find((x) => x.key === k)
    if (!s) out.push((s = { key: k, name: u.section, units: [], missing: 0, stale: 0 }))
    s.units.push(u)
    if (isMissing(u)) s.missing++
    if (isStale(u)) s.stale++
  }
  return out
})
// finished sections start folded; the ones that need work stay open
const open = ref(new Set<string>())
watch(sections, (list) => { for (const s of list) if (s.missing || s.stale) open.value.add(s.key) }, { immediate: true })
function toggle(k: string) { if (!open.value.delete(k)) open.value.add(k) }
const allOpen = computed(() => sections.value.every((s) => open.value.has(s.key)))
function toggleAll() { open.value = allOpen.value ? new Set() : new Set(sections.value.map((s) => s.key)) }
function sectionNote(s: { missing: number; stale: number }) {
  const parts = []
  if (s.missing) parts.push(`${s.missing} belum ada`)
  if (s.stale) parts.push(`${s.stale} berubah`)
  return parts.join(' · ') || 'semua siap'
}

/* ---- editing one cell by hand ---- */
const editing = ref<string | null>(null)
const draft = ref('')
function edit(u: MapUnit) {
  editing.value = u.key
  draft.value = u.en?.text || ''
  nextTick(() => document.getElementById(`en-edit-${cssId(u.key)}`)?.focus())
}
function commit(u: MapUnit) {
  if (editing.value !== u.key) return
  if (draft.value.trim() !== (u.en?.text || '').trim()) emit('set', u.key, draft.value, u.src)
  editing.value = null
}
// the Indonesian changed but the English still holds
const keep = (u: MapUnit) => emit('set', u.key, u.en?.text || '', u.src)
const cssId = (k: string) => k.replace(/[^a-z0-9]/gi, '-')

/* ---- the AI round trip ---- */
function download() {
  const file = buildExport(props.target.type, props.target.ref, props.target.name, props.units)
  if (!file.items.length) { flash('Semua teks sudah punya English'); return }
  const url = URL.createObjectURL(new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = exportFileName(file)
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
async function copyPrompt() {
  try {
    await navigator.clipboard.writeText(TRANSLATE_PROMPT)
    flash('Prompt disalin. Tempel di AI chat bersama file JSON-nya.')
  } catch {
    promptOpen.value = true
  }
}
const promptOpen = ref(false)

const uploadOpen = ref(false)
const pasted = ref('')
const fileName = ref('')
const plan = ref<ImportPlan | null>(null)
const uploadError = ref('')
function resetUpload() { pasted.value = ''; fileName.value = ''; plan.value = null; uploadError.value = '' }
watch(uploadOpen, (o) => { if (!o) resetUpload() })
async function pickFile(e: Event) {
  const f = (e.target as HTMLInputElement).files?.[0]
  ;(e.target as HTMLInputElement).value = ''
  if (!f) return
  fileName.value = f.name
  pasted.value = await f.text()
  read()
}
function read() {
  plan.value = null
  uploadError.value = ''
  if (!pasted.value.trim()) return
  const parsed = parseTranslateFile(pasted.value)
  if ('error' in parsed) { uploadError.value = parsed.error; return }
  const p = planImport(parsed.file, props.units, props.target)
  if ('error' in p) { uploadError.value = p.error; return }
  plan.value = p
}
function applyPlan() {
  if (!plan.value?.apply.length) return
  emit('apply', plan.value.apply)
  flash(`${plan.value.apply.length} teks English diterapkan`)
  uploadOpen.value = false
}
const STATUS: Record<ImportStatus, { text: string; tone: string }> = {
  new: { text: 'Baru', tone: 'text-teal-700' },
  update: { text: 'Diperbarui', tone: 'text-teal-700' },
  same: { text: 'Sama, dilewati', tone: 'text-muted' },
  changed: { text: 'Indonesia sudah berubah, dilewati', tone: 'text-warn-fg' },
  empty: { text: 'English kosong, dilewati', tone: 'text-warn-fg' },
  unknown: { text: 'Teks tidak ada lagi, dilewati', tone: 'text-warn-fg' },
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <section class="card p-[18px_20px] flex flex-col gap-3" aria-labelledby="enmap-h">
      <div class="flex items-start justify-between gap-3 flex-wrap">
        <div class="min-w-0">
          <h2 id="enmap-h" class="font-display text-[18px] font-600">Versi English</h2>
          <p class="text-[13px] text-ink-2 mt-1 flex flex-wrap items-center gap-x-3 gap-y-1" role="status">
            <span v-if="counts.missing" class="inline-flex items-center gap-1"><span class="w-3 h-3 rounded-[3px] bg-[var(--missing-bg)] border border-[var(--missing-line)]" aria-hidden="true" />{{ counts.missing }} belum ada</span>
            <span v-if="counts.stale" class="inline-flex items-center gap-1"><span class="w-3 h-3 rounded-[3px] bg-warn-bg border border-warn-fg/40" aria-hidden="true" />{{ counts.stale }} Indonesia berubah</span>
            <span class="text-muted">{{ counts.ready }} dari {{ counts.total }} siap</span>
          </p>
        </div>
        <a v-if="previewHref" :href="previewHref" target="_blank" rel="noopener" class="text-[13px] font-600 text-teal-600 hover:text-teal-700 flex items-center gap-1 min-h-11">
          <i class="i-lucide-external-link text-[14px]" aria-hidden="true" /> Pratinjau English
        </a>
      </div>
      <div class="flex flex-wrap gap-2">
        <CoreButton variant="primary" class="!min-h-10 !px-4 !py-2 !text-[13px]" @click="download">
          <i class="i-lucide-download text-[15px]" aria-hidden="true" /> Unduh JSON ({{ todo }})
        </CoreButton>
        <CoreButton variant="ghost" class="!min-h-10 !px-4 !py-2 !text-[13px]" @click="copyPrompt">
          <i class="i-lucide-copy text-[15px]" aria-hidden="true" /> Salin prompt
        </CoreButton>
        <CoreButton variant="ghost" class="!min-h-10 !px-4 !py-2 !text-[13px]" @click="uploadOpen = true">
          <i class="i-lucide-upload text-[15px]" aria-hidden="true" /> Unggah hasil
        </CoreButton>
      </div>
      <p class="text-[12.5px] text-muted leading-[1.5]">
        Unduh JSON berisi teks yang belum ada atau berubah, tempel di AI chat bersama prompt-nya, lalu unggah jawabannya. Klik sel English untuk membetulkan satu teks.
      </p>
    </section>

    <p v-if="!units.length" class="card p-6 text-[14px] text-muted text-center">Belum ada teks. Isi dulu kontennya dalam bahasa Indonesia.</p>

    <div v-else class="flex justify-end -mb-2">
      <button type="button" class="text-[13px] font-600 text-teal-700 min-h-9 px-2 rounded-pill hover:bg-teal-100" @click="toggleAll">{{ allOpen ? 'Tutup semua' : 'Buka semua' }}</button>
    </div>

    <section v-for="s in sections" :key="s.key" class="card" :aria-label="s.name">
      <button
        type="button"
        class="w-full flex items-center justify-between gap-3 px-5 py-3 text-left min-h-12"
        :aria-expanded="open.has(s.key)"
        @click="toggle(s.key)"
      >
        <span class="text-[14px] font-700 text-ink min-w-0 truncate">{{ s.name }}</span>
        <span class="flex items-center gap-2 shrink-0 text-[12.5px]" :class="s.missing || s.stale ? 'text-ink-2 font-600' : 'text-muted'">
          {{ sectionNote(s) }}
          <i class="i-lucide-chevron-down text-[15px] transition-transform" :class="open.has(s.key) ? 'rotate-180' : ''" aria-hidden="true" />
        </span>
      </button>
      <div v-if="open.has(s.key)" class="px-5 pb-3">
        <div class="hidden md:grid grid-cols-[150px_minmax(0,1fr)_minmax(0,1fr)] gap-3 text-[11.5px] font-600 text-muted pb-1" aria-hidden="true">
          <span /><span>Indonesia</span><span>English</span>
        </div>
        <div
          v-for="u in s.units"
          :key="u.key"
          class="grid gap-1 md:gap-3 md:grid-cols-[150px_minmax(0,1fr)_minmax(0,1fr)] py-2 border-t border-sand-line"
          :data-en-row="u.key"
        >
          <div class="text-[12px] text-muted pt-[6px] break-words">{{ u.label }}</div>
          <div class="text-[13.5px] text-ink leading-[1.5] whitespace-pre-line break-words px-2 py-[6px]">{{ u.src }}</div>
          <div>
            <textarea
              v-if="editing === u.key"
              :id="`en-edit-${cssId(u.key)}`"
              v-model="draft"
              lang="en"
              :rows="Math.min(8, Math.max(2, u.src.split('\n').length + 1))"
              class="field resize-y text-[13.5px] leading-[1.5] w-full"
              :aria-label="`English: ${u.label}`"
              @blur="commit(u)"
              @keydown.esc="editing = null"
              @keydown.enter.meta="commit(u)"
              @keydown.enter.ctrl="commit(u)"
            />
            <button
              v-else
              type="button"
              lang="en"
              class="w-full min-h-9 text-left rounded-[8px] px-2 py-[6px] text-[13.5px] leading-[1.5] whitespace-pre-line break-words transition-colors outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
              :class="isMissing(u) ? 'bg-[var(--missing-bg)] hover:bg-[var(--missing-bg-hover)]' : isStale(u) ? 'bg-warn-bg text-ink-2 hover:brightness-[.97]' : 'hover:bg-sand-100'"
              :data-en-state="isMissing(u) ? 'missing' : isStale(u) ? 'stale' : u.status"
              :aria-label="`Ubah English: ${u.label}${isMissing(u) ? ' (belum ada)' : isStale(u) ? ' (Indonesia berubah)' : ''}`"
              @click="edit(u)"
            >{{ u.en?.text || '' }}<span v-if="!u.en?.text && u.optional" class="text-muted">Opsional, nama tempat biasanya tetap</span></button>
            <button v-if="isStale(u) && editing !== u.key" type="button" class="mt-1 min-h-8 px-2 rounded-pill text-[12px] font-600 text-teal-700 hover:bg-teal-100" @click="keep(u)">
              English ini masih benar
            </button>
          </div>
        </div>
        <div
          v-for="a in auto?.[s.key] || []"
          :key="'auto-' + a.label"
          class="grid gap-1 md:gap-3 md:grid-cols-[150px_minmax(0,1fr)_minmax(0,1fr)] py-2 border-t border-sand-line"
        >
          <div class="text-[12px] text-muted pt-[6px]">{{ a.label }}</div>
          <div class="text-[13.5px] text-ink px-2 py-[6px] break-words">{{ a.id }}</div>
          <div class="text-[13.5px] text-muted px-2 py-[6px] break-words flex gap-1" lang="en">
            <i class="i-lucide-wand-sparkles text-[13px] shrink-0 mt-[3px]" aria-label="Otomatis" />{{ a.en }}
          </div>
        </div>
      </div>
    </section>

    <!-- upload the AI's answer -->
    <CoreDialog v-model:open="uploadOpen" side="center" :width="760" title="Unggah hasil terjemahan">
      <div class="flex flex-col gap-3">
        <div class="flex flex-wrap items-center gap-2">
          <label class="inline-flex items-center gap-2 min-h-10 px-3 rounded-pill border border-sand-line2 text-[13px] font-600 text-ink-2 cursor-pointer hover:border-teal-600 focus-within:ring-2 focus-within:ring-teal-600">
            <i class="i-lucide-file-json text-[15px]" aria-hidden="true" /> {{ fileName || 'Pilih file JSON' }}
            <input type="file" accept=".json,application/json,text/plain" class="sr-only" @change="pickFile">
          </label>
          <span class="text-[13px] text-muted">atau tempel jawaban AI di bawah</span>
        </div>
        <textarea
          v-model="pasted"
          rows="5"
          class="field font-mono text-[12.5px] leading-[1.5]"
          placeholder='{ "kelana": "translate-v1", … }'
          spellcheck="false"
          aria-label="Jawaban AI (JSON)"
          @input="read"
        />
        <p v-if="uploadError" class="text-[13px] text-warn-fg font-600" role="alert">{{ uploadError }}</p>
        <template v-if="plan">
          <div class="flex flex-wrap gap-2 text-[13px] font-600" role="status">
            <span class="rounded-pill bg-teal-100 text-teal-700 px-3 py-1">{{ plan.apply.length }} akan disimpan</span>
            <span v-if="plan.counts.changed" class="rounded-pill bg-warn-bg text-ink px-3 py-1">{{ plan.counts.changed }} Indonesia berubah</span>
            <span v-if="plan.counts.empty" class="rounded-pill bg-warn-bg text-ink px-3 py-1">{{ plan.counts.empty }} kosong</span>
            <span v-if="plan.counts.unknown" class="rounded-pill bg-warn-bg text-ink px-3 py-1">{{ plan.counts.unknown }} tidak dikenal</span>
            <span v-if="plan.counts.same" class="rounded-pill bg-sand-100 text-ink-2 px-3 py-1">{{ plan.counts.same }} sama</span>
          </div>
          <div class="card overflow-x-auto max-h-[42dvh] overflow-y-auto">
            <table class="w-full min-w-[600px] text-[13px]">
              <thead class="sticky top-0 bg-white">
                <tr class="text-left text-[12px] text-muted border-b border-sand-line">
                  <th class="font-600 px-3 py-2 w-[30%]">Teks</th>
                  <th class="font-600 px-3 py-2">English dari file</th>
                  <th class="font-600 px-3 py-2 w-[150px]">Status</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="r in plan.rows" :key="r.key" class="border-b border-sand-100 last:border-0 align-top" :data-import-status="r.status">
                  <td class="px-3 py-2"><div class="text-[12px] text-muted">{{ r.section }}</div><div class="font-600">{{ r.label }}</div></td>
                  <td class="px-3 py-2 whitespace-pre-line break-words" lang="en">{{ r.en || '–' }}</td>
                  <td class="px-3 py-2 font-600" :class="STATUS[r.status].tone">{{ STATUS[r.status].text }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </template>
      </div>
      <template #footer>
        <div class="flex justify-end gap-3">
          <CoreButton variant="ghost" class="!px-4 !py-[10px] !text-[14px]" @click="uploadOpen = false">Batal</CoreButton>
          <CoreButton variant="primary" class="!px-5 !py-[10px] !text-[14px]" :disabled="!plan?.apply.length" @click="applyPlan">Terapkan ({{ plan?.apply.length || 0 }})</CoreButton>
        </div>
      </template>
    </CoreDialog>

    <!-- clipboard blocked: show the prompt to copy by hand -->
    <CoreDialog v-model:open="promptOpen" side="center" :width="640" title="Prompt untuk AI">
      <textarea readonly rows="14" class="field text-[12.5px] leading-[1.5] w-full" :value="TRANSLATE_PROMPT" aria-label="Prompt" @focus="($event.target as HTMLTextAreaElement).select()" />
    </CoreDialog>
  </div>
</template>
