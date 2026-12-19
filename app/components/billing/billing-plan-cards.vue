<script setup lang="ts">
import { PLAN_LIST, PLANS, type BillingPeriod, type Plan, type PlanId } from '#shared/utils/plans'
import type { Quote, QuoteCell } from '#shared/utils/promo'

const props = defineProps<{ period: BillingPeriod; current?: PlanId | null; busy?: string; quote?: Quote | null }>()
const emit = defineEmits<{ select: [PlanId] }>()
const { t } = useI18n()
const { rp } = useMoney()

function feats(p: Plan): string[] {
  return [
    p.maxTrips === 1 ? t('billing.feat.tripOne') : t('billing.feat.trips', { n: p.maxTrips }),
    t('billing.feat.members', { n: p.maxMembers }),
    t('billing.feat.tools'),
    p.maxBudgetVersions == null ? t('billing.feat.versions') : t('billing.feat.versionOne'),
    p.guides ? t('billing.feat.guides') : t('billing.feat.publicGuides'),
    ...(p.newsletter ? [t('billing.feat.newsletter')] : []),
  ]
}
/** This plan's price with the code, if one is applied and fits. */
function promo(p: Plan): Extract<QuoteCell, { amount: number }> | null {
  const c = props.quote?.[p.id]?.[props.period]
  return c && 'amount' in c ? c : null
}
/** A code is applied but this plan can't use it. */
const promoMiss = (p: Plan) => !!props.quote && !promo(p)
const blocked = (p: Plan) => !!props.current && PLANS[props.current].rank > p.rank
function cta(p: Plan) {
  if (props.busy === p.id) return t('billing.opening')
  if (props.current === p.id) return t('billing.extend')
  return t('billing.choose')
}
</script>

<template>
  <!-- side by side on wide screens; a swipe row of tickets on phones so the page stays short -->
  <div class="plans">
    <article
      v-for="(p, i) in PLAN_LIST"
      :key="p.id"
      class="plan"
      :class="{ popular: p.id === 'plus', mine: current === p.id }"
      :style="{ '--band': ['#9ED3E6', '#0E6E76', '#F6C453', '#F0713A'][i % 4], '--band-fg': i % 4 === 1 ? '#fff' : '#10262B' }"
    >
      <span v-if="p.id === 'plus' && current !== p.id" class="plan-stamp">{{ $t('billing.popular') }}</span>
      <header class="plan-band">
        <span class="text-[12px] font-800 uppercase tracking-[.14em] opacity-80">Kelana</span>
        <h3 class="font-display text-[24px] font-800 tracking-[-.02em] leading-none mt-1">{{ p.name.replace('Kelana ', '') }}</h3>
        <span v-if="current === p.id" class="plan-mine"><i class="i-lucide-badge-check text-[14px]" aria-hidden="true" />{{ $t('billing.active') }}</span>
      </header>
      <div class="px-[22px] pt-[18px] pb-[16px] flex gap-[7px] items-baseline flex-wrap">
        <template v-if="promo(p)">
          <s class="w-full text-[15px] text-muted tabular-nums">{{ rp(p.prices[period]) }}</s>
          <span class="text-[30px] font-700 tracking-[-.02em] whitespace-nowrap tabular-nums">{{ promo(p)!.amount ? rp(promo(p)!.amount) : $t('billing.promo.free') }}</span>
          <span class="text-[14px] text-ink-2">{{ $t('billing.per.' + period) }}</span>
          <span class="promo-save">{{ $t('billing.promo.save', { amount: rp(promo(p)!.discount) }) }}</span>
        </template>
        <template v-else>
          <span class="text-[30px] font-700 tracking-[-.02em] whitespace-nowrap tabular-nums">{{ rp(p.prices[period]) }}</span>
          <span class="text-[14px] text-ink-2">{{ $t('billing.per.' + period) }}</span>
          <span v-if="promoMiss(p)" class="w-full text-[13px] text-muted">{{ $t('billing.promo.notForPlan') }}</span>
        </template>
      </div>
      <div class="plan-tear" aria-hidden="true" />
      <ul class="px-[22px] pt-[16px] flex flex-col gap-[9px]">
        <li v-for="f in feats(p)" :key="f" class="flex gap-[9px] items-start text-[14px] leading-[1.5]">
          <i class="i-lucide-check text-[16px] mt-[2px] shrink-0 text-teal-700" aria-hidden="true" />
          <span>{{ f }}</span>
        </li>
      </ul>
      <div class="p-[22px] pt-[20px] mt-auto">
        <button
          type="button"
          class="plan-cta"
          :class="p.id === 'plus' ? 'primary' : ''"
          :disabled="!!busy || blocked(p)"
          @click="emit('select', p.id)"
        >
          {{ cta(p) }}
        </button>
      </div>
    </article>
  </div>
