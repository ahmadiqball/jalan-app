import { PERIOD_LABELS, PLANS, type BillingPeriod, type PlanId } from '#shared/utils/plans'
import { isValidCode, normalizeCode, type PromoReason, type Quote, type QuoteCell } from '#shared/utils/promo'

/** The code from a shared link or the plans page, kept on this device for 30 days. */
const KEY = 'kelana-promo'
const KEEP_MS = 30 * 86400_000

export function readStoredCode(): string {
  if (typeof localStorage === 'undefined') return ''
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || 'null') as { code?: string; savedAt?: number } | null
    if (!v?.code || !v.savedAt || Date.now() - v.savedAt > KEEP_MS) return ''
    return isValidCode(v.code) ? v.code : ''
  } catch {
    return ''
  }
}
export function storeCode(code: string) {
  if (typeof localStorage === 'undefined') return
  const c = normalizeCode(code)
  if (isValidCode(c)) localStorage.setItem(KEY, JSON.stringify({ code: c, savedAt: Date.now() }))
}
export function clearStoredCode() {
  if (typeof localStorage !== 'undefined') localStorage.removeItem(KEY)
}

/** A promo code on the plans page: its quote for every plan, and the reason it can't be used. */
export function usePromo() {
  const code = useState('promo-code', () => '')
  const quote = useState<Quote | null>('promo-quote', () => null)
  const checking = useState('promo-checking', () => false)
  const error = useState('promo-error', () => '')
  const { apiFetch } = useApi()
  const { t } = useI18n()

  const isOk = (c?: QuoteCell): c is Extract<QuoteCell, { amount: number }> => !!c && 'amount' in c
  const cell = (plan: PlanId, period: BillingPeriod): QuoteCell | undefined => quote.value?.[plan]?.[period]

  function reasonText(c: Extract<QuoteCell, { reason: PromoReason }>): string {
    const what = c.reason === 'not_eligible'
      ? [c.plans?.map((p) => PLANS[p].name.replace('Kelana ', '')).join(', '), c.periods?.map((p) => t('billing.period.' + p)).join(', ')].filter(Boolean).join(' · ')
      : c.plan ? `${PLANS[c.plan].name} ${c.period ? PERIOD_LABELS[c.period] : ''}`.trim() : ''
    const date = c.startsAt ? new Date(c.startsAt).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta' }) : ''
    return t('billing.promo.reason.' + c.reason, { what, date })
  }

  /** When no plan can use the code, the one reason to show by the field. */
  const blocked = computed(() => {
    if (!quote.value) return ''
    const cells = Object.values(quote.value).flatMap((r) => Object.values(r))
    if (cells.some(isOk)) return ''
    const reasons = cells.filter((c): c is Extract<QuoteCell, { reason: PromoReason }> => !isOk(c))
    // a code that only fits some plans says which; otherwise the first reason
    const pick = reasons.find((c) => c.reason !== 'not_eligible') || reasons[0]
    return pick ? reasonText(pick) : ''
  })

  async function apply(raw: string): Promise<boolean> {
    const c = normalizeCode(raw)
    error.value = ''
    if (!isValidCode(c)) {
      error.value = t('billing.promo.reason.not_found')
      return false
    }
    checking.value = true
    try {
      const r = await apiFetch<{ code: string; prices: Quote }>('/api/billing/promo/quote', { method: 'POST', body: { code: c } })
      code.value = r.code
      quote.value = r.prices
      storeCode(r.code)
      return !blocked.value
    } catch {
      error.value = t('billing.promo.failed')
      return false
    } finally {
      checking.value = false
    }
  }
  function clear() {
    code.value = ''
    quote.value = null
    error.value = ''
    clearStoredCode()
  }

  return { code, quote, checking, error, blocked, cell, isOk, reasonText, apply, clear }
}
