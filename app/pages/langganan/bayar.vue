<script setup lang="ts">
import { isBillingPeriod, isPlanId, orderPreview, PLANS, type BillingPeriod, type PlanId } from '#shared/utils/plans'

/**
 * The order page: what buying this plan does (from the plan now to the new one, the dates,
 * the code, the total) as a ticket, then pay. DOKU's page opens over it on wider screens.
 * Public so a signed-out visitor is sent to sign in with the way back (the route guard
 * would drop it).
 */
definePageMeta({ public: true })
const { t } = useI18n()
const route = useRoute()
const localePath = useLocalePath()
const session = useSessionStore()
const { rp } = useMoney()
const { sub, loaded, refresh } = useSubscription()
const promo = usePromo()
const { busy, framed, unfinished, pay, open, frameClosed, recheck } = useCheckout()

const plan = computed<PlanId | null>(() => (isPlanId(route.query.plan) ? route.query.plan : null))
const period = computed<BillingPeriod>(() => (isBillingPeriod(route.query.period) ? route.query.period : '1m'))
const p = computed(() => (plan.value ? PLANS[plan.value] : null))
const short = (id: PlanId) => PLANS[id].name.replace('Kelana ', '')
useHead({ title: () => (p.value ? t('billing.checkout.title', { plan: short(p.value.id) }) : t('billing.title')) + ' · Kelana' })

const ready = ref(false)
onMounted(async () => {
  if (!plan.value) return navigateTo(localePath('/langganan'), { replace: true })
  if (!session.authed) return navigateTo(localePath(`/masuk?next=${encodeURIComponent(route.fullPath.replace(/^\/en(?=\/|$)/, ''))}`), { replace: true })
  const stored = readStoredCode()
  await Promise.all([
    loaded.value ? null : refresh(),
    stored && stored !== promo.code.value ? promo.apply(stored) : null,
  ])
  ready.value = true
})

const preview = computed(() => (plan.value ? orderPreview(sub.value, plan.value, period.value) : null))
const fmt = (d: Date | string | null) => (d ? new Date(d).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : '–')
const fmtLong = (d: Date | string | null) => (d ? new Date(d).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }) : '–')

/** The code's price for this plan, or why it can't be used here. */
const cell = computed(() => (plan.value && promo.code.value ? promo.cell(plan.value, period.value) : undefined))
const discounted = computed(() => (promo.isOk(cell.value) ? cell.value : null))
const codeMiss = computed(() => (cell.value && !promo.isOk(cell.value) ? promo.reasonText(cell.value) : ''))
const list = computed(() => (p.value ? p.value.prices[period.value] : 0))
const total = computed(() => (discounted.value ? discounted.value.amount : list.value))

/** Under "Jadi": what this order adds. */
const gain = computed(() => {
  const v = preview.value
  if (!v || !p.value) return ''
  if (v.kind === 'upgrade') {
    return v.extraDays
      ? t('billing.checkout.extra', { n: v.extraDays, plan: short(v.from!) }, v.extraDays)
      : t('billing.checkout.noCredit', { plan: short(v.from!) })
  }
  return t('billing.checkout.adds', { period: t('billing.period.' + period.value) })
})

const blocked = computed(() => !ready.value || !preview.value || preview.value.kind === 'lower' || !!codeMiss.value)
function submit() {
  if (blocked.value || !plan.value) return
  pay(plan.value, period.value, discounted.value ? promo.code.value : undefined)
}
</script>

