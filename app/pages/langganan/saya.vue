<script setup lang="ts">
import { isTripActive, PERIOD_LABELS, PLANS, type BillingPeriod, type PlanId } from '#shared/utils/plans'

const { t } = useI18n()
useHead({ title: () => t('billing.mine.title') + ' · Kelana' })

interface Order { id: string; plan: PlanId; period: BillingPeriod; amount: number; status: 'pending' | 'paid' | 'failed'; paymentType: string | null; createdAt: string; paidAt: string | null; promoCode?: string | null; discountAmount?: number; resumeUrl?: string | null }

const route = useRoute()
const localePath = useLocalePath()
const trips = useTripsStore()
const session = useSessionStore()
const { apiFetch } = useApi()
const { flash } = useToast()
const { confirm } = useConfirm()
const { rp } = useMoney()
const { sub, refresh } = useSubscription()

const orders = ref<Order[]>([])
const loading = ref(true)
const cancelling = ref(false)
const checking = ref(false)

const plan = computed(() => (sub.value.plan ? PLANS[sub.value.plan] : null))
// the same colour band each plan has on the plan tickets
const BANDS: Record<string, [string, string]> = { lite: ['#9ED3E6', '#10262B'], plus: ['#0E6E76', '#fff'], premium: ['#F6C453', '#10262B'] }
const band = computed(() => BANDS[sub.value.plan || ''] || ['#F6C453', '#10262B'])
const fmtDate = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }) : '–')
const activeTrips = computed(() => trips.userTrips.filter((x) => tripRole(x, session.email) === 'owner' && isTripActive(x)).length)
const methodLabel = (o: Order) => (o.paymentType === 'promo' ? t('billing.promo.label') : o.paymentType ? o.paymentType.replace(/_/g, ' ').toUpperCase() : '–')

async function load() {
  loading.value = true
  try {
    orders.value = await apiFetch<Order[]>('/api/billing/orders')
  } catch {
    flash(t('billing.mine.loadFailed'))
  } finally {
    loading.value = false
  }
}

/** Back from the payment page: the webhook or this check activates the plan, usually within seconds. */
async function awaitOrder(id: string) {
  checking.value = true
  try {
    for (let i = 0; i < 15; i++) {
      const { status } = await apiFetch<{ status: string }>(`/api/billing/orders/${encodeURIComponent(id)}`)
      if (status === 'paid') {
        await refresh()
        flash(t('billing.paid'))
        return
      }
      if (status === 'failed') {
        flash(t('billing.notPaid'))
        return
      }
      await new Promise((r) => setTimeout(r, 2000))
    }
    flash(t('billing.pending'))
  } catch {
    flash(t('billing.pending'))
  } finally {
    checking.value = false
    navigateTo({ query: {} }, { replace: true })
  }
}

onMounted(async () => {
  const { order_id: id } = route.query
  if (typeof id === 'string') await awaitOrder(id)
  load()
})

async function cancel() {
  const ok = await confirm({
    title: t('billing.mine.cancelTitle'),
    message: t('billing.mine.cancelMsg', { date: fmtDate(sub.value.expiresAt) }),
    confirmLabel: t('billing.mine.cancelCta'),
    danger: true,
  })
  if (!ok) return
  cancelling.value = true
  try {
    await apiFetch('/api/billing/cancel', { method: 'POST' })
    await refresh()
    flash(t('billing.mine.cancelled'))
  } catch {
    flash(t('billing.mine.cancelFailed'))
  } finally {
    cancelling.value = false
  }
}
</script>

