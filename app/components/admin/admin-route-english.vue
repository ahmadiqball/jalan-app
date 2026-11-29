<script setup lang="ts">
import type { RouteEn, Trip } from '~/types/domain'
import { confirmEnText, routeProgress, routeUnits, setEnText, type TxUnit } from '~/utils/route-i18n'

/**
 * "English" tab of the route editor: every Indonesian text of the route next
 * to its English copy. The Indonesian is read-only here (edit it in the other
 * tabs); the English is written by the team. Shows what's missing, and what
 * went stale because the Indonesian changed after the English was written.
 */
const props = defineProps<{ trip: Trip }>()
const trips = useTripsStore()

const units = computed(() => routeUnits(props.trip))
const progress = computed(() => routeProgress(props.trip))
type Filter = 'todo' | 'all'
const filter = ref<Filter>(progress.value.complete ? 'all' : 'todo')
// texts worked on in this visit stay on the "to do" list, so a field doesn't vanish mid-typing
const worked = ref(new Set<string>())
const shown = computed(() => (filter.value === 'all' ? units.value : units.value.filter((u) => u.status !== 'done' || worked.value.has(u.key))))
// group by section, keeping page order
const sections = computed(() => {
  const out: { name: string; units: TxUnit[] }[] = []
  for (const u of shown.value) {
    const last = out[out.length - 1]
    if (last?.name === u.section) last.units.push(u)
    else out.push({ name: u.section, units: [u] })
  }
  return out
})

function write(fn: (en: RouteEn) => RouteEn) {
  const en = fn(structuredClone(toRaw(props.trip.en || {})))
  trips.updateTrip(props.trip.id, { en })
}
function setText(u: TxUnit, text: string) {
  worked.value.add(u.key)
  write((en) => setEnText(en, u.key, text, u.src))
}
function markChecked(u: TxUnit) {
  worked.value.add(u.key)
  write((en) => confirmEnText(en, u.key, u.src))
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
const pct = computed(() => (progress.value.total ? Math.round((progress.value.done / progress.value.total) * 100) : 0))
const previewHref = computed(() => `/en/rute/${routeSlug(props.trip)}`)
</script>

<template>
  <div class="flex flex-col gap-4">
    <!-- how far along the English is -->
    <section class="card p-[18px_20px] flex flex-col gap-3" aria-labelledby="en-h">
      <div class="flex items-start justify-between gap-3 flex-wrap">
        <div class="min-w-0">
          <h2 id="en-h" class="font-display text-[18px] font-600">Versi English</h2>
          <p class="text-[13px] text-muted mt-1 max-w-[62ch]">
            Ditulis tim, bukan terjemahan mesin. Tampil untuk pengunjung yang memilih English. Nama tempat tidak perlu diterjemahkan. Teks Indonesia diubah di tab lain.
          </p>
        </div>
        <a :href="previewHref" target="_blank" rel="noopener" class="text-[13px] font-600 text-teal-600 hover:text-teal-700 flex items-center gap-1 min-h-11">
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
            v-for="[v, label] in ([['todo', `Perlu dikerjakan (${progress.missing + progress.stale})`], ['all', `Semua (${progress.total})`]] as const)"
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
      {{ units.length ? 'Semua teks English sudah siap.' : 'Belum ada teks. Isi dulu nama, cerita, dan aktivitas rute dalam bahasa Indonesia.' }}
    </p>

    <!-- one card per section, ID | EN side by side on wide screens -->
    <section v-for="sec in sections" :key="sec.name" class="card p-[16px_20px]" :aria-label="sec.name">
      <h3 class="text-[14px] font-700 text-ink-2">{{ sec.name }}</h3>
      <div class="hidden md:grid grid-cols-2 gap-6 mt-3 text-[12px] font-600 text-muted" aria-hidden="true">
        <span>Indonesia</span><span>English</span>
      </div>
      <div
        v-for="u in sec.units"
        :key="u.key"
        class="grid gap-2 md:grid-cols-2 md:gap-6 py-3 border-b border-sand-line last:border-0"
        :data-en-todo="u.status !== 'done' ? '' : undefined"
      >
        <!-- the Indonesian, as reference -->
        <div class="min-w-0">
          <div class="text-[12.5px] font-600 text-ink-2">{{ u.label }}</div>
          <p class="mt-1 rounded-field bg-paper border border-sand-line px-3 py-2 text-[14px] text-ink leading-[1.5] whitespace-pre-line break-words">{{ u.src }}</p>
        </div>
        <!-- the English -->
        <label class="min-w-0 flex flex-col gap-1">
          <span class="flex items-center justify-between gap-2 text-[12.5px] font-600">
            <span class="text-ink-2 md:invisible">English</span>
            <span v-if="u.status === 'missing'" class="text-warn-fg">Belum diisi</span>
            <span v-else-if="u.status === 'stale'" class="text-ink flex items-center gap-1"><i class="i-lucide-refresh-cw text-[13px]" aria-hidden="true" /> ID berubah, cek ulang</span>
            <span v-else class="text-teal-700 flex items-center gap-1"><i class="i-lucide-check text-[14px]" aria-hidden="true" /> Siap</span>
          </span>
          <textarea
            v-if="u.multiline"
            :value="u.en?.text || ''"
            :rows="Math.min(8, Math.max(3, u.src.split('\n').length + 1))"
            class="field resize-y text-[14px] leading-[1.5]"
            :class="u.status === 'missing' ? '!border-warn-fg/50' : ''"
            :placeholder="u.key === 'reasons' ? 'One reason per line' : 'English copy'"
            lang="en"
            @input="setText(u, ($event.target as HTMLTextAreaElement).value)"
          />
          <input
            v-else
            :value="u.en?.text || ''"
            class="field text-[14px]"
            :class="u.status === 'missing' ? '!border-warn-fg/50' : ''"
            placeholder="English copy"
            lang="en"
            @input="setText(u, ($event.target as HTMLInputElement).value)"
          >
          <span v-if="u.key === 'reasons' && u.en?.text && u.en.text.split('\n').filter((x) => x.trim()).length !== u.src.split('\n').length" class="text-[12px] text-muted">
            Versi Indonesia punya {{ u.src.split('\n').length }} alasan, English {{ u.en.text.split('\n').filter((x) => x.trim()).length }}.
          </span>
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
    </section>
  </div>
</template>
