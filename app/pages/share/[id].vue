<script setup lang="ts">
definePageMeta({ layout: 'blank', public: true })
import { matDef } from '~/utils/motifs'
import { tripCover } from '~/utils/categories'
import { dayColor } from '~/utils/route-book'

import type { Trip } from '~/types/domain'

const route = useRoute()
const trips = useTripsStore()
const { flash } = useToast()
const { t } = useI18n()
const localePath = useLocalePath()

// Owner viewing their own trip resolves from the local store; a public viewer
// (not signed in) has no local data, so fetch the shared copy.
const remote = ref<Trip | null>(null)
const loaded = ref(false)
const local = computed(() => trips.byId(route.params.id as string))
const trip = computed(() => local.value ?? remote.value)
const sorted = (acts: Trip['days'][number]['acts']) => acts.slice().sort((x, y) => (x.time || '99').localeCompare(y.time || '99'))
const cover = computed(() => (trip.value ? tripCover(trip.value) : ''))

onMounted(async () => {
  if (local.value) { loaded.value = true; return }
  try {
    remote.value = await $fetch<Trip>(`/api/share/${route.params.id}`)
  } catch {
    remote.value = null
  }
  loaded.value = true
})

useHead(() => ({ title: (trip.value?.name ?? 'Trip') + ' · Kelana' }))

function copyLink() {
  try {
    navigator.clipboard?.writeText(window.location.href)
  } catch {
    /* ignore */
  }
  flash(t('sharePage.copied'))
}
</script>

<template>
  <div class="min-h-[100svh] paper-map">
    <ClientOnly>
      <template v-if="trip">
        <!-- the cover: the trip as a pinned polaroid under a morning sky -->
        <header class="sh-sky">
          <div class="max-w-[880px] mx-auto px-5 sm:px-6 pt-6 pb-10 sm:pb-12 grid gap-6 sm:grid-cols-[minmax(0,1fr)_240px] items-center">
            <div class="min-w-0">
              <NuxtLink :to="localePath('/')" class="inline-block" :aria-label="$t('sharePage.home')"><CoreLogo :size="30" /></NuxtLink>
              <p class="text-[13px] font-700 text-teal-700 mt-6 tabular-nums">{{ $t('sharePage.plan', { n: trip.days.length }, trip.days.length) }}</p>
              <h1 class="font-display text-[34px] sm:text-[44px] font-700 leading-[1.05] tracking-[-.02em] mt-1 [text-wrap:balance]">{{ trip.name }}</h1>
              <p class="text-[15px] text-ink-2 mt-2">{{ [trip.place, trip.dates].filter(Boolean).join(' · ') }}</p>
              <div class="flex gap-2 flex-wrap mt-5">
                <CoreButton variant="ghost" class="!px-[16px] !py-[9px] !text-[14px] !bg-white" @click="copyLink">
                  <i class="i-lucide-link text-[16px]" aria-hidden="true" /> {{ $t('sharePage.copy') }}
                </CoreButton>
              </div>
            </div>
            <div class="sh-polaroid lx-tape" :style="{ background: matDef(trip.mat).bg }" aria-hidden="true">
              <img v-if="cover" :src="cover" alt="">
              <CoreCover v-else :mat="trip.mat" :photo-size="0" class="!absolute inset-[10px_10px_34px]" />
              <span class="sh-caption">{{ trip.place?.split(',')[0] || trip.name }}</span>
            </div>
          </div>
        </header>

        <main class="max-w-[880px] mx-auto px-4 sm:px-6 pb-16 -mt-4 flex flex-col gap-5">
          <!-- each day as a ticket: the stub carries the day, the body the plan -->
          <section v-for="(d, i) in trip.days" :key="i" class="sh-day" :style="{ '--c': dayColor(i) }" :aria-labelledby="'sh-d' + i">
            <div class="sh-stub">
              <span class="text-[11px] font-800 uppercase tracking-[.12em] opacity-85">{{ $t('sharePage.day', { n: '' }).trim() }}</span>
              <span class="font-display text-[34px] font-800 leading-none tabular-nums">{{ i + 1 }}</span>
              <span v-if="d.long && d.long !== $t('sharePage.day', { n: i + 1 })" class="text-[12px] font-700 leading-tight mt-2 opacity-90">{{ d.long }}</span>
            </div>
            <div class="min-w-0 p-[16px_18px_18px]">
              <h2 :id="'sh-d' + i" class="font-display text-[19px] font-700 leading-tight">{{ d.title || $t('sharePage.day', { n: i + 1 }) }}</h2>
              <ol v-if="d.acts.length" class="flex flex-col mt-3">
                <li v-for="a in sorted(d.acts)" :key="a.id" class="sh-act">
                  <span class="sh-time tabular-nums">{{ a.time || '–' }}</span>
                  <span class="min-w-0">
                    <span class="block text-[15px] font-600 leading-snug">{{ a.title }}</span>
                    <span v-if="a.place" class="block text-[13px] text-muted mt-[1px]">{{ a.place }}</span>
                  </span>
                </li>
              </ol>
              <p v-else class="text-[14px] text-muted mt-2">{{ $t('sharePage.noActs') }}</p>
            </div>
          </section>

          <!-- the invitation to make one's own, as a note at the end -->
          <aside class="sh-note lx-pin" style="--pin:#F0713A">
            <h2 class="font-display text-[22px] font-700 leading-tight">{{ $t('sharePage.ctaTitle') }}</h2>
            <p class="text-[14.5px] text-ink-2 mt-2 leading-[1.5]">{{ $t('sharePage.ctaBody') }}</p>
            <NuxtLink :to="localePath('/')" class="inline-block mt-4"><CoreButton variant="primary">{{ $t('sharePage.cta') }}</CoreButton></NuxtLink>
          </aside>
          <p class="text-center text-[12px] text-muted">{{ $t('sharePage.madeWith') }}</p>
        </main>
      </template>

      <div v-else class="min-h-[100svh] grid place-items-center p-6">
        <div class="sh-note lx-pin text-center max-w-[360px]" style="--pin:#0E6E76">
          <template v-if="loaded">
            <i class="i-lucide-map-pin-off text-[26px]" aria-hidden="true" />
            <p class="text-[15px] mt-2 leading-[1.5]">{{ $t('sharePage.notFound') }}</p>
            <NuxtLink :to="localePath('/')" class="inline-block mt-4"><CoreButton variant="ghost" class="!bg-white">{{ $t('sharePage.home') }}</CoreButton></NuxtLink>
          </template>
          <p v-else class="text-[15px] text-ink-2">{{ $t('sharePage.loading') }}</p>
        </div>
      </div>
      <template #fallback><div class="min-h-[100svh] grid place-items-center text-muted">{{ $t('sharePage.loading') }}</div></template>
    </ClientOnly>
  </div>
