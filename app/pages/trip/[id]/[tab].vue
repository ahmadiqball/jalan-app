<script setup lang="ts">
import OverviewTab from '~/components/overview/overview-tab.vue'
import DaysTab from '~/components/days/days-tab.vue'
import TransportTab from '~/components/transport/transport-tab.vue'
import BudgetTab from '~/components/budget/budget-tab.vue'
import ExpensesTab from '~/components/expenses/expenses-tab.vue'
import PackingTab from '~/components/packing/packing-tab.vue'
import OutfitTab from '~/components/outfit/outfit-tab.vue'
import MembersTab from '~/components/members/members-tab.vue'

const route = useRoute()
const trips = useTripsStore()

const TAB_COMPONENTS = {
  overview: OverviewTab,
  days: DaysTab,
  transport: TransportTab,
  budget: BudgetTab,
  expenses: ExpensesTab,
  packing: PackingTab,
  outfit: OutfitTab,
  members: MembersTab,
} as const

const tripId = computed(() => route.params.id as string)
const tab = computed(() => route.params.tab as string)
const trip = computed(() => trips.byId(tripId.value))
const mark = computed(() => (TRIP_TABS.find((x) => x.key === tab.value) || TRIP_TABS[0]).mark)
const tabComp = computed(() => TAB_COMPONENTS[tab.value as keyof typeof TAB_COMPONENTS] || OverviewTab)

useHead(() => ({ title: (trip.value?.name ?? 'Trip') + ' · Kelana' }))
</script>

<template>
  <ClientOnly>
    <div v-if="trip" class="flex-1 flex flex-col anim-rise">
      <LayoutTripHeader :trip="trip" />
      <!-- the open folder: a rim in the section's colour around a sheet of white paper, so fields sit on white -->
      <div class="flex-1 w-full max-w-[1400px] mx-auto px-2 md:px-[32px] pb-8">
        <div class="folder" :style="{ '--mark': mark }">
          <div class="folder-paper p-[18px_14px_48px] md:p-[26px_28px_56px]" style="--sheet:#fff">
            <component :is="tabComp" :key="tab" :trip="trip" />
          </div>
        </div>
      </div>
      <OverlayActivitySheet :trip="trip" />
      <OverlayEditTrip :trip="trip" />
      <OverlayShare :trip="trip" />
      <PresenceHost :trip="trip" />
    </div>
    <div v-else class="flex-1 flex items-center justify-center p-16 text-muted">
      Trip tidak ditemukan.
      <NuxtLink to="/beranda" class="ml-2 text-teal-600 font-600">Kembali</NuxtLink>
    </div>

    <template #fallback>
      <SkeletonTrip />
    </template>
  </ClientOnly>
</template>

<style scoped>
.folder { position: relative; background: color-mix(in srgb, var(--mark) 30%, #fff); border-radius: 0 16px 16px 16px; padding: 6px; transition: background-color .25s; }
.folder-paper { background: #fff; border-radius: 12px; min-height: 60vh; box-shadow: 0 1px 0 rgba(16, 38, 43, .06), 0 18px 30px -28px rgba(16, 38, 43, .5); }
@media (max-width: 767px) { .folder { border-radius: 0 12px 12px 12px; padding: 4px; } .folder-paper { border-radius: 9px; } }
</style>