</template>

<style scoped>
.plan { position: relative; display: flex; flex-direction: column; background: #fff; border-radius: 18px; box-shadow: 0 24px 40px -32px rgba(16, 38, 43, .8), inset 0 0 0 1px rgba(16, 38, 43, .07); transition: translate .25s; }
.plan:hover { translate: 0 -3px; }
.plan.popular { box-shadow: 0 30px 50px -30px rgba(16, 38, 43, .85), inset 0 0 0 2px #0E6E76; }
.plan.mine { box-shadow: 0 24px 40px -32px rgba(16, 38, 43, .8), inset 0 0 0 2px #F6C453; }
.plan-band { position: relative; padding: 18px 22px 16px; background: var(--band); color: var(--band-fg); border-radius: 18px 18px 0 0; }
.plan-mine { position: absolute; right: 16px; top: 16px; display: inline-flex; align-items: center; gap: 5px; padding: 4px 10px; border-radius: 999px; background: #fff; color: #10262B; font-size: 12px; font-weight: 800; }
.plan-stamp { position: absolute; z-index: 2; right: -8px; top: -14px; rotate: 8deg; padding: 6px 12px; border-radius: 8px; background: #B8521F; color: #fff; font-size: 12px; font-weight: 800; letter-spacing: .04em; box-shadow: 0 8px 14px -8px rgba(0, 0, 0, .6); }
/* the tear line between the ticket and its stub, with a notch on each side */
.plan-tear { position: relative; height: 0; border-top: 2px dashed #E8E1D0; margin: 0 14px; }
.plan-tear::before, .plan-tear::after { content: ''; position: absolute; top: -11px; width: 20px; height: 20px; border-radius: 999px; background: var(--paper, #FBFAF5); box-shadow: inset 0 0 0 1px rgba(16, 38, 43, .07); }
.plan-tear::before { left: -25px; clip-path: inset(0 0 0 50%); }
.plan-tear::after { right: -25px; clip-path: inset(0 50% 0 0); }
.promo-save { display: inline-flex; padding: 3px 9px; border-radius: 999px; background: #DCEFEF; color: #0A4F55; font-size: 12.5px; font-weight: 800; }
.plan-cta { width: 100%; min-height: 48px; border-radius: 999px; font-size: 15px; font-weight: 700; color: #0A4F55; box-shadow: inset 0 0 0 1.5px rgba(14, 110, 118, .4); transition: background .15s; }
.plan-cta:hover:not(:disabled) { background: #DCEFEF; }
.plan-cta.primary { background: #B8521F; color: #fff; box-shadow: none; }
.plan-cta.primary:hover:not(:disabled) { background: #9A4318; }
.plan-cta:disabled { opacity: .45; cursor: not-allowed; }
.plans { display: grid; gap: 28px 18px; padding-top: 14px; grid-template-columns: repeat(auto-fit, minmax(min(228px, 100%), 1fr)); }
@media (max-width: 639px) {
  .plans { display: flex; overflow-x: auto; scroll-snap-type: x mandatory; scrollbar-width: none; margin-inline: -16px; padding: 18px 16px 24px; scroll-padding-inline: 16px; gap: 14px; }
  .plans::-webkit-scrollbar { display: none; }
  .plan { flex: 0 0 min(84%, 320px); scroll-snap-align: start; }
  .plan-stamp { right: 6px; }
}
@media (prefers-reduced-motion: reduce) { .plan { transition: none; } }
</style>
