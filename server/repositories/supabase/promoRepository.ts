import type { PostgrestError, SupabaseClient } from '@supabase/supabase-js'
import type { BillingPeriod, PlanId } from '../../../shared/utils/plans'
import { cleanSocials, MIN_CHARGE, normalizeCode, wibEndExclusive, wibStart, type PromoCode, type PromoCodeInput, type PromoCodeStats, type PromoReason, type Referrer, type ReferrerInput, type ReferrerStats, type LedgerMonth, type Payout, type PayoutInput, type PromoReport } from '../../../shared/utils/promo'
import { PromoAdminError, type PromoCheck, type PromoOrderResult, type PromoRepository } from '../types'

/** promo_check's jsonb (snake_case, with ids) → what the server uses. */
export function mapCheck(r: Record<string, unknown>): PromoCheck {
  switch (r.result) {
    case 'ok': return { result: 'ok', amount: Number(r.amount), discount: Number(r.discount) }
    case 'resume': return { result: 'resume', orderId: String(r.order_id), redirectUrl: String(r.redirect_url), amount: Number(r.amount), discount: Number(r.discount) }
    case 'busy': return { result: 'busy' }
    default: return {
      result: 'refused',
      reason: (r.reason as PromoReason) ?? 'not_found',
      ...(r.starts_at ? { startsAt: String(r.starts_at) } : {}),
      ...('plans' in r ? { plans: r.plans as PlanId[] | null, periods: r.periods as BillingPeriod[] | null } : {}),
      ...(r.order_id ? { orderId: String(r.order_id), plan: r.plan as PlanId, period: r.period as BillingPeriod, redirectUrl: String(r.redirect_url) } : {}),
    }
  }
}

function mapCode(r: Record<string, unknown>): PromoCode {
  return {
    id: r.id as string,
    code: r.code as string,
    name: r.name as string,
    referrerId: (r.referrer_id as string) ?? null,
    discountType: r.discount_type as PromoCode['discountType'],
    discountValue: r.discount_value as number,
    maxDiscount: (r.max_discount as number) ?? null,
    plans: (r.plans as PlanId[]) ?? null,
    periods: (r.periods as BillingPeriod[]) ?? null,
    startsAt: (r.starts_at as string) ?? null,
    endsAt: (r.ends_at as string) ?? null,
    maxUses: (r.max_uses as number) ?? null,
    maxUsesPerUser: (r.max_uses_per_user as number) ?? null,
    newUsersOnly: !!r.new_users_only,
    active: !!r.active,
    createdAt: r.created_at as string,
  }
}
const codeRow = (i: PromoCodeInput) => ({
  code: normalizeCode(i.code),
  name: i.name.trim(),
  referrer_id: i.referrerId || null,
  discount_type: i.discountType,
  discount_value: i.discountValue,
  max_discount: i.discountType === 'percent' ? i.maxDiscount : null,
  plans: i.plans,
  periods: i.periods,
  starts_at: i.startDate ? wibStart(i.startDate) : null,
  ends_at: i.endDate ? wibEndExclusive(i.endDate) : null,
  max_uses: i.maxUses,
  max_uses_per_user: i.maxUsesPerUser,
  new_users_only: i.newUsersOnly,
  active: i.active,
})
function mapReferrer(r: Record<string, unknown>): Referrer {
  return {
    id: r.id as string,
    name: r.name as string,
    email: (r.email as string) ?? null,
    phone: (r.phone as string) ?? null,
    socials: (r.socials as Referrer['socials']) ?? {},
    note: (r.note as string) ?? null,
    commissionPercent: r.commission_percent == null ? null : Number(r.commission_percent),
    createdAt: r.created_at as string,
  }
}
function mapPayout(r: Record<string, unknown>): Payout {
  return {
    id: r.id as string,
    referrerId: r.referrer_id as string,
    month: r.month as string,
    amount: Number(r.amount),
    paidOn: r.paid_on as string,
    method: (r.method as string) ?? null,
    reference: (r.reference as string) ?? null,
    note: (r.note as string) ?? null,
    createdAt: r.created_at as string,
  }
}
const referrerRow = (i: ReferrerInput) => ({
  name: i.name.trim(),
  email: i.email?.trim().toLowerCase() || null,
  phone: i.phone?.trim() || null,
  socials: cleanSocials(i.socials),
  note: i.note?.trim() || null,
  commission_percent: i.commissionPercent,
})
const n = (v: unknown) => Number(v ?? 0)

/** Database rule → admin error; anything else is rethrown. */
function adminError(e: PostgrestError | null): never | void {
  if (!e) return
  if (e.message?.includes('promo_locked')) throw new PromoAdminError('locked')
  if (e.code === '23505') throw new PromoAdminError('duplicate')
  if (e.code === '23503') throw new PromoAdminError('in_use')
  throw e
}

/** Promo codes and referrers (service role; routes gate access). Rules live in SQL (0013). */
export class SupabasePromoRepository implements PromoRepository {
  constructor(private readonly sb: SupabaseClient) {}

  async quote(code: string, userId: string, prices: Record<PlanId, Record<BillingPeriod, number>>) {
    const { data, error } = await this.sb.rpc('promo_quote', { p_code: code, p_user: userId, p_prices: prices, p_min_charge: MIN_CHARGE })
    if (error) throw error
    const out = {} as Record<PlanId, Record<BillingPeriod, PromoCheck>>
    for (const [plan, cells] of Object.entries(data as Record<string, Record<string, Record<string, unknown>>>)) {
      out[plan as PlanId] = {} as Record<BillingPeriod, PromoCheck>
      for (const [period, r] of Object.entries(cells)) out[plan as PlanId][period as BillingPeriod] = mapCheck(r)
    }
    return out
  }

