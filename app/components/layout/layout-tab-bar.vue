<script setup lang="ts">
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

</script>

<template>
  <!-- stacked folder tabs: each section a folder in its own colour; the open one comes forward and joins its page -->
  <nav class="max-w-[1400px] mx-auto px-2 md:px-[32px] pt-3" :aria-label="t('app.header.sections')">
    <div class="ftabs">
      <NuxtLink
        v-for="(tab, i) in tabs"
        :key="tab.key"
        :to="localePath(`/trip/${props.tripId}/${tab.key}`)"
        class="ftab"
        :class="{ on: current === tab.key }"
        :style="{ '--mark': tab.mark, zIndex: current === tab.key ? 20 : tabs.length - i }"
        :aria-current="current === tab.key ? 'page' : undefined"
        :aria-label="t('tabs.' + tab.key) + (hasDot(tab.key) ? ' · ' + dotLabel : '')"
        :title="t('tabs.' + tab.key)"
      >
        <i :class="tab.icon" class="text-[15px] shrink-0" aria-hidden="true" />
        <span class="ftab-l">{{ t('tabs.' + tab.key) }}</span>
        <span v-if="hasDot(tab.key)" class="ftab-dot" aria-hidden="true" />
      </NuxtLink>
    </div>
  </nav>
</template>

<style scoped>
.ftabs { display: flex; align-items: flex-end; padding-left: 2px; overflow-x: auto; overflow-y: hidden; scrollbar-width: none; }
.ftabs::-webkit-scrollbar { display: none; }
/* a folder tab: slanted sides, rounded top, a little behind its neighbour */
.ftab {
  position: relative; flex: none; display: inline-flex; align-items: center; gap: 6px; height: 34px; padding: 0 16px 0 14px; margin-right: -8px;
  color: #33474C; font-size: 13px; font-weight: 700; white-space: nowrap; isolation: isolate; translate: 0 3px;
  transition: translate .18s, color .18s;
}
.ftab::before {
  content: ''; position: absolute; inset: 0; z-index: -1; border-radius: 10px 10px 0 0;
  background: color-mix(in srgb, var(--mark) 18%, #F4F1E8);
  box-shadow: inset 0 0 0 1px rgba(16, 38, 43, .07), -3px 0 6px -4px rgba(16, 38, 43, .35);
  transform: perspective(40px) rotateX(5deg); transform-origin: bottom;
  transition: background-color .18s;
}
.ftab i { color: color-mix(in srgb, var(--mark) 75%, #10262B); }
.ftab:hover { translate: 0 0; color: #10262B; }
.ftab:hover::before { background: color-mix(in srgb, var(--mark) 26%, #F4F1E8); }
/* the open folder: its colour, full height, flush with the page below */
.ftab.on { translate: 0 0; height: 38px; color: #10262B; font-weight: 800; }
.ftab.on::before { background: color-mix(in srgb, var(--mark) 30%, #fff); box-shadow: -3px 0 6px -4px rgba(16, 38, 43, .35); }
.ftab:focus-visible { outline: 2px solid #0E6E76; outline-offset: -2px; border-radius: 10px 10px 0 0; }
.ftab-dot { width: 7px; height: 7px; border-radius: 999px; background: #C0392B; flex: none; }
/* phones: the closed folders show only their icon */
@media (max-width: 767px) {
  .ftab { padding: 0 13px 0 12px; margin-right: -6px; }
  .ftab:not(.on) .ftab-l { display: none; }
}
@media (prefers-reduced-motion: reduce) { .ftab, .ftab::before { transition: none; } }
</style>