<template>
  <div class="flex-1 w-full max-w-[1000px] mx-auto p-[26px_16px_60px] md:p-[30px_32px_60px] flex flex-col gap-5 anim-rise">
    <div class="app-sky">
      <NuxtLink :to="localePath(`/langganan?period=${period}`)" class="inline-flex items-center gap-[6px] text-[14px] font-700 text-teal-700 hover:underline">
        <i class="i-lucide-arrow-left text-[16px]" aria-hidden="true" />{{ $t('billing.checkout.back') }}
      </NuxtLink>
      <h1 v-if="p" class="font-display text-[28px] sm:text-[38px] font-700 tracking-[-.02em] leading-[1.1] mt-2">{{ $t('billing.checkout.title', { plan: short(p.id) }) }}</h1>
    </div>

    <ClientOnly>
      <div v-if="!ready || !p || !preview" class="tkt tkt-skel" aria-busy="true">
        <div class="tkt-main"><div class="skel w-[140px] h-[26px]" /><div class="skel w-full h-[54px] mt-5" /><div class="skel w-3/4 h-[40px] mt-4" /></div>
        <div class="tkt-stub"><div class="skel w-full h-[22px]" /><div class="skel w-full h-[36px] mt-4" /><div class="skel w-full h-[50px] mt-4" /></div>
      </div>

      <article v-else class="tkt">
        <!-- the journey: the plan now to the plan bought -->
        <div class="tkt-main">
          <span class="tkt-chip">{{ p.name }} · {{ $t('billing.period.' + period) }}</span>
          <div class="tkt-route">
            <div class="min-w-0">
              <small>{{ $t('billing.checkout.now') }}</small>
              <b>{{ preview.from ? PLANS[preview.from].name : $t('billing.checkout.noPlan') }}</b>
              <span v-if="preview.from">{{ $t('billing.checkout.left', { n: preview.daysLeft }, preview.daysLeft) }}</span>
            </div>
            <div class="tkt-line" aria-hidden="true"><i class="i-lucide-plane" /></div>
            <div class="min-w-0 text-right">
              <small>{{ $t('billing.checkout.becomes') }}</small>
              <b>{{ p.name }}</b>
              <span>{{ gain }}</span>
            </div>
          </div>
          <dl class="tkt-facts">
            <div><dt>{{ preview.kind === 'extend' ? $t('billing.checkout.extendFrom') : $t('billing.checkout.start') }}</dt><dd>{{ preview.kind === 'extend' ? fmt(sub.expiresAt) : fmt(new Date()) }}</dd></div>
            <div><dt>{{ $t('billing.checkout.until') }}</dt><dd>{{ fmt(preview.end) }}</dd></div>
            <div><dt>{{ $t('billing.checkout.trips') }}</dt><dd>{{ p.maxTrips }}</dd></div>
            <div><dt>{{ $t('billing.checkout.members') }}</dt><dd>{{ $t('billing.checkout.membersValue', { n: p.maxMembers }) }}</dd></div>
          </dl>
          <div class="mt-4"><BillingPromoField :miss="codeMiss" /></div>
          <p v-if="codeMiss" class="tkt-warn" role="alert">{{ $t('billing.checkout.codeMiss') }}</p>
        </div>

        <!-- the stub: price and pay -->
        <div class="tkt-stub">
          <div class="tkt-row"><span>{{ $t('billing.checkout.price') }}</span><b class="money">{{ rp(list) }}</b></div>
          <div v-if="discounted" class="tkt-row text-teal-700"><span>{{ $t('billing.checkout.code', { code: promo.code.value }) }}</span><b class="money">−{{ rp(discounted.discount) }}</b></div>
          <div class="tkt-dash" aria-hidden="true" />
          <div class="tkt-total"><span>{{ $t('billing.checkout.total') }}</span><b class="money">{{ rp(total) }}</b></div>
          <p v-if="preview.kind === 'lower'" class="tkt-warn">{{ $t('billing.checkout.lower', { plan: PLANS[preview.from!].name, date: fmtLong(sub.expiresAt) }) }}</p>
          <button type="button" class="tkt-pay" :disabled="blocked || busy" @click="submit">
            {{ busy ? $t('billing.opening') : total ? $t('billing.checkout.pay', { amount: rp(total) }) : $t('billing.checkout.payFree') }}
          </button>
          <p class="text-[12.5px] text-muted mt-2">{{ $t('billing.checkout.noRenew') }}</p>
          <i18n-t keypath="legal.agreePay" tag="p" class="text-[12.5px] text-muted mt-1 leading-[1.5]" scope="global">
            <template #terms><NuxtLink :to="localePath('/syarat') + '#refund'" class="underline font-600 text-ink-2">{{ $t('legal.termsRefund') }}</NuxtLink></template>
          </i18n-t>
        </div>
      </article>

      <!-- closed DOKU's page before paying -->
      <div v-if="unfinished" class="note-card p-[18px_20px] max-w-[560px] self-center" style="--r:-1deg" role="status">
        <p class="font-display text-[18px] font-700">{{ $t('billing.checkout.unfinishedTitle') }}</p>
        <p class="text-[14px] text-ink-2 mt-1">{{ $t('billing.checkout.unfinishedBody') }}</p>
        <div class="flex flex-wrap gap-2 mt-3">
          <CoreButton class="!py-[10px] !px-[16px] !text-[14px]" @click="open(unfinished.url, unfinished.orderId)">{{ $t('billing.checkout.resume') }}</CoreButton>
          <CoreButton variant="ghost" class="!py-[10px] !px-[16px] !text-[14px] !bg-white" @click="recheck">{{ $t('billing.checkout.recheck') }}</CoreButton>
        </div>
      </div>

      <BillingPayFrame v-if="framed" :url="framed.url" @close="frameClosed" />
    </ClientOnly>
  </div>
</template>

<style scoped>
/* the ticket: two pieces with real notches cut where the stub tears off (so the sky shows
   through), one shadow around the whole shape */