</template>

<style scoped>
.sh-sky { background: linear-gradient(180deg, #A9DAEC 0%, #E3F0EC 60%, rgba(251, 250, 245, 0) 100%); }
.sh-polaroid { position: relative; justify-self: center; width: min(240px, 70vw); aspect-ratio: 4 / 4.6; padding: 10px 10px 34px; background: #fff !important; border-radius: 3px; rotate: 3deg; box-shadow: 0 26px 40px -26px rgba(16, 38, 43, .7); }
.sh-polaroid img { width: 100%; height: 100%; object-fit: cover; display: block; border-radius: 2px; }
.sh-caption { position: absolute; left: 0; right: 0; bottom: 8px; text-align: center; font-family: 'Bricolage Grotesque', system-ui, sans-serif; font-weight: 700; font-size: 15px; color: #10262B; }
@media (max-width: 639px) { .sh-polaroid { display: none; } }
.sh-day { display: grid; grid-template-columns: 92px minmax(0, 1fr); background: #fff; border-radius: 16px; overflow: hidden; box-shadow: 0 18px 30px -26px rgba(16, 38, 43, .7), inset 0 0 0 1px rgba(16, 38, 43, .06); }
.sh-stub { position: relative; display: flex; flex-direction: column; padding: 16px 12px; background: var(--c); color: #fff; border-right: 2px dashed rgba(255, 255, 255, .7); }
.sh-act { display: grid; grid-template-columns: 54px minmax(0, 1fr); gap: 10px; align-items: start; padding: 9px 0; border-top: 1px dashed #E8E1D0; }
.sh-act:first-child { border-top: 0; padding-top: 2px; }
.sh-time { justify-self: start; font-size: 12px; font-weight: 700; color: #0A4F55; background: #DEEEEC; border-radius: 8px; padding: 3px 7px; margin-top: 1px; }
.sh-note { position: relative; margin-top: 12px; padding: 26px 22px 22px; background: #FFE9A8; color: #10262B; border-radius: 3px 3px 16px 3px; rotate: -1deg; box-shadow: 0 26px 36px -26px rgba(16, 38, 43, .7); }
@media (max-width: 479px) { .sh-day { grid-template-columns: 72px minmax(0, 1fr); } .sh-stub { padding: 14px 10px; } .sh-stub .font-display { font-size: 28px; } }
</style>
