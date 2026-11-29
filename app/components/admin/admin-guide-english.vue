<script setup lang="ts">
import type { Destination, DestinationEn, Place, PlaceEn } from '~/types/guide'
import { autoEnPlace, destUnits, enProgress, placeUnits, setGuideEn, type GuideUnit } from '~/utils/guide-i18n'

/**
 * "English" tab of the destination editor: the destination's and every
 * place's Indonesian next to its English. Edits stay here until "Simpan
 * English", which saves only what changed. The Indonesian is edited in the
 * Konten tab.
 */
const props = defineProps<{ dest: Destination; places: Place[] }>()
const emit = defineEmits<{ savedDest: [Destination]; savedPlaces: [Place[]] }>()
const { saveDestination, savePlace } = useGuidesAdmin()
const { flash } = useToast()

// working copies of the English, so typing doesn't touch the Konten forms
const destEn = ref<DestinationEn>(structuredClone(toRaw(props.dest.en || {})))
const placeEn = ref<Record<string, PlaceEn>>({})
const dirty = ref(new Set<string>())
function syncFrom(places: Place[]) {
  for (const p of places) if (!dirty.value.has(p.id)) placeEn.value[p.id] = structuredClone(toRaw(p.en || {}))
}
syncFrom(props.places)
watch(() => props.places, syncFrom)
watch(() => props.dest.en, (en) => { if (!dirty.value.has('dest')) destEn.value = structuredClone(toRaw(en || {})) })

const units = computed<GuideUnit[]>(() => [
  ...destUnits({ ...props.dest, en: destEn.value }),
  ...props.places.flatMap((p) => placeUnits({ ...p, en: placeEn.value[p.id] })),
])
const progress = computed(() => enProgress(units.value))

type Filter = 'todo' | 'all'
const filter = ref<Filter>(progress.value.complete ? 'all' : 'todo')
// worked on in this visit: stays listed under "to do" so it doesn't vanish mid-typing
const worked = ref(new Set<string>())
const isTodo = (u: GuideUnit) => !(u.optional && u.status === 'missing') && u.status !== 'done'
const shown = computed(() => (filter.value === 'all' ? units.value : units.value.filter((u) => isTodo(u) || worked.value.has(u.key))))
const sections = computed(() => {
  const out: { owner: string; name: string; units: GuideUnit[] }[] = []
  for (const u of shown.value) {
    const last = out[out.length - 1]
    if (last?.owner === u.owner) last.units.push(u)
    else out.push({ owner: u.owner, name: u.section, units: [u] })
  }
  return out
})

function setText(u: GuideUnit, text: string, src = u.src) {
  worked.value.add(u.key)
  dirty.value.add(u.owner)
  if (u.owner === 'dest') destEn.value = setGuideEn({ ...destEn.value }, u.field, text, src)
  else placeEn.value[u.owner] = setGuideEn({ ...(placeEn.value[u.owner] || {}) }, u.field, text, src)
}
// the Indonesian changed but the English still holds: re-anchor it to the new Indonesian
const markChecked = (u: GuideUnit) => setText(u, u.en?.text || '', u.src)

const saving = ref(false)
async function save() {
  if (!dirty.value.size || saving.value) return
  saving.value = true
  const failed: string[] = []
  const savedPlaces: Place[] = []
  try {
    for (const owner of [...dirty.value]) {
      try {
        if (owner === 'dest') {
          emit('savedDest', await saveDestination({ ...props.dest, en: destEn.value }))
        } else {
          const p = props.places.find((x) => x.id === owner)
          if (p) savedPlaces.push(await savePlace({ ...p, en: placeEn.value[owner] }))
        }
        dirty.value.delete(owner)
      } catch (e) {
        const x = e as { data?: { statusMessage?: string } }
        failed.push(x?.data?.statusMessage || owner)
      }
    }
    if (savedPlaces.length) emit('savedPlaces', savedPlaces)
    flash(failed.length ? `Sebagian gagal disimpan: ${failed[0]}` : 'English disimpan')
  } finally {
    saving.value = false
  }
}
function jumpToNext() {
  filter.value = 'todo'
  worked.value = new Set()
  nextTick(() => {
    const el = document.querySelector<HTMLElement>('[data-en-todo] textarea, [data-en-todo] input')
    el?.focus()
    el?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  })
}
// price, hours, tags and badge get their English automatically: shown, not edited
const AUTO_LABELS = { priceText: 'Perkiraan harga', openHours: 'Jam buka', tags: 'Tag', badge: 'Badge' } as const
function autoRows(owner: string) {
  const p = props.places.find((x) => x.id === owner)
  if (!p) return []
  const en = autoEnPlace(p)
  return (Object.keys(AUTO_LABELS) as (keyof typeof AUTO_LABELS)[]).flatMap((f) => {
    const id = Array.isArray(p[f]) ? (p[f] as string[]).join(', ') : String(p[f] ?? '').trim()
    if (!id) return []
    const out = Array.isArray(en[f]) ? (en[f] as string[]).join(', ') : String(en[f] ?? '')
    return [{ field: f, label: AUTO_LABELS[f], id, en: out, same: out === id }]
  })
}
const pct = computed(() => (progress.value.total ? Math.round((progress.value.done / progress.value.total) * 100) : 0))
defineExpose({ dirtyCount: computed(() => dirty.value.size) })
</script>

