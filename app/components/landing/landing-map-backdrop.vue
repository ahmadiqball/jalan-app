<script setup lang="ts">
import { geoGraticule10, geoMercator, geoPath } from 'd3-geo'
import type { FeatureCollection } from 'geojson'

/** A faint map of the archipelago filling its parent, for things to be pinned on. */
const land = shallowRef<{ d: string }[]>([])
const grid = ref('')
const W = 1200, H = 800
onMounted(async () => {
  try {
    const fc = await $fetch<FeatureCollection>('/geo/nusantara.json')
    const proj = geoMercator().fitExtent([[-80, 40], [W + 80, H - 40]], { type: 'MultiPoint', coordinates: [[96, 4], [140, -10]] })
    const path = geoPath(proj)
    land.value = fc.features.map((f) => ({ d: path(f) || '' }))
    grid.value = path(geoGraticule10()) || ''
  } catch { /* the wall works without the map */ }
})
</script>

<template>
  <svg :viewBox="`0 0 ${W} ${H}`" preserveAspectRatio="xMidYMid slice" class="absolute inset-0 w-full h-full pointer-events-none" aria-hidden="true">
    <path :d="grid" fill="none" stroke="rgba(14,110,118,.10)" stroke-width="1" />
    <path v-for="(l, i) in land" :key="i" :d="l.d" fill="rgba(255,253,247,.85)" stroke="rgba(14,110,118,.28)" stroke-width="1" />
  </svg>
</template>
