<script setup lang="ts">
import { DropdownMenuRoot, DropdownMenuTrigger, DropdownMenuPortal, DropdownMenuContent, DropdownMenuItem } from 'reka-ui'
import { joinReviewOf, pendingLines } from '#shared/utils/split'

const props = defineProps<{ tripId: string }>()
const route = useRoute()
const localePath = useLocalePath()
const { t } = useI18n()

/** section icons — used by the mobile menu and the current-section button */
const tabs = [
  { key: 'overview', icon: 'i-lucide-layout-dashboard' },
  { key: 'days', icon: 'i-lucide-calendar-days' },
  { key: 'budget', icon: 'i-lucide-wallet' },
  { key: 'expenses', icon: 'i-lucide-receipt' },
  { key: 'packing', icon: 'i-lucide-luggage' },
  { key: 'outfit', icon: 'i-lucide-shirt' },
  { key: 'members', icon: 'i-lucide-users' },
] as const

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
  <!-- desktop: full tab strip -->
  <div class="hidden md:flex max-w-[1400px] mx-auto p-[14px_32px_0] flex-nowrap gap-[2px] overflow-x-auto">
    <NuxtLink
      v-for="tab in tabs"
      :key="tab.key"
      :to="localePath(`/trip/${props.tripId}/${tab.key}`)"
      class="px-4 pt-[11px] pb-[13px] text-[14px] whitespace-nowrap border-b-[2.5px] transition-colors"
      :class="current === tab.key ? 'border-teal-600 text-ink font-700' : 'border-transparent text-muted font-500 hover:text-ink-2'"
    >
      {{ t('tabs.' + tab.key) }}
      <span v-if="hasDot(tab.key)" class="inline-block w-2 h-2 rounded-full bg-warn-fg ml-1 align-[2px]" aria-hidden="true" />
      <span v-if="hasDot(tab.key)" class="sr-only">{{ dotLabel }}</span>
    </NuxtLink>
  </div>

  <!-- mobile: current-section button opens a portaled menu of all sections -->
  <div class="md:hidden px-4 pt-[10px] pb-[10px]">
    <DropdownMenuRoot>
      <DropdownMenuTrigger
        class="w-full flex items-center justify-between gap-2 bg-paper border border-sand-line2 rounded-field px-[14px] py-[11px] text-[15px] font-700 text-ink outline-none data-[state=open]:border-teal-600"
      >
        <span class="flex items-center gap-[10px] min-w-0">
          <i :class="currentTab.icon" class="text-[18px] text-teal-700 shrink-0" />
          <span class="truncate">{{ t('tabs.' + currentTab.key) }}</span>
          <!-- elsewhere in the trip: still show that Pengeluaran needs a look -->
          <span v-if="needsLook && current !== 'expenses'" class="w-2 h-2 rounded-full bg-warn-fg shrink-0" aria-hidden="true" />
        </span>
        <i class="i-lucide-chevron-down text-[18px] text-muted transition-transform data-[state=open]:rotate-180" />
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
            class="flex items-center gap-[12px] rounded-field px-[14px] py-[12px] text-[15px] cursor-pointer outline-none transition-colors data-[highlighted]:bg-sand-100"
            :class="current === tab.key ? 'bg-teal-100 text-teal-700 font-700' : 'text-ink-2 font-500'"
            @select="go(tab.key)"
          >
            <i :class="tab.icon" class="text-[18px] shrink-0" />
            <span class="flex-1">{{ t('tabs.' + tab.key) }}</span>
            <span v-if="hasDot(tab.key)" class="rounded-pill bg-warn-bg text-ink text-[12px] font-600 px-2 py-[2px]">{{ dotLabel }}</span>
            <i v-if="current === tab.key" class="i-lucide-check text-[16px]" />
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenuPortal>
    </DropdownMenuRoot>
  </div>
</template>
