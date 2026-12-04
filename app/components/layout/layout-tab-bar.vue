<script setup lang="ts">
import { DropdownMenuRoot, DropdownMenuTrigger, DropdownMenuPortal, DropdownMenuContent, DropdownMenuItem } from 'reka-ui'
import { joinReviewOf, pendingLines } from '#shared/utils/split'

const props = defineProps<{ tripId: string }>()
const route = useRoute()
const localePath = useLocalePath()
const { t } = useI18n()

const tabs = TRIP_TABS

const current = computed(() => route.params.tab as string)

// a dot on Pengeluaran while some expense is still "bagi nanti"
const trips = useTripsStore()
// ...and while a newcomer question ("share older expenses?") is open
const trip = computed(() => trips.byId(props.tripId))
const pendingCount = computed(() => (trip.value ? pendingLines(trip.value).length : 0))
const joinOpen = computed(() => !!(trip.value && joinReviewOf(trip.value)))
const needsLook = computed(() => pendingCount.value > 0 || joinOpen.value)
const hasDot = (key: string) => key === 'expenses' && needsLook.value
const dotLabel = computed(() => (pendingCount.value ? t('app.expenses.pendingBadge', { n: pendingCount.value }, pendingCount.value) : t('app.expenses.joinBadge')))
const currentTab = computed(() => tabs.find((x) => x.key === current.value) || tabs[0])

function go(key: string) {
  navigateTo(localePath(`/trip/${props.tripId}/${key}`))
}
</script>

<template>
  <!-- desktop: index tabs; the open one shares its colour with the sheet under it -->
  <div class="hidden md:flex max-w-[1400px] mx-auto p-[16px_32px_0] flex-nowrap gap-[6px] overflow-x-auto overflow-y-hidden items-end">
    <NuxtLink
      v-for="tab in tabs"
      :key="tab.key"
      :to="localePath(`/trip/${props.tripId}/${tab.key}`)"
      class="idx-tab"
      :class="{ on: current === tab.key }"
      :style="{ '--c': TRIP_SHEET, '--mark': tab.mark }"
      :aria-current="current === tab.key ? 'page' : undefined"
    >
      <i :class="tab.icon" class="idx-icon text-[15px]" aria-hidden="true" />
      {{ t('tabs.' + tab.key) }}
      <span v-if="hasDot(tab.key)" class="inline-block w-2 h-2 rounded-full bg-warn-fg" aria-hidden="true" />
      <span v-if="hasDot(tab.key)" class="sr-only">{{ dotLabel }}</span>
    </NuxtLink>
  </div>

  <!-- mobile: current-section button opens a portaled menu of all sections -->
  <div class="md:hidden px-4 pt-[12px]">
    <DropdownMenuRoot>
      <DropdownMenuTrigger
        class="w-full flex items-center justify-between gap-2 rounded-[14px_14px_0_0] px-[16px] py-[13px] text-[16px] font-700 text-ink outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
        :style="{ background: TRIP_SHEET, boxShadow: `inset 0 4px 0 ${currentTab.mark}` }"
      >
        <span class="flex items-center gap-[10px] min-w-0">
          <i :class="currentTab.icon" class="text-[20px] shrink-0" :style="{ color: currentTab.mark }" />
          <span class="truncate">{{ t('tabs.' + currentTab.key) }}</span>
          <!-- elsewhere in the trip: still show that Pengeluaran needs a look -->
          <span v-if="needsLook && current !== 'expenses'" class="w-2 h-2 rounded-full bg-warn-fg shrink-0" aria-hidden="true" />
        </span>
        <i class="i-lucide-chevron-down text-[20px] text-ink-2 transition-transform data-[state=open]:rotate-180" />
      </DropdownMenuTrigger>
      <DropdownMenuPortal>
        <DropdownMenuContent
          align="start"
          :side-offset="6"
          class="z-[80] bg-white border border-sand-line2 rounded-card shadow-drop p-[6px] max-h-[62dvh] overflow-y-auto"
          :style="{ width: 'var(--reka-dropdown-menu-trigger-width)' }"
        >
          <DropdownMenuItem
            v-for="tab in tabs"
            :key="tab.key"
            class="flex items-center gap-[12px] rounded-field px-[14px] py-[12px] text-[16px] cursor-pointer outline-none transition-colors data-[highlighted]:bg-sand-100"
            :class="current === tab.key ? 'bg-teal-100 text-teal-700 font-700' : 'text-ink-2 font-500'"
            @select="go(tab.key)"
          >
            <span class="w-8 h-8 rounded-[9px] flex items-center justify-center shrink-0 text-ink" :style="{ background: tab.mark + '26', color: tab.mark }"><i :class="tab.icon" class="text-[18px]" /></span>
            <span class="flex-1">{{ t('tabs.' + tab.key) }}</span>
            <span v-if="hasDot(tab.key)" class="rounded-pill bg-warn-bg text-ink text-[12px] font-600 px-2 py-[2px]">{{ dotLabel }}</span>
            <i v-if="current === tab.key" class="i-lucide-check text-[16px]" />
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenuPortal>
    </DropdownMenuRoot>
  </div>
</template>

<style scoped>
/* index tabs on one cream folder: a colour edge on top tells them apart */
.idx-tab {
  position: relative; display: inline-flex; align-items: center; gap: 7px; white-space: nowrap;
  height: 42px; padding: 0 16px; border-radius: 12px 12px 0 0; translate: 0 5px;
  background: color-mix(in srgb, var(--c) 45%, #FBFAF5); color: #566669; font-size: 14px; font-weight: 600;
  box-shadow: inset 0 3px 0 var(--mark), inset 0 0 0 1px rgba(16, 38, 43, .05);
  transition: translate .2s, background-color .2s, color .2s;
}
.idx-icon { color: var(--mark); }
.idx-tab:hover { translate: 0 2px; color: #10262B; background: color-mix(in srgb, var(--c) 75%, #FBFAF5); }
.idx-tab.on { translate: 0 0; height: 46px; background: var(--c); color: #10262B; font-weight: 800; z-index: 1; box-shadow: inset 0 4px 0 var(--mark); }
/* the open tab flares into the sheet like a folder tab */
.idx-tab.on::before, .idx-tab.on::after { content: ''; position: absolute; bottom: 0; width: 12px; height: 12px; }
.idx-tab.on::before { left: -12px; background: radial-gradient(circle at 0 0, transparent 11.5px, var(--c) 12px); }
.idx-tab.on::after { right: -12px; background: radial-gradient(circle at 100% 0, transparent 11.5px, var(--c) 12px); }
.idx-tab:focus-visible { outline: 2px solid #0E6E76; outline-offset: -3px; }
@media (prefers-reduced-motion: reduce) { .idx-tab { transition: none; } }
</style>