<template>
  <div class="flex-1 w-full max-w-[860px] mx-auto p-[30px_16px_60px] md:p-[30px_32px_60px] flex flex-col gap-5 anim-rise">
    <h1 class="app-sky font-display text-[32px] sm:text-[40px] font-700 tracking-[-.02em] leading-[1.1]">{{ $t('billing.mine.title') }}</h1>

    <div v-if="checking" class="card p-[14px_18px] text-[14px] text-ink-2 flex items-center gap-2">
      <i class="i-lucide-loader-circle animate-spin text-teal-600 text-[16px]" /> {{ $t('billing.checking') }}
    </div>

    <!-- current plan, as the ticket you bought -->
    <article v-if="plan" class="my-ticket" :style="{ '--band': band[0], '--band-fg': band[1] }">
      <header class="my-band">
        <span class="text-[12px] font-800 uppercase tracking-[.14em] opacity-80">Kelana</span>
        <div class="flex items-center gap-2 flex-wrap mt-1">
          <h2 class="font-display text-[26px] font-800 tracking-[-.02em] leading-none">{{ plan.name.replace('Kelana ', '') }}</h2>
          <span class="my-status" :class="{ off: sub.cancelledAt }">{{ sub.cancelledAt ? $t('billing.mine.statusCancelled') : $t('billing.active') }}</span>
        </div>
      </header>
      <div class="p-[16px_20px] flex flex-wrap items-center justify-between gap-3">
        <p class="text-[15px] text-ink-2">{{ $t(sub.cancelledAt ? 'billing.mine.endsOn' : 'billing.mine.activeUntil', { date: fmtDate(sub.expiresAt) }) }}</p>
        <NuxtLink :to="localePath('/langganan')"><CoreButton variant="primary" class="!px-[16px] !py-[10px] !text-[14px]">{{ $t('billing.mine.manage') }}</CoreButton></NuxtLink>
      </div>
      <div class="my-tear" aria-hidden="true" />
      <dl class="grid grid-cols-2 gap-3 p-[16px_20px_18px]">
        <div><dt class="my-label">{{ $t('billing.mine.tripsUsed') }}</dt><dd class="money text-[22px] font-700 mt-1">{{ activeTrips }} / {{ plan.maxTrips }}</dd></div>
        <div><dt class="my-label">{{ $t('billing.mine.membersLimit') }}</dt><dd class="money text-[22px] font-700 mt-1">{{ plan.maxMembers }}</dd></div>
      </dl>
    </article>
    <button v-if="plan && !sub.cancelledAt" class="self-start min-h-10 text-[14px] font-600 text-warn-fg hover:underline disabled:opacity-50" :disabled="cancelling" @click="cancel">{{ $t('billing.mine.cancelCta') }}</button>
    <div v-else-if="!plan && sub.status === 'unlimited'" class="my-note text-[14px] text-ink-2">{{ $t('billing.unlimited') }}</div>
    <div v-else-if="!plan" class="my-note flex flex-col items-start gap-3">
      <p class="text-[16px] font-700">{{ $t('billing.mine.noPlan') }}</p>
      <NuxtLink :to="localePath('/langganan')"><CoreButton variant="primary" class="!px-[16px] !py-[10px] !text-[14px]">{{ $t('billing.choose') }}</CoreButton></NuxtLink>
    </div>

    <!-- payment history -->
    <div class="flex flex-col gap-3">
      <h2 class="font-display text-[22px] font-700 mt-3">{{ $t('billing.mine.history') }}</h2>
      <div v-if="loading" class="card p-[18px] text-[14px] text-muted">{{ $t('billing.mine.loading') }}</div>
      <div v-else-if="!orders.length" class="card p-[18px] text-[14px] text-muted">{{ $t('billing.mine.noOrders') }}</div>
      <div v-else class="my-receipt">
        <div v-for="o in orders" :key="o.id" class="py-[12px] border-b border-dashed border-sand-line2 last:border-0 flex items-center justify-between gap-3">
          <div class="min-w-0">
            <div class="text-[14px] font-600">{{ PLANS[o.plan].name }} · {{ PERIOD_LABELS[o.period] }}</div>
            <div class="text-[12px] text-muted mt-[2px]">{{ fmtDate(o.paidAt || o.createdAt) }} · {{ methodLabel(o) }}</div>
            <div v-if="o.promoCode" class="text-[12px] font-600 text-teal-700 mt-[2px]">
              {{ o.amount ? $t('billing.mine.withCode', { code: o.promoCode, amount: rp(o.discountAmount || 0) }) : $t('billing.mine.freeWithCode', { code: o.promoCode }) }}
            </div>
            <div class="money text-[12px] text-muted mt-[2px] truncate">{{ o.id }}</div>
          </div>
          <div class="flex flex-col items-end gap-[4px] shrink-0">
            <span class="money text-[14px] font-600">{{ rp(o.amount) }}</span>
            <span class="rounded-pill px-[8px] py-[3px] text-[12px] font-700 leading-none" :class="o.status === 'paid' ? 'bg-teal-100 text-teal-700' : o.status === 'failed' ? 'bg-warn-bg text-warn-fg' : 'bg-sand-100 text-ink-2'">{{ $t('billing.mine.order.' + o.status) }}</span>
            <a v-if="o.resumeUrl" :href="o.resumeUrl" class="text-[12px] font-700 text-teal-700 underline min-h-6 inline-flex items-center">{{ $t('billing.mine.resume') }}</a>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.my-ticket { position: relative; background: #fff; border-radius: 18px; box-shadow: 0 26px 40px -30px rgba(16, 38, 43, .8), inset 0 0 0 1px rgba(16, 38, 43, .07); }
.my-band { padding: 18px 20px 16px; background: var(--band); color: var(--band-fg); border-radius: 18px 18px 0 0; }
.my-status { display: inline-flex; align-items: center; padding: 4px 10px; border-radius: 999px; background: #fff; color: #0A4F55; font-size: 12px; font-weight: 800; }
.my-status.off { color: #9C4718; }
.my-tear { position: relative; height: 0; border-top: 2px dashed #E8E1D0; margin: 0 14px; }
.my-tear::before, .my-tear::after { content: ''; position: absolute; top: -11px; width: 20px; height: 20px; border-radius: 999px; background: #FBFAF5; box-shadow: inset 0 0 0 1px rgba(16, 38, 43, .07); }
.my-tear::before { left: -25px; clip-path: inset(0 0 0 50%); }
.my-tear::after { right: -25px; clip-path: inset(0 50% 0 0); }
.my-label { font-size: 11.5px; font-weight: 800; letter-spacing: .1em; text-transform: uppercase; color: #5E6E71; }
.my-note { padding: 22px 20px 20px; background: #FFE9A8; border-radius: 3px 3px 14px 3px; rotate: -.8deg; box-shadow: 0 22px 32px -24px rgba(16, 38, 43, .7); }
.my-receipt { position: relative; padding: 6px 18px 10px; background: #fff; box-shadow: 0 20px 30px -24px rgba(16, 38, 43, .7); }
.my-receipt::after { content: ''; position: absolute; left: 0; right: 0; bottom: -8px; height: 8px; background: radial-gradient(circle at 6px 0, #fff 6px, transparent 6.5px) 0 0 / 12px 8px repeat-x; }
</style>
