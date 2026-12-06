<script setup lang="ts">
import type { Place } from '~/types/guide'
import { PLACE_TYPES, areaGroups, placeTypeLabel } from '~/utils/guide'
import { enProgress, placeUnits } from '~/utils/guide-i18n'

/**
 * Every place of a destination as a table that stays usable at hundreds of rows:
 * search, filters (type, area, what still needs work), sortable columns, and
 * either grouped by area (each group folds) or flat with pages of 25.
 * Clicking a row asks the page to open that place (`edit`).
 */
const props = defineProps<{ places: Place[] }>()
const need = defineModel<'' | 'foto' | 'pin' | 'en'>('need', { default: '' })
const emit = defineEmits<{ edit: [string] }>()

type Row = { p: Place; area: string; photos: number; pin: boolean; enTodo: number; search: string }
const rows = computed<Row[]>(() => {
  const groups = areaGroups(props.places.map((p) => p.area))
  return props.places.map((p, i) => {
    const pr = enProgress(placeUnits(p))
    return {
      p,
      area: groups[i] || 'Tanpa area',
      photos: p.gallery?.length || 0,
      pin: p.lat != null && p.lng != null,
      enTodo: pr.missing + pr.stale,
      search: [p.name, p.area, p.shortDesc, ...(p.tags || [])].join(' ').toLowerCase(),
    }
  })
})

const q = ref('')
const type = ref('')
const area = ref('')
const areas = computed(() => {
  const n = new Map<string, number>()
  for (const r of rows.value) n.set(r.area, (n.get(r.area) || 0) + 1)
  return [...n.entries()].sort((a, b) => b[1] - a[1])
})
const counts = computed(() => ({
  foto: rows.value.filter((r) => !r.photos).length,
  pin: rows.value.filter((r) => !r.pin).length,
  en: rows.value.filter((r) => r.enTodo).length,
}))
const NEEDS = [['foto', 'Tanpa foto'], ['pin', 'Tanpa pin peta'], ['en', 'English belum']] as const

const filtered = computed(() => {
  const words = q.value.trim().toLowerCase().split(/\s+/).filter(Boolean)
  return rows.value.filter((r) =>
    (!type.value || r.p.type === type.value)
    && (!area.value || r.area === area.value)
    && (need.value !== 'foto' || !r.photos)
    && (need.value !== 'pin' || !r.pin)
    && (need.value !== 'en' || r.enTodo > 0)
    && words.every((w) => r.search.includes(w)))
})

/* sorting */
type SortKey = 'name' | 'type' | 'area' | 'price' | 'photos' | 'pin' | 'en'
const sort = ref<{ key: SortKey; dir: 1 | -1 }>({ key: 'name', dir: 1 })
const priceOf = (p: Place) => { const m = (p.priceText || '').match(/[\d.,]+/); return m ? Number(m[0].replace(/[.,]/g, '')) : Infinity }
const val: Record<SortKey, (r: Row) => string | number> = {
  name: (r) => r.p.name.toLowerCase(),
  type: (r) => placeTypeLabel(r.p.type),
  area: (r) => r.area,
  price: (r) => priceOf(r.p),
  photos: (r) => r.photos,
  pin: (r) => (r.pin ? 1 : 0),
  en: (r) => r.enTodo,
}
const sorted = computed(() => {
  const f = val[sort.value.key]
  return [...filtered.value].sort((a, b) => {
    const x = f(a), y = f(b)
    return (x < y ? -1 : x > y ? 1 : a.p.name.localeCompare(b.p.name)) * sort.value.dir
  })
})
function sortBy(key: SortKey) {
  sort.value = sort.value.key === key ? { key, dir: sort.value.dir === 1 ? -1 : 1 } : { key, dir: 1 }
}
const ariaSort = (key: SortKey) => (sort.value.key === key ? (sort.value.dir === 1 ? 'ascending' : 'descending') : 'none')

/* grouped by area, or flat with pages */
const grouped = ref(true)
const groups = computed(() => {
  const m = new Map<string, Row[]>()
  for (const r of sorted.value) m.set(r.area, [...(m.get(r.area) || []), r])
  return [...m.entries()].sort((a, b) => b[1].length - a[1].length)
})
const folded = ref(new Set<string>())
function toggleGroup(a: string) {
  const s = new Set(folded.value)
  if (s.has(a)) s.delete(a); else s.add(a)
  folded.value = s
}
const PER = 25
const page = ref(1)
const pages = computed(() => Math.max(1, Math.ceil(sorted.value.length / PER)))
const pageRows = computed(() => sorted.value.slice((page.value - 1) * PER, page.value * PER))
watch([q, type, area, need, grouped], () => { page.value = 1 })
watch(pages, (n) => { if (page.value > n) page.value = n })