.tkt { --n: 11px; display: grid; grid-template-columns: minmax(0, 1fr) 300px; filter: drop-shadow(0 0 1px rgba(16, 38, 43, .2)) drop-shadow(0 8px 12px rgba(16, 38, 43, .09)); }
.tkt-main, .tkt-stub { --hole: #0000 calc(var(--n) - .5px), #000 var(--n); }
.tkt-main { padding: 22px 24px; border-radius: 18px 0 0 18px; background: linear-gradient(135deg, #fff 40%, #F2F9F8); min-width: 0;
  -webkit-mask: radial-gradient(circle var(--n) at 100% 0, var(--hole)) top / 100% 51% no-repeat, radial-gradient(circle var(--n) at 100% 100%, var(--hole)) bottom / 100% 51% no-repeat;
  mask: radial-gradient(circle var(--n) at 100% 0, var(--hole)) top / 100% 51% no-repeat, radial-gradient(circle var(--n) at 100% 100%, var(--hole)) bottom / 100% 51% no-repeat; }
.tkt-stub { padding: 22px; border-radius: 0 18px 18px 0; background: #fff; border-left: 2px dashed #E8E1D0; display: flex; flex-direction: column;
  -webkit-mask: radial-gradient(circle var(--n) at 0 0, var(--hole)) top / 100% 51% no-repeat, radial-gradient(circle var(--n) at 0 100%, var(--hole)) bottom / 100% 51% no-repeat;
  mask: radial-gradient(circle var(--n) at 0 0, var(--hole)) top / 100% 51% no-repeat, radial-gradient(circle var(--n) at 0 100%, var(--hole)) bottom / 100% 51% no-repeat; }
.tkt-skel .tkt-main, .tkt-skel .tkt-stub { background: #fff; }
.tkt-chip { display: inline-flex; padding: 4px 11px; border-radius: 999px; background: #DEEEEC; color: #0A4F55; font-size: 13px; font-weight: 700; }
.tkt-route { display: grid; grid-template-columns: minmax(0, auto) minmax(40px, 1fr) minmax(0, auto); align-items: center; gap: 14px; margin-top: 16px; }
.tkt-route small, .tkt-facts dt { display: block; font-size: 11.5px; font-weight: 800; letter-spacing: .07em; text-transform: uppercase; color: #566669; }
.tkt-route b { display: block; font-family: var(--font-display, 'Bricolage Grotesque'), sans-serif; font-size: 22px; font-weight: 800; letter-spacing: -.015em; line-height: 1.15; }
.tkt-route span { display: block; font-size: 13px; font-weight: 600; color: #33474C; }
.tkt-line { position: relative; border-top: 2px dashed #0E6E76; }
.tkt-line i { position: absolute; right: -6px; top: -11px; font-size: 18px; color: #0E6E76; rotate: 45deg; }
.tkt-facts { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px 18px; margin: 18px 0 0; }
.tkt-facts dd { margin: 2px 0 0; font-size: 15px; font-weight: 700; }
.tkt-row { display: flex; justify-content: space-between; gap: 12px; padding: 6px 0; font-size: 14.5px; }
.tkt-dash { border-top: 2px dashed #E8E1D0; margin: 8px 0; }
.tkt-total { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; padding: 4px 0 14px; font-weight: 700; }
.tkt-total b { font-family: var(--font-display, 'Bricolage Grotesque'), sans-serif; font-size: 30px; font-weight: 800; letter-spacing: -.02em; }
.tkt-pay { width: 100%; min-height: 52px; margin-top: auto; border-radius: 14px; background: #B8521F; color: #fff; font-size: 16px; font-weight: 800; transition: background .15s; }
.tkt-pay:hover:not(:disabled) { background: #9A4318; }
.tkt-pay:disabled { opacity: .45; cursor: not-allowed; }
.tkt-pay:focus-visible { outline: 2px solid #0E6E76; outline-offset: 2px; }
.tkt-warn { margin: 10px 0 12px; padding: 9px 12px; border-radius: 12px; background: #FCE3D3; color: #8A3A12; font-size: 13.5px; }
.skel { border-radius: 10px; background: #F1EEE1; }
@media (max-width: 719px) {
  .tkt { grid-template-columns: 1fr; }
  .tkt-main { border-radius: 18px 18px 0 0; padding: 18px;
    -webkit-mask: radial-gradient(circle var(--n) at 0 100%, var(--hole)) left / 51% 100% no-repeat, radial-gradient(circle var(--n) at 100% 100%, var(--hole)) right / 51% 100% no-repeat;
    mask: radial-gradient(circle var(--n) at 0 100%, var(--hole)) left / 51% 100% no-repeat, radial-gradient(circle var(--n) at 100% 100%, var(--hole)) right / 51% 100% no-repeat; }
  .tkt-stub { border-radius: 0 0 18px 18px; border-left: 0; border-top: 2px dashed #E8E1D0; padding: 18px;
    -webkit-mask: radial-gradient(circle var(--n) at 0 0, var(--hole)) left / 51% 100% no-repeat, radial-gradient(circle var(--n) at 100% 0, var(--hole)) right / 51% 100% no-repeat;
    mask: radial-gradient(circle var(--n) at 0 0, var(--hole)) left / 51% 100% no-repeat, radial-gradient(circle var(--n) at 100% 0, var(--hole)) right / 51% 100% no-repeat; }
  .tkt-route b { font-size: 19px; }
  .tkt-facts { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .tkt-pay { margin-top: 4px; }
}
</style>
