<script setup lang="ts">
import type { Trip } from '~/types/domain'
import { rp } from '~/utils/format'
import { vPop } from '~/utils/v-pop'

/**
 * A Rute Kelana route as a taped polaroid: photo, where, name, length and the
 * price per person. Tilted a little (by its place in the row) and straightens
 * on hover. Used by the landing strip and the Beranda row.
 */
const props = defineProps<{ route: Trip, index?: number, on?: boolean }>()
const { locale } = useI18n()
const localePath = useLocalePath()

const TILT = [-3, 2, -1.5, 3, -2.5, 1.5, -2, 2.5]
const TAPE = ['#F6C453', '#9ED3E6', '#F4A6A0', '#B9DCC4', '#F6E2CE']
const i = computed(() => props.index ?? 0)
// Wikimedia only serves its standard thumbnail widths
const sized = (url: string | undefined, px: number) => (url || '').replace(/\/(\d{3,4})px-/, `/${px}px-`)
</script>

<template>
  <NuxtLink
    v-pop
    :to="localePath(`/rute/${routeSlug(route)}`)"
    class="polaroid lx-tape"
    :class="{ on }"
    :style="{ '--r': TILT[i % TILT.length] + 'deg', '--d': (i % 4) * 90 + 'ms', '--tape': TAPE[i % TAPE.length] }"
  >
    <span class="block relative aspect-[4/3.4] overflow-hidden bg-sand-100">
      <img v-if="route.cover" :src="sized(route.cover, 500)" alt="" loading="lazy" class="absolute inset-0 w-full h-full object-cover">
      <CoreCover v-else :mat="route.mat" :photo-size="0" class="!absolute inset-0" />
      <span v-if="route.place" class="pol-place"><i class="i-lucide-map-pin text-[13px]" aria-hidden="true" />{{ route.place.split(',')[0] }}</span>
    </span>
    <h3 class="font-display text-[19px] font-600 text-ink mt-3 px-1">{{ route.name }}</h3>
    <span class="flex justify-between gap-2 px-1 mt-1 text-[13px] tabular-nums text-ink-2">
      <span>{{ routeLength(route, locale) }}</span>
      <b class="font-600 text-ink">{{ $t('app.templates.perPerson', { price: rp(routePerPerson(route)) }) }}</b>
    </span>
  </NuxtLink>
</template>