  async createOrder(i: { code: string; userId: string; plan: PlanId; period: BillingPeriod; list: number; orderId: string; freeOrderId: string }): Promise<PromoOrderResult> {
    const { data, error } = await this.sb.rpc('create_promo_order', {
      p_code: i.code, p_user: i.userId, p_plan: i.plan, p_period: i.period, p_list: i.list,
      p_order_id: i.orderId, p_free_order_id: i.freeOrderId, p_min_charge: MIN_CHARGE,
    })
    if (error) throw error
    const r = data as Record<string, unknown>
    if (r.result === 'created') return { result: 'created', orderId: String(r.order_id), amount: Number(r.amount), discount: Number(r.discount) }
    return mapCheck(r) as PromoOrderResult
  }

  async attach(code: string, userId: string) {
    const { error } = await this.sb.rpc('promo_attach', { p_code: code, p_user: userId })
    if (error) throw error
  }

  async listCodes() {
    const [codes, stats] = await Promise.all([
      this.sb.from('promo_codes').select('*').order('created_at', { ascending: false }),
      this.sb.from('promo_code_stats').select('*'),
    ])
    if (codes.error) throw codes.error
    if (stats.error) throw stats.error
    const by = new Map((stats.data ?? []).map((s) => [s.promo_code_id as string, s]))
    return (codes.data ?? []).map((r) => {
      const s = by.get(r.id) ?? {}
      const st: PromoCodeStats = { paidUses: n(s.paid_uses), buyers: n(s.buyers), holding: n(s.holding), revenue: n(s.revenue), discountGiven: n(s.discount_given), signups: n(s.signups), newAccounts: n(s.new_accounts), locked: !!s.locked }
      return { ...mapCode(r), stats: st }
    })
  }
  async createCode(i: PromoCodeInput) {
    const { data, error } = await this.sb.from('promo_codes').insert(codeRow(i)).select('*').single()
    adminError(error)
    return mapCode(data!)
  }
  async updateCode(id: string, i: PromoCodeInput) {
    const { data, error } = await this.sb.from('promo_codes').update(codeRow(i)).eq('id', id).select('*').maybeSingle()
    adminError(error)
    if (!data) throw new PromoAdminError('not_found')
    return mapCode(data)
  }
  async setCodeActive(id: string, active: boolean) {
    const { data, error } = await this.sb.from('promo_codes').update({ active }).eq('id', id).select('id')
    adminError(error)
    if (!data?.length) throw new PromoAdminError('not_found')
  }
  async deleteCode(id: string) {
    const { error } = await this.sb.from('promo_codes').delete().eq('id', id)
    adminError(error)
  }

  async listReferrers() {
    const [refs, stats] = await Promise.all([
      this.sb.from('referrers').select('*').order('name'),
      this.sb.from('promo_referrer_stats').select('*'),
    ])
    if (refs.error) throw refs.error
    if (stats.error) throw stats.error
    const by = new Map((stats.data ?? []).map((s) => [s.referrer_id as string, s]))
    return (refs.data ?? []).map((r) => {
      const s = by.get(r.id) ?? {}
      const st: ReferrerStats = { codes: n(s.codes), paidUses: n(s.paid_uses), buyers: n(s.buyers), revenue: n(s.revenue), discountGiven: n(s.discount_given), holding: n(s.holding), signups: n(s.signups), newAccounts: n(s.new_accounts) }
      return { ...mapReferrer(r), stats: st }
    })
  }
  async createReferrer(i: ReferrerInput) {
    const { data, error } = await this.sb.from('referrers').insert(referrerRow(i)).select('*').single()
    adminError(error)
    return mapReferrer(data!)
  }
  async updateReferrer(id: string, i: ReferrerInput) {
    const { data, error } = await this.sb.from('referrers').update(referrerRow(i)).eq('id', id).select('*').maybeSingle()
    adminError(error)
    if (!data) throw new PromoAdminError('not_found')
    return mapReferrer(data)
  }
  async deleteReferrer(id: string) {
    const { error } = await this.sb.from('referrers').delete().eq('id', id)
    adminError(error)
  }

  async report(month: string | null) {
    const { data, error } = await this.sb.rpc('promo_report', { p_month: month })
    if (error) throw error
    return data as PromoReport
  }
  async ledger(referrerId: string) {
    const { data, error } = await this.sb.rpc('referrer_ledger', { p_referrer: referrerId })
    if (error) throw error
    return (data ?? []) as LedgerMonth[]
  }
  async listPayouts(referrerId: string) {
    const { data, error } = await this.sb.from('referral_payouts').select('*').eq('referrer_id', referrerId)
      .order('month', { ascending: false }).order('paid_on', { ascending: false })
    if (error) throw error
    return (data ?? []).map(mapPayout)
  }
  async createPayout(referrerId: string, i: PayoutInput, createdBy: string) {
    const { data, error } = await this.sb.from('referral_payouts').insert({
      referrer_id: referrerId, month: i.month, amount: i.amount, paid_on: i.paidOn,
      method: i.method?.trim() || null, reference: i.reference?.trim() || null, note: i.note?.trim() || null, created_by: createdBy,
    }).select('*').single()
    if (error?.code === '23503') throw new PromoAdminError('not_found')
    adminError(error)
    return mapPayout(data!)
  }
  async deletePayout(referrerId: string, id: string) {
    const { data, error } = await this.sb.from('referral_payouts').delete().eq('id', id).eq('referrer_id', referrerId).select('id')
    adminError(error)
    if (!data?.length) throw new PromoAdminError('not_found')
  }
}
