<script setup lang="ts">
import { categoryRows } from '~/utils/derive'
import type { Trip } from '~/types/domain'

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
  <div v-if="trip" class="flex-1 w-full max-w-[880px] mx-auto p-[30px_16px_60px] md:p-[30px_32px_60px] flex flex-col gap-8">
    <div>
      <div class="text-[14px] font-700 text-teal-700">{{ $t('demo.title') }}</div>
      <h1 class="font-display text-[32px] font-600 mt-1">{{ trip.name }}</h1>
      <div class="text-[16px] text-ink-2 mt-1">{{ trip.place }}</div>
    </div>

    <div class="bg-teal-100 rounded-card p-[14px_18px] flex flex-wrap items-center justify-between gap-3">
      <p class="text-[14px] text-ink-2 flex-1 basis-[280px]">{{ $t('demo.note') }}</p>
      <NuxtLink :to="localePath('/langganan')"><CoreButton variant="primary" class="!px-[16px] !py-[10px]">{{ $t('demo.cta') }}</CoreButton></NuxtLink>
    </div>

    <section class="flex flex-col gap-5">
      <h2 class="font-display text-[24px] font-600">{{ $t('demo.days') }}</h2>
      <div v-for="(d, i) in trip.days" :key="i" class="flat">
        <div class="flex items-baseline gap-3 flex-wrap">
          <span class="text-[16px] font-700">{{ d.long }}</span>
          <span v-if="d.title" class="text-[14px] text-muted">{{ d.title }}</span>
        </div>
        <div class="flex flex-col gap-[10px] mt-3">
          <div v-for="a in byTime(d)" :key="a.id" class="flex gap-3 items-start">
            <span class="money text-[14px] text-teal-700 w-[48px] shrink-0">{{ a.time || '–' }}</span>
            <div class="min-w-0 flex-1">
              <div class="text-[14px] font-600">{{ a.title }}</div>
              <div v-if="a.place" class="text-[12px] text-muted">{{ a.place }}</div>
            </div>
            <span v-if="a.cost" class="money text-[14px] text-ink-2">{{ rp(a.cost) }}</span>
          </div>
          <div v-if="!d.acts.length" class="text-[14px] text-muted">{{ $t('demo.noActs') }}</div>
        </div>
      </div>
    </section>

    <section class="flex flex-col gap-3">
      <h2 class="font-display text-[24px] font-600">{{ $t('demo.budget') }}</h2>
      <div class="flat flex flex-col gap-2">
        <div v-for="c in categories" :key="c.name" class="flex justify-between gap-3 text-[14px]">
          <span>{{ c.label }}</span><span class="money">{{ rp(c.alloc) }}</span>
        </div>
        <div class="flex justify-between gap-3 text-[16px] font-700 border-t border-sand-line2 pt-3 mt-1">
          <span>{{ $t('demo.total') }}</span><span class="money">{{ rp(total) }}</span>
        </div>
      </div>
    </section>

    <section class="flex flex-col gap-3">
      <h2 class="font-display text-[24px] font-600">{{ $t('demo.packing') }}</h2>
      <div class="flat grid gap-4" style="grid-template-columns:repeat(auto-fit,minmax(min(220px,100%),1fr))">
        <div v-for="g in trip.packing" :key="g.name">
          <div class="text-[14px] font-700">{{ g.name }}</div>
          <div v-for="item in g.items" :key="item.id" class="text-[14px] text-ink-2 mt-1">{{ item.label }}</div>
        </div>
      </div>
    </section>
  </div>
</template>