<template>
  <div class="flex flex-col gap-4">
    <section class="card p-[18px_20px] flex flex-col gap-3" aria-labelledby="gen-h">
      <div class="flex items-start justify-between gap-3 flex-wrap">
        <div class="min-w-0">
          <h2 id="gen-h" class="font-display text-[18px] font-600">Versi English</h2>
          <p class="text-[13px] text-muted mt-1 max-w-[62ch]">
            Ditulis tim, bukan terjemahan mesin. Nama tempat dan region opsional: isi hanya kalau memang diterjemahkan. Harga, jam buka, tag, dan badge diterjemahkan otomatis. Teks Indonesia diubah di tab Konten.
          </p>
        </div>
        <a :href="`/en/kurasi/${dest.slug}`" target="_blank" rel="noopener" class="text-[13px] font-600 text-teal-600 hover:text-teal-700 flex items-center gap-1 min-h-11">
          <i class="i-lucide-external-link text-[14px]" aria-hidden="true" /> Pratinjau English
        </a>
      </div>
      <div>
        <div class="flex items-baseline justify-between gap-3 text-[14px]">
          <span class="font-700">{{ progress.done }} dari {{ progress.total }} teks siap</span>
          <span class="money text-muted">{{ pct }}%</span>
        </div>
        <div class="mt-2"><CoreBar :pct="pct" :color="progress.complete ? '#2F6B54' : '#0E6E76'" /></div>
        <p class="flex flex-wrap gap-x-3 gap-y-1 mt-2 text-[13px]" role="status">
          <span v-if="progress.missing" class="text-warn-fg font-600">{{ progress.missing }} belum diisi</span>
          <span v-if="progress.stale" class="text-ink font-600">{{ progress.stale }} perlu dicek ulang (teks Indonesianya berubah)</span>
          <span v-if="progress.complete" class="text-teal-700 font-600 flex items-center gap-1"><i class="i-lucide-check text-[15px]" aria-hidden="true" /> Lengkap</span>
        </p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <div class="flex gap-1 p-1 rounded-pill bg-sand-100" role="radiogroup" aria-label="Tampilkan">
          <button
            v-for="[v, label] in ([['todo', `Perlu dikerjakan (${progress.missing + progress.stale})`], ['all', `Semua (${units.length})`]] as const)"
            :key="v"
            type="button"
            role="radio"
            :aria-checked="filter === v"
            class="min-h-10 px-3 rounded-pill text-[13px] font-600 transition-colors"
            :class="filter === v ? 'bg-white text-ink shadow-[0_1px_2px_rgba(16,38,43,.12)]' : 'text-ink-2 hover:text-ink'"
            @click="filter = v"
          >
            {{ label }}
          </button>
        </div>
        <CoreButton v-if="!progress.complete" variant="ghost" class="!min-h-10 !px-3 !py-2 !text-[13px]" @click="jumpToNext">
          <i class="i-lucide-arrow-down-to-line text-[15px]" aria-hidden="true" /> Ke yang belum
        </CoreButton>
      </div>
    </section>

    <p v-if="!shown.length" class="card p-6 text-[14px] text-muted text-center">
      {{ units.length ? 'Semua teks English sudah siap.' : 'Belum ada teks. Isi dulu destinasi dan tempatnya dalam bahasa Indonesia.' }}
    </p>

    <section v-for="sec in sections" :key="sec.owner" class="card p-[16px_20px]" :aria-label="sec.name">
      <h3 class="text-[14px] font-700 text-ink-2">{{ sec.name }}</h3>
      <div class="hidden md:grid grid-cols-2 gap-6 mt-3 text-[12px] font-600 text-muted" aria-hidden="true">
        <span>Indonesia</span><span>English</span>
      </div>
      <div
        v-for="u in sec.units"
        :key="u.key"
        class="grid gap-2 md:grid-cols-2 md:gap-6 py-3 border-b border-sand-line last:border-0"
        :data-en-todo="isTodo(u) ? '' : undefined"
      >
        <div class="min-w-0">
          <div class="text-[12.5px] font-600 text-ink-2">{{ u.label }}</div>
          <p class="mt-1 rounded-field bg-paper border border-sand-line px-3 py-2 text-[14px] text-ink leading-[1.5] whitespace-pre-line break-words">{{ u.src }}</p>
        </div>
        <label class="min-w-0 flex flex-col gap-1">
          <span class="flex items-center justify-between gap-2 text-[12.5px] font-600">
            <span class="text-ink-2 md:invisible">English</span>
            <span v-if="u.status === 'missing'" :class="u.optional ? 'text-muted' : 'text-warn-fg'">{{ u.optional ? 'Opsional' : 'Belum diisi' }}</span>
            <span v-else-if="u.status === 'stale'" class="text-ink flex items-center gap-1"><i class="i-lucide-refresh-cw text-[13px]" aria-hidden="true" /> ID berubah, cek ulang</span>
            <span v-else class="text-teal-700 flex items-center gap-1"><i class="i-lucide-check text-[14px]" aria-hidden="true" /> Siap</span>
          </span>
          <textarea
            v-if="u.multiline"
            :value="u.en?.text || ''"
            :rows="Math.min(8, Math.max(3, u.src.split('\n').length + 1))"
            class="field resize-y text-[14px] leading-[1.5]"
            :class="u.status === 'missing' && !u.optional ? '!border-warn-fg/50' : ''"
            lang="en"
            @input="setText(u, ($event.target as HTMLTextAreaElement).value)"
          />
          <input
            v-else
            :value="u.en?.text || ''"
            class="field text-[14px]"
            :class="u.status === 'missing' && !u.optional ? '!border-warn-fg/50' : ''"
            lang="en"
            @input="setText(u, ($event.target as HTMLInputElement).value)"
          >
          <button
            v-if="u.status === 'stale'"
            type="button"
            class="self-start min-h-10 px-3 rounded-pill text-[13px] font-600 text-teal-700 transition-colors hover:bg-teal-100"
            @click="markChecked(u)"
          >
            Sudah dicek, English tetap benar
          </button>
        </label>
      </div>
      <!-- automatic English: a preview, so the team sees what /en will show -->
      <div v-if="sec.owner !== 'dest' && autoRows(sec.owner).length" class="mt-2 rounded-field bg-sand-100/60 px-3 py-2">
        <div class="text-[12.5px] font-600 text-ink-2 flex items-center gap-1"><i class="i-lucide-wand-sparkles text-[13px]" aria-hidden="true" /> Otomatis</div>
        <dl class="mt-1 grid gap-x-4 gap-y-1 text-[13px] sm:grid-cols-[auto_1fr]">
          <template v-for="a in autoRows(sec.owner)" :key="a.field">
            <dt class="text-muted">{{ a.label }}</dt>
            <dd class="min-w-0 break-words">
              <span class="text-ink-2">{{ a.id }}</span>
              <template v-if="!a.same"> <i class="i-lucide-arrow-right text-[12px] text-muted align-[-1px]" aria-label="menjadi" /> <span class="text-ink font-600" lang="en">{{ a.en }}</span></template>
              <span v-else class="text-muted"> (tampil apa adanya)</span>
            </dd>
          </template>
        </dl>
      </div>
    </section>

    <!-- one save for everything typed here; stays in reach while scrolling -->
    <div v-if="dirty.size" class="sticky bottom-[calc(12px+var(--safe-b))] z-10 self-end card shadow-lift p-2 pl-4 flex items-center gap-3">
      <span class="text-[13px] font-600 text-ink-2">{{ dirty.size }} bagian berubah</span>
      <CoreButton variant="primary" class="!min-h-11 !px-5 !py-2 !text-[14px]" :disabled="saving" @click="save">{{ saving ? 'Menyimpan…' : 'Simpan English' }}</CoreButton>
    </div>
  </div>
</template>
