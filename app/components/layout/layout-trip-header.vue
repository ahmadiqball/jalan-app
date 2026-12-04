<script setup lang="ts">
import type { Trip } from '~/types/domain'
import { matKey } from '~/utils/motifs'
import { tripCover } from '~/utils/categories'

const props = defineProps<{ trip: Trip }>()
const ui = useUiStore()
const { t } = useI18n()
const localePath = useLocalePath()
const { canEdit, isOwner } = useTripAccess()
const { isLocked } = useSubscription()
const editable = computed(() => canEdit(props.trip))
const owner = computed(() => isOwner(props.trip))

const locked = computed(() => props.trip.status === 'live')
const cover = computed(() => tripCover(props.trip))
const typeLabel = computed(() => t('cat.' + matKey(props.trip.mat)))
const activeBudget = computed(
  () => props.trip.budgets.find((b) => b.id === props.trip.activeBudget) || props.trip.budgets[0],
)
const budgetChip = computed(() => {
  const name = activeBudget.value?.name || 'Rencana awal'
  return locked.value
    ? { copy: `${name} · ${t('app.header.locked')}`, bg: '#F1EEE1', fg: '#8A6314' }
    : { copy: `${name} · ${t('app.header.versions', { n: props.trip.budgets.length }, props.trip.budgets.length)}`, bg: '#DEEEEC', fg: '#0A4F55' }
})
</script>

<template>
  <!-- desktop: tucked up under the floating top bar and sticky from the very
       top, so nothing scrolls through the gap around the pill -->
  <div data-trip-header class="paper-map md:sticky md:top-0 md:-mt-[var(--topbar-h)] md:pt-[var(--topbar-h)] z-30">
    <NuxtLink v-if="isLocked(trip.id)" :to="localePath('/langganan')" class="flex items-center justify-center gap-2 bg-warn-bg text-warn-fg px-4 py-2 text-[14px] font-600 text-center">
      <i class="i-lucide-lock text-[14px] shrink-0" aria-hidden="true" /> {{ $t('billing.lockedTrip') }}
    </NuxtLink>
    <div class="max-w-[1400px] mx-auto p-[12px_16px_0] md:p-[20px_32px_0] flex flex-wrap gap-x-3 gap-y-2 md:gap-4 items-center">
      <NuxtLink
        :to="localePath('/beranda')"
        class="w-11 h-11 -m-1 shrink-0 flex items-center justify-center group/back outline-none"
        :aria-label="$t('app.header.back')"
      >
        <span class="w-9 h-9 rounded-full bg-paper border border-sand-line2 flex items-center justify-center transition-colors group-hover/back:border-teal-600 group-focus-visible/back:ring-2 group-focus-visible/back:ring-teal-600">
          <i class="i-lucide-chevron-left text-[20px] text-ink-2" aria-hidden="true" />
        </span>
      </NuxtLink>

      <!-- the trip's photo, taped to the page (wide screens) -->
      <div class="hidden md:block relative shrink-0 w-[92px] bg-white p-[5px_5px_9px] rounded-[4px] lx-tape -rotate-3 shadow-[0_14px_22px_-14px_rgba(16,38,43,.6)] [--tape:#F6C453] after:!w-[54px] after:!h-[18px] after:!-ml-[27px] after:!-top-[10px]" aria-hidden="true">
        <div class="relative aspect-square overflow-hidden rounded-[2px] bg-sand-100">
          <img v-if="cover" :src="cover" alt="" class="absolute inset-0 w-full h-full object-cover">
          <CoreCover v-else :mat="trip.mat" :photo-size="0" class="!absolute inset-0" />
        </div>
      </div>

      <!-- phones: always its own row under back + actions (a 0 flex-basis let it squeeze in beside them) -->
      <div class="flex-[1_1_100%] md:flex-1 min-w-0 md:min-w-[220px] order-2 md:order-none">
        <!-- 2 lines before clamping: long trip names stay readable on narrow phones -->
        <div class="font-display text-[24px] md:text-[32px] font-700 tracking-[-.015em] leading-tight line-clamp-2 break-words" :title="trip.name">{{ trip.name }}</div>
        <div class="flex items-center gap-2 flex-wrap text-[14px] text-ink-2 mt-1">
          <span class="truncate">{{ [trip.place, trip.dates].filter(Boolean).join(" · ") }}</span>
          <span class="hidden sm:inline text-muted">· {{ $t('app.header.people', { n: trip.people }) }}</span>
        </div>
        <!-- status / type / budget: a quiet chip row under the title -->
        <!-- the category is plain text; only the budget chip is a link, and it shows a chevron -->
        <div class="flex flex-wrap gap-2 items-center mt-2">
          <CoreStatusPill :status="trip.status" />
          <span class="text-[12px] text-ink-2">{{ typeLabel }}</span>
          <NuxtLink
            :to="localePath(`/trip/${trip.id}/budget`)"
            class="inline-flex items-center gap-1 rounded-pill px-[10px] py-1 text-[12px] font-600 transition-[filter] hover:brightness-95"
            :style="{ background: budgetChip.bg, color: budgetChip.fg }"
          >
            {{ budgetChip.copy }}
            <i class="i-lucide-chevron-right text-[14px]" aria-hidden="true" />
          </NuxtLink>
        </div>
      </div>

      <!-- actions: labels collapse to icons on mobile so they stay one row -->
      <div class="flex gap-2 md:gap-3 items-center text-[14px] font-600 mt-1 flex-wrap ml-auto md:ml-0">
        <span v-if="!editable" class="bg-sand-100 text-ink-2 rounded-pill px-3 py-2 flex items-center gap-2">
          <i class="i-lucide-eye text-[14px]" aria-hidden="true" />
          <span>{{ $t('app.header.viewOnly') }}</span>
        </span>
        <button
          v-if="editable"
          class="flex gap-2 items-center bg-white border border-sand-line2 text-ink-2 rounded-btn min-h-10 px-3 md:px-4 py-2 transition-colors hover:border-teal-600 hover:text-teal-700"
          :title="$t('app.header.edit')"
          @click="ui.editOpen = true"
        >
          <i class="i-lucide-pencil text-[14px]" aria-hidden="true" />
          <span class="hidden sm:inline">{{ $t('app.header.edit') }}</span>
        </button>
        <button
          v-if="owner"
          class="bg-white border border-sand-line2 text-ink-2 rounded-btn min-h-10 px-3 md:px-4 py-2 transition-colors hover:border-teal-600 hover:text-teal-700 flex items-center gap-2"
          :title="$t('app.header.share')"
          @click="ui.shareOpen = true"
        >
          <i class="i-lucide-share-2 text-[14px]" aria-hidden="true" />
          <span class="hidden sm:inline">{{ $t('app.header.share') }}</span>
        </button>
        <NuxtLink
          v-if="editable"
          :to="localePath(`/trip/${trip.id}/expenses?log=1`)"
          class="bg-primary text-white rounded-btn min-h-10 px-3 md:px-4 py-2 font-600 transition-colors hover:bg-primary-hover flex items-center gap-2"
          :title="$t('app.header.logExpense')"
        >
          <i class="i-lucide-receipt text-[14px]" aria-hidden="true" />
          <span class="hidden sm:inline">{{ $t('app.header.logExpense') }}</span>
        </NuxtLink>
      </div>
    </div>

    <LayoutTabBar :trip-id="trip.id" />
  </div>
</template>
