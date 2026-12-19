import type { BillingPeriod, PlanId } from '#shared/utils/plans'

/** The order page for a plan; signed-out buyers sign in first and land on it. */
export function orderPath(plan: PlanId, period: BillingPeriod) {
  return `/langganan/bayar?plan=${plan}&period=${period}`
}

/**
 * Buying a plan: plan cards open the order page (`review`), which pays (`pay`). DOKU's page
 * opens over Kelana on tablets and up (`framed`), as a full page on phones and for Midtrans.
 */
export function useCheckout() {
  const session = useSessionStore()
  const localePath = useLocalePath()
  const { apiFetch } = useApi()
  const { flash } = useToast()
  const { t } = useI18n()
  const { confirm } = useConfirm()
  const busy = ref(false)
  /** the DOKU page shown over the order page */
  const framed = ref<{ url: string; orderId: string } | null>(null)
  /** closed before paying: the order and its page, to reopen */
  const unfinished = ref<{ url: string; orderId: string } | null>(null)

  function review(plan: PlanId, period: BillingPeriod) {
    const to = orderPath(plan, period)
    return navigateTo(localePath(session.authed ? to : `/masuk?next=${encodeURIComponent(to)}`))
  }

  /** Open a payment page: over the page when it's DOKU's and the screen is wide enough. */
  function open(url: string, orderId: string) {
    unfinished.value = null
    if (url.startsWith('/')) return navigateTo(localePath(url))
    if (isDokuPayUrl(url) && window.matchMedia(`(min-width: ${FRAME_MIN_WIDTH}px)`).matches) {
      framed.value = { url, orderId }
      return
    }
    window.location.href = url
  }

  async function pay(plan: PlanId, period: BillingPeriod, code?: string) {
    busy.value = true
    try {
      const { redirectUrl, orderId } = await apiFetch<{ redirectUrl: string; orderId: string }>('/api/billing/checkout', { method: 'POST', body: { plan, period, ...(code ? { code } : {}) } })
      await open(redirectUrl, orderId)
    } catch (e) {
      const data = (e as { data?: { message?: string; data?: { reason?: string; redirectUrl?: string; orderId?: string } } }).data
      // their own payment with this code is still open: offer to go back to it
      if (data?.data?.reason === 'open_elsewhere' && data.data.redirectUrl) {
        const go = await confirm({ title: t('billing.promo.openTitle'), message: data.message || '', confirmLabel: t('billing.promo.openCta') })
        if (go) await open(data.data.redirectUrl, data.data.orderId || '')
        return
      }
      flash(data?.message || t('billing.failed'))
    } finally {
      busy.value = false
    }
  }

  /** Paid already? Then on to the return page, which finishes activating. */
  async function check(orderId: string): Promise<boolean> {
    if (!orderId) return false
    try {
      const { status } = await apiFetch<{ status: string }>(`/api/billing/orders/${encodeURIComponent(orderId)}`)
      if (status === 'paid') {
        await navigateTo(localePath(`/langganan/saya?order_id=${encodeURIComponent(orderId)}`))
        return true
      }
    } catch { /* treat as not paid yet */ }
    return false
  }

  /** The DOKU page was closed: paid in the meantime, or note it as unfinished. */
  async function frameClosed() {
    const f = framed.value
    framed.value = null
    if (!f) return
    if (await check(f.orderId)) return
    unfinished.value = f
  }

  async function recheck() {
    const u = unfinished.value
    if (u && !await check(u.orderId)) flash(t('billing.checkout.stillUnpaid'))
  }

  return { busy, framed, unfinished, review, pay, open, frameClosed, recheck }
}
