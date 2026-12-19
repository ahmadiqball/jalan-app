import { PERIOD_LABELS, PLANS, purchaseExpiry, switchCredit, type BillingPeriod, type PlanId } from '#shared/utils/plans'

/** Start paying for a plan. Signed-out buyers log in first and resume on /langganan. */
export function useCheckout() {
  const session = useSessionStore()
  const localePath = useLocalePath()
  const { apiFetch } = useApi()
  const { flash } = useToast()
  const { t } = useI18n()
  const { confirm } = useConfirm()
  const { sub, loaded, refresh } = useSubscription()
  const busy = ref('')

  /** Moving to a higher plan converts the paid time left, so say what they get before paying. */
  async function confirmSwitch(plan: PlanId, period: BillingPeriod) {
    if (!loaded.value) await refresh()
    const { plan: from, expiresAt, creditPool, creditFrom } = sub.value
    if (!from || !expiresAt || PLANS[plan].rank <= PLANS[from].rank) return true
    const current = { plan: from, expiresAt, creditPool, creditFrom }
    const { daysLeft, extraDays } = switchCredit(current, plan)
    const date = purchaseExpiry(current, plan, period).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })
    return confirm({
      title: t('billing.switch.title', { plan: PLANS[plan].name }),
      message: extraDays
        ? t('billing.switch.message', { days: daysLeft, from: PLANS[from].name, extra: extraDays, plan: PLANS[plan].name, period: PERIOD_LABELS[period], date })
        : t('billing.switch.messageNoCredit', { days: daysLeft, from: PLANS[from].name, date }),
      confirmLabel: t('billing.switch.confirm'),
    })
  }

  async function start(plan: PlanId, period: BillingPeriod, code?: string) {
    if (!session.authed) {
      const next = `/langganan?plan=${plan}&period=${period}`
      return navigateTo(localePath(`/masuk?next=${encodeURIComponent(next)}`))
    }
    busy.value = plan
    try {
      if (!await confirmSwitch(plan, period)) {
        busy.value = ''
        return
      }
      const { redirectUrl } = await apiFetch<{ redirectUrl: string }>('/api/billing/checkout', { method: 'POST', body: { plan, period, ...(code ? { code } : {}) } })
      window.location.href = redirectUrl
    } catch (e) {
      busy.value = ''
      const data = (e as { data?: { message?: string; data?: { reason?: string; redirectUrl?: string } } }).data
      // their own payment with this code is still open: offer to go back to it
      if (data?.data?.reason === 'open_elsewhere' && data.data.redirectUrl) {
        const go = await confirm({ title: t('billing.promo.openTitle'), message: data.message || '', confirmLabel: t('billing.promo.openCta') })
        if (go) window.location.href = data.data.redirectUrl
        return
      }
      flash(data?.message || t('billing.failed'))
    }
  }
  return { busy, start }
}
