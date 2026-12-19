<script setup lang="ts">
import { isBillingPeriod, isPlanId, PLANS, type BillingPeriod } from '#shared/utils/plans'

definePageMeta({ public: true })
const { t } = useI18n()
useHead({ title: () => t('billing.title') + ' · Kelana' })

const route = useRoute()
const session = useSessionStore()
const { sub } = useSubscription()

const period = ref<BillingPeriod>(isBillingPeriod(route.query.period) ? route.query.period : '1m')
const { review } = useCheckout()
const promo = usePromo()

const planName = computed(() => (sub.value.plan ? PLANS[sub.value.plan].name : ''))
const until = computed(() => (sub.value.expiresAt
  ? new Date(sub.value.expiresAt).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })
  : ''))

onMounted(async () => {
  const { plan, period: chosen } = route.query
  // older links to a plan (before the order page): go straight to its order page
  if (isPlanId(plan) && isBillingPeriod(chosen)) return review(plan, chosen)
  // a code from a link or an earlier visit: price every plan with it first
  const stored = readStoredCode()
  if (session.authed && stored && stored !== promo.code.value) await promo.apply(stored)
})
</script>

<template>
  <div class="flex-1 w-full max-w-[1200px] mx-auto p-[30px_16px_60px] md:p-[30px_32px_60px] flex flex-col gap-5 anim-rise">
    <div class="app-sky flex flex-wrap items-end justify-between gap-4">
      <div class="max-w-[560px]">
        <div class="font-display text-[32px] sm:text-[40px] font-700 tracking-[-.02em] leading-[1.1]">{{ $t('billing.title') }}</div>
        <p class="text-[16px] text-ink-2 mt-[5px]">{{ $t('billing.subtitle') }}</p>
      </div>
      <BillingPeriodSwitch v-model="period" />
    </div>

    <!-- session comes from localStorage, so this can only render on the client -->
    <ClientOnly>
      <div v-if="sub.status === 'active'" class="card p-[14px_18px] text-[14px] text-ink-2">
        {{ $t('billing.currentUntil', { plan: planName, date: until }) }}
      </div>
      <div v-else-if="sub.status === 'unlimited' && session.authed" class="card p-[14px_18px] text-[14px] text-ink-2">{{ $t('billing.unlimited') }}</div>
    </ClientOnly>

    <ClientOnly><BillingPromoField /></ClientOnly>

    <BillingPlanCards :period="period" :current="sub.plan" :quote="promo.quote.value" @select="review($event, period)" />

    <div class="text-[12px] text-ink-2 leading-[1.6]">{{ $t('billing.fineprint') }}</div>
  </div>
</template>
