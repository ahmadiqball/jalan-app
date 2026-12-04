<script setup lang="ts">
import type { Trip } from '~/types/domain'
import { rp } from '~/utils/format'
import { bookLook, bookNo, sizedPhoto } from '~/utils/route-book'

/**
 * The front cover of a Rute Kelana guidebook: the route's photograph, the
 * series label with its number, the title, and a band in the spine colour
 * with the length and price. It fills its parent, so the shelf and the book
 * page decide its size (and morph one into the other when a book opens).
 */
const props = defineProps<{ route: Trip, n: number, px?: number }>()
const { locale } = useI18n()
const look = computed(() => bookLook(props.n))
const where = computed(() => (props.route.place || '').split(',')[0]?.trim() || '')
</script>

<template>
  <span class="bk-cover" :style="{ '--bg': look.bg, '--fg': look.fg, '--cap': look.cap, '--cap-fg': look.capFg }">
    <img v-if="route.cover" :src="sizedPhoto(route.cover, px || 500)" alt="" class="bk-photo" loading="lazy" draggable="false">
    <CoreCover v-else :mat="route.mat" :photo-size="0" class="!absolute inset-0" />
    <span class="bk-shade" aria-hidden="true" />
    <span class="bk-top">
      <span class="bk-series">Rute Kelana</span>
      <span class="bk-no">{{ bookNo(n) }}</span>
    </span>
    <span class="bk-title">
      <span v-if="where" class="bk-where"><i class="i-lucide-map-pin" aria-hidden="true" />{{ where }}</span>
      <span class="bk-name">{{ route.name }}</span>
    </span>
    <span class="bk-band">
      <span>{{ routeLength(route, locale) }}</span>
      <b>± {{ rp(routePerPerson(route)) }}</b>
    </span>
    <!-- the light catching the board's edge, where it bends at the spine -->
    <span class="bk-hinge" aria-hidden="true" />
  </span>
</template>

<style scoped>
.bk-cover { position: absolute; inset: 0; display: flex; flex-direction: column; overflow: hidden; border-radius: 2px 6px 6px 2px; background: var(--bg); color: #fff; container-type: inline-size; user-select: none; }
.bk-photo { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.bk-shade { position: absolute; inset: 0; background: linear-gradient(180deg, rgba(16, 38, 43, .5) 0%, rgba(16, 38, 43, 0) 26%, rgba(16, 38, 43, 0) 48%, rgba(16, 38, 43, .78) 84%); }
.bk-top { position: relative; display: flex; justify-content: space-between; align-items: center; padding: 7cqw 7cqw 0; }
.bk-series { font-size: max(9px, 4.6cqw); font-weight: 800; letter-spacing: .14em; text-transform: uppercase; }
.bk-no { font-size: max(10px, 5cqw); font-weight: 800; font-variant-numeric: tabular-nums; background: var(--cap); color: var(--cap-fg); border-radius: 999px; padding: .2em .6em; }
.bk-title { position: relative; margin-top: auto; padding: 0 7cqw 5cqw; display: flex; flex-direction: column; gap: 2cqw; }
.bk-where { display: inline-flex; align-items: center; gap: .3em; font-size: max(10px, 5cqw); font-weight: 700; opacity: .92; }
.bk-name { font-family: 'Bricolage Grotesque', 'Plus Jakarta Sans', system-ui, sans-serif; font-weight: 700; font-size: max(17px, 11.5cqw); line-height: 1; letter-spacing: -.02em; text-wrap: balance; }
.bk-band { position: relative; display: flex; justify-content: space-between; gap: 4cqw; padding: 4.4cqw 7cqw; background: var(--bg); color: var(--fg); font-size: max(10px, 4.8cqw); font-variant-numeric: tabular-nums; }
.bk-band b { font-weight: 800; white-space: nowrap; }
.bk-hinge { position: absolute; inset: 0 auto 0 0; width: 7cqw; background: linear-gradient(90deg, rgba(0, 0, 0, .28), rgba(255, 255, 255, .16) 45%, rgba(0, 0, 0, .1) 60%, transparent); pointer-events: none; }
</style>
