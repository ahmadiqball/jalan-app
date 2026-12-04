<script setup lang="ts">
import type { Trip } from '~/types/domain'
import type { MapLine, MapPin } from '~/components/maps/maps-canvas.vue'
import { placeAt } from '~/utils/places-geo'
import { bookLook, bookNo, sizedPhoto, stopAt } from '~/utils/route-book'

/**
 * Where the shelf's books go, on a real map in the teal landing style. Every
 * route is a numbered dot in its spine colour with its stops drawn as a faint
 * string; the book in the middle of the shelf lights its string up, shows its
 * cover photo, and the map flies to it. Picking a dot brings that book out.
 */
const props = defineProps<{ books: { route: Trip, n: number }[], activeId?: string }>()
const emit = defineEmits<{ pick: [id: string] }>()

const placed = computed(() => props.books.map((b) => {
  const stops = b.route.days.flatMap((d) => d.acts.map(stopAt)).filter((x): x is [number, number] => !!x)
  // the dot sits on the first stop with a spot, else on the destination
  const spot = placeAt(`${b.route.name} ${b.route.place || ''}`)
  const at = spot || stops[0] || null
  return { ...b, stops, at, look: bookLook(b.n) }
}).filter((p) => p.at))

const on = computed(() => placed.value.find((p) => p.route.id === props.activeId))

const lines = computed<MapLine[]>(() => placed.value.map((p) => ({
  id: p.route.id,
  coords: p.stops,
  color: p.route.id === props.activeId ? '#F6C453' : '#FFFFFF',
  width: p.route.id === props.activeId ? 3 : 1.6,
  dim: p.route.id !== props.activeId,
})))

// routes at the same spot fan out so every dot stays clickable
const pins = computed<MapPin[]>(() => {
  const seen = new Map<string, number>()
  const out: MapPin[] = placed.value.map((p) => {
    const key = p.at!.join()
    const k = seen.get(key) || 0
    seen.set(key, k + 1)
    return { id: 'b' + p.route.id, at: p.at!, offset: [k * 22, -k * 8], z: p.route.id === props.activeId ? 3 : 2, p }
  })
  if (on.value) out.push({ id: 'photo-' + on.value.route.id, at: on.value.at!, anchor: 'bottom', offset: [0, -24], z: 4, p: on.value })
  return out
})

const fit = computed<[number, number][]>(() => {
  const p = on.value
  if (!p) return []
  if (p.stops.length > 1) return p.stops
  const [x, y] = p.at!
  return [[x - 0.6, y - 0.5], [x + 0.6, y + 0.5]]
})
</script>

<template>
  <ClientOnly>
    <MapsCanvas
      variant="teal"
      :lines="lines"
      :pins="pins"
      :fit="fit"
      :pad="{ top: 150, bottom: 40, left: 50, right: 50 }"
      :max-zoom="10"
      :zoom="4.2"
      :center="[114, -6]"
      :label="$t('app.templates.mapAria')"
      class="sm-map"
    >
      <template #pin="{ pin }">
        <div v-if="pin.id.startsWith('photo')" class="sm-photo" aria-hidden="true">
          <img v-if="(pin.p as any).route.cover" :src="sizedPhoto((pin.p as any).route.cover, 330)" alt="">
          <span>{{ ((pin.p as any).route.place || '').split(',')[0] }}</span>
        </div>
        <button
          v-else
          type="button"
          class="sm-dot"
          :class="{ on: (pin.p as any).route.id === activeId }"
          :style="{ '--bg': (pin.p as any).look.bg, '--fg': (pin.p as any).look.fg }"
          :aria-label="(pin.p as any).route.name"
          :aria-pressed="(pin.p as any).route.id === activeId"
          @click="emit('pick', (pin.p as any).route.id)"
        >{{ bookNo((pin.p as any).n) }}</button>
      </template>
    </MapsCanvas>
    <template #fallback><div class="sm-map" /></template>
  </ClientOnly>
</template>

<style scoped>
.sm-map { min-height: 320px; height: 100%; border-radius: 24px; background: #1C7A7C; box-shadow: 0 24px 40px -28px rgba(16, 38, 43, .7); }
.sm-dot { min-width: 28px; height: 28px; padding: 0 5px; border-radius: 999px; border: 2px solid #fff; background: var(--bg); color: var(--fg); font-size: 10.5px; font-weight: 800; font-variant-numeric: tabular-nums; cursor: pointer; transition: scale .2s; box-shadow: 0 6px 14px -6px rgba(0, 0, 0, .6); }
.sm-dot:hover { scale: 1.15; }
.sm-dot.on { border-color: #F6C453; scale: 1.18; }
.sm-dot:focus-visible { outline: 3px solid #F6C453; outline-offset: 2px; }
.sm-photo { width: 96px; background: #fff; padding: 5px 5px 6px; border-radius: 6px; rotate: -3deg; box-shadow: 0 16px 26px -12px rgba(0, 0, 0, .6); pointer-events: none; animation: smIn .5s cubic-bezier(.2, 1.3, .4, 1) both; }
.sm-photo img { width: 100%; height: 68px; object-fit: cover; display: block; border-radius: 2px; }
.sm-photo span { display: block; padding-top: 4px; font-size: 11px; font-weight: 700; text-align: center; color: #10262B; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
@keyframes smIn { from { opacity: 0; transform: translateY(14px) scale(.8); } }
@media (prefers-reduced-motion: reduce) { .sm-photo { animation: none; } }
</style>
