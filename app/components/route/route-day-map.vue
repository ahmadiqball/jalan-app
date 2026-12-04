<script setup lang="ts">
import type { Activity } from '~/types/domain'
import type { MapLine, MapPin } from '~/components/maps/maps-canvas.vue'
import { sizedPhoto, stopAt } from '~/utils/route-book'

/**
 * A guidebook map: the stops as numbered dots joined by a dashed string, and
 * the photographs taped on beside their stop. Pass one day's stops for a day
 * map, or several days (each with its colour) for the whole route.
 */
const props = defineProps<{
  days: { acts: Activity[], color: string, label?: string }[]
  photos?: boolean
  label: string
}>()

const located = computed(() => props.days.map((d) => ({
  ...d,
  stops: d.acts.map((a, i) => ({ a, n: i + 1, at: stopAt(a) })).filter((s): s is { a: Activity, n: number, at: [number, number] } => !!s.at),
})))
const one = computed(() => props.days.length === 1)

const lines = computed<MapLine[]>(() => located.value.map((d, i) => ({ id: 'd' + i, coords: d.stops.map((s) => s.at), color: d.color, width: one.value ? 3.5 : 3 })))
const pins = computed<MapPin[]>(() => {
  const out: MapPin[] = []
  const seen = new Set<string>()
  located.value.forEach((d, di) => d.stops.forEach((s, si) => {
    const key = s.at.join()
    // a stop at the same spot as an earlier one shares its dot
    if (one.value || !seen.has(key)) out.push({ id: `n${di}-${s.n}`, at: s.at, kind: 'dot', n: one.value ? s.n : di + 1, color: d.color, z: 2 })
    if (props.photos && s.a.photo && !seen.has(key)) out.push({ id: `p${di}-${s.n}`, at: s.at, kind: 'photo', a: s.a, i: si, tilt: (si % 2 ? 4 : -4), tape: d.color, anchor: 'bottom', offset: [si % 2 ? 46 : -46, -14], z: 1 })
    seen.add(key)
  }))
  return out
})
const fit = computed(() => located.value.flatMap((d) => d.stops.map((s) => s.at)))
const empty = computed(() => fit.value.length === 0)
</script>

<template>
  <div class="day-map">
    <ClientOnly>
      <MapsCanvas
        v-if="!empty"
        variant="paper"
        :lines="lines"
        :pins="pins"
        :fit="fit"
        :pad="{ top: photos ? 110 : 44, bottom: 58, left: 44, right: 44 }"
        :max-zoom="15"
        :label="label"
        class="absolute inset-0"
      >
        <template #pin="{ pin }">
          <span v-if="pin.kind === 'dot'" class="dm-dot pin-drop" :style="{ 'background': pin.color as string, '--d': (pin.n as number) * 90 + 'ms' }">{{ pin.n }}</span>
          <span v-else class="dm-photo pin-drop" :style="{ '--r': pin.tilt + 'deg', '--tape': pin.tape as string, '--d': 250 + (pin.i as number) * 120 + 'ms' }">
            <img :src="sizedPhoto((pin.a as Activity).photo, 330)" alt="" loading="lazy">
            <span>{{ (pin.a as Activity).place || (pin.a as Activity).title }}</span>
          </span>
        </template>
      </MapsCanvas>
    </ClientOnly>
    <div v-if="empty" class="absolute inset-0 grid place-items-center text-[13px] text-muted">
      <i class="i-lucide-map text-[22px]" aria-hidden="true" />
    </div>
  </div>
</template>

<style scoped>
.day-map { position: relative; border-radius: 12px; overflow: hidden; background: #FBFAF5; box-shadow: inset 0 0 0 1px rgba(16, 38, 43, .08), 0 18px 30px -24px rgba(16, 38, 43, .6); }
.dm-dot { width: 26px; height: 26px; border-radius: 999px; display: grid; place-items: center; color: #fff; font-size: 12px; font-weight: 800; border: 2.5px solid #fff; box-shadow: 0 6px 12px -6px rgba(16, 38, 43, .7); font-variant-numeric: tabular-nums; }
.dm-photo { position: relative; display: block; width: 86px; background: #fff; padding: 4px 4px 5px; border-radius: 4px; rotate: var(--r); box-shadow: 0 14px 22px -12px rgba(16, 38, 43, .65); }
.dm-photo::after { content: ''; position: absolute; top: -7px; left: 50%; width: 40px; height: 13px; margin-left: -20px; rotate: -4deg; background: var(--tape); opacity: .85; }
.dm-photo img { width: 100%; height: 56px; object-fit: cover; display: block; border-radius: 2px; }
.dm-photo span { display: block; padding-top: 3px; font-size: 10.5px; font-weight: 700; text-align: center; color: #10262B; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
</style>
