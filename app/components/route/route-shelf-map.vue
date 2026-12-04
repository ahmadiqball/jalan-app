<script setup lang="ts">
import type { Trip } from '~/types/domain'
import type { MapPin } from '~/components/maps/maps-canvas.vue'
import { placeArea } from '~/utils/places-geo'
import { dayColor, stopAt } from '~/utils/route-book'

/**
 * Finding a route on the map: one pin per area with how many books go there.
 * Picking a pin narrows the shelf to that area and the map zooms in; the book
 * that's out shows its stops as numbered pins in its day colours. No lines:
 * the stops speak for themselves.
 */
const props = defineProps<{
  books: { route: Trip, n: number }[]
  /** ids that pass the shelf's other filters (search, length) */
  matching: Set<string>
  activeId?: string
  area: string | null
}>()
const emit = defineEmits<{ area: [key: string | null] }>()

const areas = computed(() => {
  const by = new Map<string, { key: string, label: string, at: [number, number], ids: string[] }>()
  for (const b of props.books) {
    const a = placeArea(`${b.route.name} ${b.route.place || ''}`)
    if (!a) continue
    const g = by.get(a.key) || { ...a, ids: [] }
    g.ids.push(b.route.id)
    by.set(a.key, g)
  }
  return [...by.values()]
})
const activeArea = computed(() => areas.value.find((a) => a.ids.includes(props.activeId || ''))?.key)
const active = computed(() => props.books.find((b) => b.route.id === props.activeId))

const pins = computed<MapPin[]>(() => {
  const out: MapPin[] = []
  // the book that's out: its stops, numbered by day (repeat visits share a pin)
  const b = active.value
  if (b && props.area) {
    const seen = new Set<string>()
    b.route.days.forEach((d, di) => d.acts.forEach((a) => {
      const at = stopAt(a)
      if (!at || seen.has(at.join())) return
      seen.add(at.join())
      out.push({ id: `s-${a.id}`, at, kind: 'stop', day: di + 1, color: dayColor(di), title: a.place || a.title, z: 1 })
    }))
  }
  // names only where they won't pile up: few matches, the open book's area, or zoomed into one
  const lit = areas.value.filter((a) => a.ids.some((id) => props.matching.has(id))).length
  areas.value.forEach((a, i) => {
    const n = a.ids.filter((id) => props.matching.has(id)).length
    out.push({ id: 'a-' + a.key, at: a.at, kind: 'area', a, n, i, named: !!props.area || a.key === activeArea.value || (n > 0 && lit <= 3), z: a.key === props.area || a.key === activeArea.value ? 4 : 3 })
  })
  return out
})

const fit = computed<[number, number][]>(() => {
  const a = areas.value.find((x) => x.key === props.area)
  if (!a) return areas.value.map((x) => x.at)
  const pts = props.books.filter((b) => a.ids.includes(b.route.id)).flatMap((b) => b.route.days.flatMap((d) => d.acts.map(stopAt))).filter((x): x is [number, number] => !!x)
  if (pts.length > 1) return pts
  const [x, y] = a.at
  return [[x - 0.5, y - 0.4], [x + 0.5, y + 0.4]]
})
</script>

<template>
  <ClientOnly>
    <MapsCanvas
      variant="teal"
      :pins="pins"
      :fit="fit"
      :pad="area ? { top: 60, bottom: 40, left: 40, right: 40 } : { top: 70, bottom: 40, left: 60, right: 60 }"
      :max-zoom="area ? 11 : 6"
      :zoom="4.2"
      :center="[114, -5]"
      :label="$t('app.templates.mapAria')"
      class="sm-map"
    >
      <template #pin="{ pin }">
        <span v-if="pin.kind === 'stop'" class="sm-stop pin-drop" :style="{ 'background': pin.color as string, '--d': (pin.day as number) * 70 + 'ms' }" :title="pin.title as string">{{ pin.day }}</span>
        <button
          v-else
          type="button"
          class="sm-area pin-drop"
          :class="{ on: (pin.a as any).key === area, mine: (pin.a as any).key === activeArea, none: !pin.n, named: pin.named }"
          :style="{ '--d': 150 + (pin.i as number) * 70 + 'ms' }"
          :aria-pressed="(pin.a as any).key === area"
          :aria-label="$t('app.templates.areaPin', { place: (pin.a as any).label, n: pin.n }, pin.n as number)"
          @click="emit('area', (pin.a as any).key === area ? null : (pin.a as any).key)"
        >
          <span class="sm-area-n">{{ pin.n }}</span><span class="sm-area-l">{{ (pin.a as any).label }}</span>
        </button>
      </template>
    </MapsCanvas>
    <template #fallback><div class="sm-map" /></template>
  </ClientOnly>
</template>

<style scoped>
.sm-map { min-height: 300px; height: 100%; border-radius: 24px; background: #1C7A7C; box-shadow: 0 24px 40px -28px rgba(16, 38, 43, .7); }
.sm-area { display: inline-flex; align-items: center; gap: 0; height: 34px; padding: 0 4px; border-radius: 999px; background: #fff; color: #10262B; font-size: 13.5px; font-weight: 700; white-space: nowrap; cursor: pointer; box-shadow: 0 10px 18px -8px rgba(0, 0, 0, .55); transition: scale .2s cubic-bezier(.2, 1.4, .4, 1), background .2s, color .2s; }
.sm-area:hover { scale: 1.08; }
/* the name folds away unless there's room for it; hover or focus unfolds it */
.sm-area-l { max-width: 0; overflow: hidden; transition: max-width .25s ease, padding .25s ease; }
.sm-area.named .sm-area-l, .sm-area:hover .sm-area-l, .sm-area:focus-visible .sm-area-l { max-width: 160px; padding: 0 9px 0 7px; }
.sm-area:hover, .sm-area:focus-visible { z-index: 5; }
.sm-area-n { min-width: 26px; height: 26px; padding: 0 6px; border-radius: 999px; display: grid; place-items: center; background: #F6C453; color: #10262B; font-size: 12px; font-weight: 800; font-variant-numeric: tabular-nums; }
.sm-area.mine { box-shadow: 0 0 0 3px #F6C453, 0 10px 18px -8px rgba(0, 0, 0, .55); }
.sm-area.on { background: #10262B; color: #fff; }
.sm-area.none { opacity: .55; }
.sm-area.none .sm-area-n { background: #E8E1D0; }
.sm-area:focus-visible { outline: 3px solid #F6C453; outline-offset: 2px; }
.sm-stop { width: 22px; height: 22px; border-radius: 999px; display: grid; place-items: center; color: #fff; font-size: 11px; font-weight: 800; border: 2px solid #fff; box-shadow: 0 6px 12px -6px rgba(0, 0, 0, .7); font-variant-numeric: tabular-nums; }
</style>