const anyFilter = computed(() => !!(q.value || type.value || area.value || need.value))
function clearFilters() { q.value = ''; type.value = ''; area.value = ''; need.value = '' }

const COLS: [SortKey, string, string][] = [
  ['name', 'Nama', ''], ['type', 'Jenis', 'hide-sm'], ['area', 'Area', 'hide-md'], ['price', 'Harga', 'hide-md'],
  ['photos', 'Foto', 'hide-sm'], ['pin', 'Peta', 'hide-sm'], ['en', 'English', 'hide-sm'],
]
// grouped rows already say their area
const cols = computed(() => (grouped.value ? COLS.filter((c) => c[0] !== 'area') : COLS))
const typeOptions = [{ value: 'all', label: 'Semua jenis' }, ...PLACE_TYPES.map((t) => ({ value: t.id, label: t.label }))]
const areaOptions = computed(() => [{ value: 'all', label: 'Semua area' }, ...areas.value.map(([a, n]) => ({ value: a, label: `${a} (${n})` }))])
</script>

<template>
  <div class="flex flex-col gap-3">
    <!-- find -->
    <div class="flex flex-wrap items-center gap-2">
      <label class="pl-search">
        <i class="i-lucide-search text-[16px] text-muted" aria-hidden="true" />
        <input v-model="q" type="search" placeholder="Cari nama, area, tag…" aria-label="Cari tempat">
      </label>
      <div class="pl-select"><CoreSelect small class="!w-full" :model-value="type || 'all'" :options="typeOptions" aria-label="Jenis" @update:model-value="type = $event === 'all' ? '' : $event" /></div>
      <div class="pl-select"><CoreSelect small class="!w-full" :model-value="area || 'all'" :options="areaOptions" aria-label="Area" @update:model-value="area = $event === 'all' ? '' : $event" /></div>
    </div>
    <div class="flex flex-wrap items-center gap-2">
      <span class="text-[12px] font-700 text-muted uppercase tracking-[.1em]">Perlu dikerjakan</span>
      <button
        v-for="[k, label] in NEEDS"
        :key="k"
        type="button"
        class="pl-chip"
        :class="{ on: need === k }"
        :aria-pressed="need === k"
        :disabled="!counts[k] && need !== k"
        @click="need = need === k ? '' : k"
      >{{ label }} <b>{{ counts[k] }}</b></button>
      <span class="flex-1" />
      <label class="flex items-center gap-2 text-[13px] font-600 text-ink-2 cursor-pointer"><CoreCheckbox v-model="grouped" /> Kelompokkan per area</label>
    </div>

    <div class="flex items-center justify-between text-[13px] text-muted">
      <span>{{ filtered.length === rows.length ? `${rows.length} tempat` : `${filtered.length} dari ${rows.length} tempat` }}</span>
      <button v-if="anyFilter" type="button" class="font-600 text-teal-700 hover:underline" @click="clearFilters">Hapus filter</button>
    </div>

    <div v-if="!filtered.length" class="pl-empty">
      <i class="i-lucide-search-x text-[22px]" aria-hidden="true" />
      <span>Tidak ada tempat yang cocok.</span>
    </div>

    <div v-else class="pl-wrap">
      <table class="pl-table">
        <thead>
          <tr>
            <th class="pl-th-img"><span class="sr-only">Foto</span></th>
            <th v-for="[k, label, cls] in cols" :key="k" :class="cls" :aria-sort="ariaSort(k)" scope="col">
              <button type="button" class="pl-sort" @click="sortBy(k)">
                {{ label }}<i :class="sort.key === k ? (sort.dir === 1 ? 'i-lucide-arrow-up' : 'i-lucide-arrow-down') : 'i-lucide-arrow-up-down opacity-40'" class="text-[12px]" aria-hidden="true" />
              </button>
            </th>
          </tr>
        </thead>
        <template v-if="grouped">
          <tbody v-for="[a, list] in groups" :key="a">
            <tr class="pl-group">
              <th :colspan="cols.length + 1" scope="rowgroup">
                <button type="button" class="pl-group-btn" :aria-expanded="!folded.has(a)" @click="toggleGroup(a)">
                  <i class="i-lucide-chevron-down text-[16px] transition-transform" :class="folded.has(a) && '-rotate-90'" aria-hidden="true" />
                  {{ a }} <span class="text-muted font-600">{{ list.length }} tempat</span>
                </button>
              </th>
            </tr>
            <template v-if="!folded.has(a)">
              <AdminPlaceRow v-for="r in list" :key="r.p.id" :r="r" no-area @edit="emit('edit', $event)" />
            </template>
          </tbody>
        </template>
        <tbody v-else>
          <AdminPlaceRow v-for="r in pageRows" :key="r.p.id" :r="r" @edit="emit('edit', $event)" />
        </tbody>
      </table>
    </div>

    <div v-if="!grouped && pages > 1" class="flex items-center justify-between text-[13px] text-muted">
      <span>{{ (page - 1) * PER + 1 }}–{{ Math.min(page * PER, sorted.length) }} dari {{ sorted.length }}</span>
      <div class="flex items-center gap-1">
        <button type="button" class="pl-page" :disabled="page === 1" aria-label="Halaman sebelumnya" @click="page--"><i class="i-lucide-chevron-left text-[16px]" /></button>
        <button v-for="n in pages" :key="n" type="button" class="pl-page" :class="{ on: n === page }" :aria-current="n === page ? 'page' : undefined" @click="page = n">{{ n }}</button>
        <button type="button" class="pl-page" :disabled="page === pages" aria-label="Halaman berikutnya" @click="page++"><i class="i-lucide-chevron-right text-[16px]" /></button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.pl-search { flex: 1 1 260px; display: flex; align-items: center; gap: 8px; min-height: 42px; padding: 0 12px; background: #fff; border: 1px solid var(--sand-line-2); border-radius: 12px; }
.pl-search:focus-within { border-color: var(--teal-600); box-shadow: 0 0 0 3px rgb(14 110 118 / .15); }
.pl-search input { flex: 1; min-width: 0; border: 0; outline: 0; background: transparent; font-size: 14px; }
.pl-select { width: 190px; }
.pl-select > :deep(button) { width: 100%; }
.pl-chip { display: inline-flex; align-items: center; gap: 6px; min-height: 34px; padding: 0 12px; border-radius: 999px; font-size: 13px; font-weight: 600; background: #fff; border: 1px solid var(--sand-line-2); color: var(--ink-2); transition: background .15s, border-color .15s; }
.pl-chip b { font-weight: 800; color: var(--warn-fg); }
.pl-chip:hover:not(:disabled) { border-color: var(--teal-600); }
.pl-chip.on { background: var(--ink); border-color: var(--ink); color: #fff; }
.pl-chip.on b { color: #F6C453; }
.pl-chip:disabled { opacity: .5; }
.pl-empty { display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 36px 16px; color: var(--ink-2); background: #fff; border: 1px dashed var(--sand-line-3); border-radius: 14px; font-size: 14px; }
.pl-wrap { background: #fff; border: 1px solid var(--sand-line-2); border-radius: 14px; overflow: hidden; }
.pl-table { width: 100%; border-collapse: collapse; font-size: 14px; }
.pl-table thead th { background: #FCFBF7; border-bottom: 1px solid var(--sand-line-2); text-align: left; padding: 0; }
.pl-th-img { width: 56px; }
.pl-sort { display: inline-flex; align-items: center; gap: 4px; width: 100%; padding: 10px 10px; font-size: 11.5px; font-weight: 800; letter-spacing: .08em; text-transform: uppercase; color: #5E6E71; white-space: nowrap; }
.pl-sort:hover { color: var(--ink); }
.pl-group th { padding: 0; background: var(--paper); border-top: 1px solid var(--sand-line-2); border-bottom: 1px solid var(--sand-line); }
.pl-group-btn { display: flex; align-items: center; gap: 6px; width: 100%; padding: 9px 12px; font-size: 14px; font-weight: 700; color: var(--ink); text-align: left; }
.pl-group-btn:hover { background: var(--sand-100); }
.pl-page { min-width: 34px; height: 34px; border-radius: 10px; display: inline-grid; place-items: center; font-weight: 600; color: var(--ink-2); }
.pl-page:hover:not(:disabled) { background: var(--sand-100); }
.pl-page.on { background: var(--ink); color: #fff; }
.pl-page:disabled { opacity: .4; }
@media (max-width: 900px) { .pl-table :deep(.hide-md) { display: none; } }
@media (max-width: 640px) { .pl-table :deep(.hide-sm) { display: none; } .pl-select { flex: 1 1 140px; width: auto; } }
</style>
