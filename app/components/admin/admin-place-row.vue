<script setup lang="ts">
import type { Place } from '~/types/guide'
import { placeTypeColor, placeTypeIcon, placeTypeLabel } from '~/utils/guide'
import { sizedPhoto } from '~/utils/route-book'

/** One place in the admin table. The whole row opens the place; the name is the real button for keyboards. */
defineProps<{ r: { p: Place; area: string; photos: number; pin: boolean; enTodo: number }; noArea?: boolean }>()
const emit = defineEmits<{ edit: [string] }>()
</script>

<template>
  <tr class="pr-row" :style="{ '--c': placeTypeColor(r.p.type) }" @click="emit('edit', r.p.id)">
    <td class="pr-img">
      <span class="pr-thumb">
        <img v-if="r.p.gallery?.[0]" :src="sizedPhoto(r.p.gallery[0], 96)" alt="" loading="lazy">
        <i v-else :class="placeTypeIcon(r.p.type)" aria-hidden="true" />
      </span>
    </td>
    <td class="pr-name">
      <button type="button" class="pr-open" @click.stop="emit('edit', r.p.id)">{{ r.p.name || 'Tanpa nama' }}</button>
      <span v-if="r.p.featured" class="pr-feat">Unggulan</span>
      <!-- on phones the status columns are hidden: show what's missing under the name -->
      <span class="pr-flags">
        <span>{{ placeTypeLabel(r.p.type) }}</span>
        <span v-if="!r.photos" class="pr-need">foto</span>
        <span v-if="!r.pin" class="pr-need">pin</span>
        <span v-if="r.enTodo" class="pr-need">EN {{ r.enTodo }}</span>
      </span>
    </td>
    <td class="hide-sm"><span class="pr-type"><i :class="placeTypeIcon(r.p.type)" aria-hidden="true" />{{ placeTypeLabel(r.p.type) }}</span></td>
    <td v-if="!noArea" class="hide-md text-ink-2">{{ r.p.area || r.area }}</td>
    <td class="hide-md text-ink-2 tabular-nums pr-price">{{ r.p.priceText || '—' }}</td>
    <td class="hide-sm"><span v-if="r.photos" class="pr-ok">{{ r.photos }}</span><span v-else class="pr-need">belum</span></td>
    <td class="hide-sm"><i v-if="r.pin" class="i-lucide-check pr-ok-i" aria-label="ada" /><span v-else class="pr-need">belum</span></td>
    <td class="hide-sm"><i v-if="!r.enTodo" class="i-lucide-check pr-ok-i" aria-label="lengkap" /><span v-else class="pr-need">{{ r.enTodo }} teks</span></td>
  </tr>
</template>

<style scoped>
.pr-row { cursor: pointer; transition: background .12s; }
.pr-row:hover { background: #FBF9F2; }
.pr-row td { padding: 8px 10px; border-bottom: 1px solid #F0ECE0; vertical-align: middle; }
.pr-img { width: 56px; }
.pr-thumb { width: 40px; height: 40px; border-radius: 8px; overflow: hidden; display: grid; place-items: center; font-size: 18px; color: var(--c); background: color-mix(in srgb, var(--c) 14%, #fff); }
.pr-thumb img { width: 100%; height: 100%; object-fit: cover; }
.pr-name { min-width: 0; }
.pr-open { font-weight: 700; color: var(--ink); text-align: left; }
.pr-row:hover .pr-open, .pr-open:focus-visible { text-decoration: underline; text-underline-offset: 3px; }
.pr-open:focus-visible { outline: 2px solid var(--teal-600); outline-offset: 2px; border-radius: 4px; }
.pr-feat { margin-left: 6px; font-size: 11.5px; font-weight: 700; color: var(--teal-700); background: var(--teal-100); border-radius: 999px; padding: 1px 7px; }
.pr-flags { display: none; }
.pr-type { display: inline-flex; align-items: center; gap: 5px; font-weight: 600; color: var(--c); white-space: nowrap; }
.pr-price { max-width: 200px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pr-need { display: inline-block; font-size: 12px; font-weight: 700; color: var(--ink); background: var(--warn-bg); border-radius: 6px; padding: 1px 7px; white-space: nowrap; }
.pr-ok { font-weight: 700; color: var(--teal-700); }
.pr-ok-i { color: var(--teal-600); font-size: 16px; }
@media (max-width: 640px) {
  .pr-flags { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 3px; font-size: 12px; color: var(--muted, #5E6E71); align-items: center; }
}
</style>
