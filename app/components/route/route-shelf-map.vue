<script setup lang="ts">
import { geoMercator, geoPath } from 'd3-geo'
import type { FeatureCollection } from 'geojson'
import type { Trip } from '~/types/domain'
import { placeAt } from '~/utils/places-geo'
import { bookLook, bookNo, sizedPhoto } from '~/utils/route-book'

/**
 * Where the shelf's books go, on a paper map of Indonesia: one numbered dot
 * per route in its spine colour, and the book in the middle of the shelf
 * standing up as its cover photo. Picking a dot brings that book to the middle.
 */
const props = defineProps<{ books: { route: Trip, n: number }[], activeId?: string }>()
const emit = defineEmits<{ pick: [id: string] }>()

const box = ref<HTMLElement>()
const w = ref(0)
const h = ref(0)
const land = shallowRef<FeatureCollection | null>(null)

const pinned = computed(() => props.books
  .map((b) => ({ ...b, at: placeAt(`${b.route.name} ${b.route.place || ''}`) }))
  .filter((p): p is { route: Trip, n: number, at: [number, number] } => !!p.at))

const proj = computed(() => {
  if (!w.value || !h.value) return null
  // all of Java to Flores, wide enough to read as Indonesia
  const pts: [number, number][] = [...pinned.value.map((p) => p.at), [104.5, -2.2], [122.5, -10.4]]
  return geoMercator().fitExtent([[24, 70], [w.value - 24, h.value - 22]], { type: 'MultiPoint', coordinates: pts })
})
const landD = computed(() => {
  if (!proj.value || !land.value) return []
  const path = geoPath(proj.value)
  return land.value.features.map((f) => path(f) || '')
})

// routes at the same spot fan out a little so every dot stays clickable
const dots = computed(() => {
  const p = proj.value
  if (!p) return []
  const seen = new Map<string, number>()
  return pinned.value.map((q) => {
    const [x, y] = p(q.at)!
    const key = q.at.join()
    const k = seen.get(key) || 0
    seen.set(key, k + 1)
    return { ...q, x: x + k * 20, y: y - k * 6, look: bookLook(q.n) }
  })
})
const on = computed(() => dots.value.find((d) => d.route.id === props.activeId))

let ro: ResizeObserver | undefined
onMounted(async () => {
  ro = new ResizeObserver(([e]) => { w.value = e!.contentRect.width; h.value = e!.contentRect.height })
  if (box.value) ro.observe(box.value)
  try { land.value = await $fetch<FeatureCollection>('/geo/nusantara.json') } catch { /* dots still show */ }
})
onBeforeUnmount(() => ro?.disconnect())
</script>

<template>
  <div ref="box" class="sm-map">
    <svg v-if="w" :viewBox="`0 0 ${w} ${h}`" class="absolute inset-0 w-full h-full" aria-hidden="true">
      <path v-for="(d, i) in landD" :key="i" :d="d" fill="#1C7A7C" stroke="rgba(255,255,255,.18)" stroke-width=".7" />
    </svg>
    <button
      v-for="d in dots"
      :key="d.route.id"
      type="button"
      class="sm-dot"
      :class="{ on: d.route.id === activeId }"
      :style="{ left: d.x + 'px', top: d.y + 'px', '--bg': d.look.bg, '--fg': d.look.fg }"
      :aria-label="d.route.name"
      :aria-pressed="d.route.id === activeId"
      @click="emit('pick', d.route.id)"
    >{{ bookNo(d.n) }}</button>
    <Transition name="sm-pop">
      <div v-if="on" :key="on.route.id" class="sm-photo" :style="{ left: on.x + 'px', top: on.y + 'px' }" aria-hidden="true">
        <img v-if="on.route.cover" :src="sizedPhoto(on.route.cover, 330)" alt="">
        <span>{{ (on.route.place || '').split(',')[0] }}</span>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.sm-map { position: relative; min-height: 300px; height: 100%; border-radius: 24px; overflow: hidden; background: radial-gradient(120% 90% at 30% 20%, #0F5E64 0%, #0A4F55 55%, #083F44 100%); box-shadow: 0 24px 40px -28px rgba(16, 38, 43, .7); }
.sm-dot { position: absolute; translate: -50% -50%; min-width: 26px; height: 26px; padding: 0 5px; border-radius: 999px; border: 2px solid #fff; background: var(--bg); color: var(--fg); font-size: 10px; font-weight: 800; font-variant-numeric: tabular-nums; z-index: 1; transition: scale .2s; }
.sm-dot:hover { scale: 1.15; z-index: 2; }
.sm-dot.on { border-color: #F6C453; scale: 1.15; z-index: 3; }
.sm-photo { position: absolute; z-index: 2; translate: -50% calc(-100% - 20px); width: 92px; background: #fff; padding: 5px 5px 6px; border-radius: 6px; rotate: -3deg; box-shadow: 0 16px 26px -12px rgba(0, 0, 0, .6); pointer-events: none; }
.sm-photo img { width: 100%; height: 66px; object-fit: cover; display: block; border-radius: 2px; }
.sm-photo span { display: block; padding-top: 4px; font-size: 11px; font-weight: 700; text-align: center; color: #10262B; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.sm-pop-enter-active { transition: opacity .25s, transform .4s cubic-bezier(.2, 1.3, .4, 1); }
.sm-pop-leave-active { transition: opacity .15s; }
.sm-pop-enter-from { opacity: 0; transform: translateY(12px) scale(.8); }
.sm-pop-leave-to { opacity: 0; }
@media (prefers-reduced-motion: reduce) { .sm-pop-enter-active, .sm-pop-leave-active { transition: none; } }
</style>
