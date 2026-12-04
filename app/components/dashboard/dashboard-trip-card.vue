<script setup lang="ts">
import type { Trip } from '~/types/domain'
import { rp } from '~/utils/format'
import { tripCover } from '~/utils/categories'
import { tripTiming } from '~/utils/derive'
import { DropdownMenuRoot, DropdownMenuTrigger, DropdownMenuPortal, DropdownMenuContent, DropdownMenuItem } from 'reka-ui'

/**
 * A trip on the home page, as a taped polaroid: the photo on top, name, dates
 * and budget written underneath, and when it starts as a stamp. Tilted a
 * little (from its id, so it stays put) and straightens on hover. Owners get a
 * "…" menu on the photo.
 *
 * The whole card is one link (the title link stretches over it, so there is a
 * single accessible link and no button nested inside an anchor); the menu
 * button sits above that link.
 */
const props = defineProps<{ trip: Trip }>()
const { t } = useI18n()
const trips = useTripsStore()
const { flash } = useToast()
const { confirm } = useConfirm()
const { isOwner } = useTripAccess()

const cover = computed(() => tripCover(props.trip))
const to = computed(() => `/trip/${props.trip.id}/overview`)
const dayCount = computed(() => props.trip.days?.length || 0)
const dateLine = computed(() =>
  props.trip.dates ? `${props.trip.dates} · ${t('app.templates.days', { n: dayCount.value }, dayCount.value)}` : t('app.card.noDates'),
)
const budget = computed(() => (props.trip.plan > 0 ? rp(props.trip.plan) : t('app.card.noBudget')))
const live = computed(() => props.trip.status === 'live')
// a steady tilt and tape colour per trip
const TAPE = ['#F6C453', '#9ED3E6', '#F4A6A0', '#B9DCC4', '#F6E2CE']
const seed = computed(() => [...props.trip.id].reduce((a, c) => a + c.charCodeAt(0), 0))
const look = computed(() => ({ '--r': ((seed.value % 7) - 3) * 0.5 + 'deg', '--tape': TAPE[seed.value % TAPE.length] }))

// the list is already titled "Rencana", so the corner says when, not what
const when = computed(() => {
  if (live.value) return t('status.live')
  if (props.trip.status === 'draft') return t('status.draft')
  const { daysUntil, ended } = tripTiming(props.trip)
  if (daysUntil == null) return ''
  if (ended) return t('app.card.ended')
  if (daysUntil <= 0) return t('app.card.startsToday')
  if (daysUntil === 1) return t('app.card.startsTomorrow')
  return t('app.card.startsIn', { n: daysUntil }, daysUntil)
})

async function del() {
  const ok = await confirm({
    title: t('confirm.delTripTitle'),
    message: t('confirm.delTripMsg', { name: props.trip.name }),
    confirmLabel: t('confirm.delTripCta'),
    danger: true,
  })
  if (!ok) return
  trips.deleteTrip(props.trip.id) // the sync plugin issues the server DELETE
  flash('Trip dihapus')
}
</script>

<template>
  <article
    class="trip-card group relative isolate flex flex-col bg-white p-[10px_10px_14px] rounded-[6px] lx-tape"
    :style="look"
  >
    <!-- the photo; the category illustration stands in when there is none -->
    <div class="relative aspect-[2/1] sm:aspect-[3/2] overflow-hidden rounded-[3px] bg-sand-100">
      <img v-if="cover" :src="cover" alt="" loading="lazy" class="absolute inset-0 w-full h-full object-cover">
      <CoreCover v-else :mat="trip.mat" :photo-size="0" class="!absolute inset-0" />
      <span v-if="trip.place" class="pol-place"><i class="i-lucide-map-pin text-[13px]" aria-hidden="true" />{{ trip.place.split(',')[0] }}</span>
    </div>

    <div class="flex flex-col px-1 pt-3">
      <h3 class="font-display text-[20px] sm:text-[22px] font-600 leading-[1.15] tracking-[-.01em] line-clamp-2 text-ink">
        <NuxtLink
          :to="to"
          class="trip-card-link text-ink hover:text-ink outline-none after:content-[''] after:absolute after:inset-0 after:z-[3] after:rounded-[6px]"
        >{{ trip.name }}</NuxtLink>
      </h3>
      <p class="text-[14px] text-ink-2 mt-1 money">{{ dateLine }}</p>

      <div class="flex items-end justify-between gap-3 mt-3 pt-3 border-t border-dashed border-sand-line3">
        <div class="min-w-0">
          <div class="text-[12px] text-muted">{{ $t('app.card.plan') }}</div>
          <div class="money text-[18px] font-700 leading-tight truncate text-ink">{{ budget }}</div>
        </div>
        <!-- when it starts, as a stamp; the trip on right now gets the coral one -->
        <span v-if="when" class="stamp shrink-0 tabular-nums" :class="live ? 'text-primary' : 'text-teal-700'">{{ when }}</span>
      </div>
    </div>

    <!-- "…" menu for owners, above the stretched link; opening the trip is the card itself -->
    <DropdownMenuRoot v-if="isOwner(trip)">
      <DropdownMenuTrigger
        class="absolute top-3 right-3 z-[4] w-11 h-11 flex items-center justify-center outline-none group/menu"
        :aria-label="`${$t('app.card.menu')}: ${trip.name}`"
      >
        <span class="w-8 h-8 rounded-full bg-ink/35 backdrop-blur-sm text-white flex items-center justify-center transition-colors duration-200 group-hover/menu:bg-ink/60 group-focus-visible/menu:ring-2 group-focus-visible/menu:ring-white group-data-[state=open]/menu:bg-ink/70">
          <i class="i-lucide-ellipsis text-[20px]" aria-hidden="true" />
        </span>
      </DropdownMenuTrigger>
      <DropdownMenuPortal>
        <DropdownMenuContent align="end" :side-offset="4" class="z-[80] min-w-[180px] bg-white border border-sand-line2 rounded-card shadow-drop p-1">
          <DropdownMenuItem
            class="flex items-center gap-2 px-3 py-2 min-h-10 rounded-[8px] text-[14px] text-warn-fg cursor-pointer outline-none data-[highlighted]:bg-warn-bg"
            @select="del"
          >
            <i class="i-lucide-trash-2 text-[16px]" aria-hidden="true" /> {{ $t('confirm.delTripCta') }}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenuPortal>
    </DropdownMenuRoot>
  </article>
</template>

<style scoped>
.trip-card { rotate: var(--r); box-shadow: 0 22px 36px -24px rgba(16, 38, 43, .65); transition: rotate .3s, translate .3s, box-shadow .3s; }
.trip-card:hover { rotate: 0deg; translate: 0 -5px; box-shadow: 0 30px 44px -24px rgba(16, 38, 43, .7); }
/* keyboard focus: a ring around the whole card (white gap, then teal) */
.trip-card:has(.trip-card-link:focus-visible) {
  box-shadow: 0 0 0 2px #fff, 0 0 0 5px #0e6e76, 0 20px 44px -16px rgba(16, 38, 43, 0.45);
}
@media (prefers-reduced-motion: reduce) { .trip-card { transition: none; } }
</style>
