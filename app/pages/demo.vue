<script setup lang="ts">
import { categoryRows } from '~/utils/derive'
import type { Trip } from '~/types/domain'
import { dayColor } from '~/utils/route-book'

definePageMeta({ public: true })
const { t } = useI18n()
useHead({ title: () => t('demo.title') + ' · Kelana' })

const localePath = useLocalePath()
const { rp } = useMoney()

const { data } = await useFetch<Trip[]>('/api/templates', { key: 'demo-trip' })
const trip = computed(() => data.value?.[0] ?? null)
const categories = computed(() => (trip.value ? categoryRows(trip.value).filter((c) => c.alloc) : []))
const total = computed(() => categories.value.reduce((n, c) => n + c.alloc, 0))
const byTime = (day: Trip['days'][number]) => day.acts.slice().sort((x, y) => (x.time || '99').localeCompare(y.time || '99'))
</script>

<template>
  <div v-if="trip" class="flex-1 w-full max-w-[1100px] mx-auto p-[30px_16px_64px] md:p-[30px_32px_72px] flex flex-col gap-7 anim-rise">
    <header class="app-sky flex flex-wrap items-end justify-between gap-5">
      <div class="min-w-0">
        <p class="text-[13px] font-700 text-teal-700">{{ $t('demo.title') }}</p>
        <h1 class="font-display text-[32px] sm:text-[42px] font-700 leading-[1.08] tracking-[-.02em] mt-1">{{ trip.name }}</h1>
        <p class="text-[15px] text-ink-2 mt-1">{{ trip.place }}</p>
      </div>
      <!-- the catch, said plainly on a note -->
      <aside class="dm-note lx-pin" style="--pin:#F0713A">
        <p class="text-[14px] leading-[1.5]">{{ $t('demo.note') }}</p>
        <NuxtLink :to="localePath('/langganan')" class="inline-block mt-3"><CoreButton variant="primary" class="!px-[16px] !py-[10px]">{{ $t('demo.cta') }}</CoreButton></NuxtLink>
      </aside>
    </header>

    <div class="grid gap-7 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] items-start">
      <!-- days as tickets -->
      <section class="flex flex-col gap-4" aria-labelledby="dm-days">
        <h2 id="dm-days" class="font-display text-[24px] font-700">{{ $t('demo.days') }}</h2>
        <article v-for="(d, i) in trip.days" :key="i" class="dm-day" :style="{ '--c': dayColor(i) }">
          <div class="dm-stub" aria-hidden="true"><span class="font-display text-[30px] font-800 leading-none tabular-nums">{{ i + 1 }}</span></div>
          <div class="min-w-0 p-[14px_16px_16px]">
            <h3 class="flex items-baseline gap-2 flex-wrap"><span class="text-[15px] font-800">{{ d.long }}</span><span v-if="d.title" class="text-[14px] text-muted">{{ d.title }}</span></h3>
            <ol v-if="d.acts.length" class="flex flex-col mt-2">
              <li v-for="a in byTime(d)" :key="a.id" class="dm-act">
                <span class="dm-time tabular-nums">{{ a.time || '–' }}</span>
                <span class="min-w-0">
                  <span class="block text-[14.5px] font-600 leading-snug">{{ a.title }}</span>
                  <span v-if="a.place" class="block text-[12.5px] text-muted">{{ a.place }}</span>
                </span>
                <span v-if="a.cost" class="dm-cost money">{{ rp(a.cost) }}</span>
              </li>
            </ol>
            <p v-else class="text-[14px] text-muted mt-2">{{ $t('demo.noActs') }}</p>
          </div>
        </article>
      </section>

      <div class="flex flex-col gap-7 lg:sticky lg:top-[calc(var(--topbar-h)+16px)]">
        <!-- the budget as a receipt -->
        <section aria-labelledby="dm-budget">
          <h2 id="dm-budget" class="font-display text-[24px] font-700">{{ $t('demo.budget') }}</h2>
          <div class="dm-receipt mt-3">
            <div v-for="c in categories" :key="c.name" class="flex justify-between gap-3 text-[14px] py-[7px] border-b border-dashed border-sand-line2">
              <span>{{ c.label }}</span><span class="money font-600">{{ rp(c.alloc) }}</span>
            </div>
            <div class="flex justify-between gap-3 text-[16px] font-800 pt-3">
              <span>{{ $t('demo.total') }}</span><span class="money">{{ rp(total) }}</span>
            </div>
          </div>
        </section>

        <!-- packing as a checklist card -->
        <section aria-labelledby="dm-pack">
          <h2 id="dm-pack" class="font-display text-[24px] font-700">{{ $t('demo.packing') }}</h2>
          <div class="dm-list lx-tape mt-3 grid gap-4" style="grid-template-columns:repeat(auto-fit,minmax(min(150px,100%),1fr))">
            <div v-for="g in trip.packing" :key="g.name">
              <p class="text-[12px] font-800 uppercase tracking-[.1em] text-muted">{{ g.name }}</p>
              <ul class="mt-2 flex flex-col gap-[7px]">
                <li v-for="item in g.items" :key="item.id" class="flex items-center gap-2 text-[14px]"><span class="dm-box" aria-hidden="true" />{{ item.label }}</li>
              </ul>
            </div>
          </div>
        </section>
      </div>
    </div>
  </div>
</template>

<style scoped>
.dm-note { position: relative; flex: 0 1 340px; padding: 22px 18px 18px; background: #FFE9A8; color: #10262B; border-radius: 3px 3px 14px 3px; rotate: 1.2deg; box-shadow: 0 24px 34px -26px rgba(16, 38, 43, .7); }
.dm-day { display: grid; grid-template-columns: 64px minmax(0, 1fr); background: #fff; border-radius: 16px; overflow: hidden; box-shadow: 0 18px 30px -26px rgba(16, 38, 43, .7), inset 0 0 0 1px rgba(16, 38, 43, .06); }
.dm-stub { display: grid; place-items: center; background: var(--c); color: #fff; border-right: 2px dashed rgba(255, 255, 255, .7); }
.dm-act { display: grid; grid-template-columns: 52px minmax(0, 1fr) auto; gap: 10px; align-items: start; padding: 8px 0; border-top: 1px dashed #E8E1D0; }
.dm-act:first-child { border-top: 0; }
.dm-time { justify-self: start; font-size: 12px; font-weight: 700; color: #0A4F55; background: #DEEEEC; border-radius: 8px; padding: 3px 7px; margin-top: 1px; }
.dm-cost { font-size: 12px; font-weight: 700; color: #9C4718; border: 1.5px dashed #F0B48C; border-radius: 8px; padding: 2px 7px; white-space: nowrap; }
.dm-receipt { position: relative; padding: 14px 18px 18px; background: #fff; box-shadow: 0 20px 30px -24px rgba(16, 38, 43, .7); rotate: -.6deg; }
.dm-receipt::after { content: ''; position: absolute; left: 0; right: 0; bottom: -8px; height: 8px; background: radial-gradient(circle at 6px 0, #fff 6px, transparent 6.5px) 0 0 / 12px 8px repeat-x; }
.dm-list { position: relative; padding: 20px 18px 18px; background: #fff; border-radius: 14px; box-shadow: 0 20px 30px -24px rgba(16, 38, 43, .7); }
.dm-box { width: 16px; height: 16px; flex: none; border: 2px solid #0E6E76; border-radius: 5px; }
@media (max-width: 479px) { .dm-day { grid-template-columns: 48px minmax(0, 1fr); } .dm-stub .font-display { font-size: 24px; } }
</style>
