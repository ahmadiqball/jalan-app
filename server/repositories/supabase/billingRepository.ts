import type { SupabaseClient } from '@supabase/supabase-js'
import type { Subscription } from '../../../shared/utils/plans'
import type { BillingOrder, BillingRepository } from '../types'

function mapOrder(r: Record<string, unknown>): BillingOrder {
  return {
    id: r.id as string,
    userId: r.user_id as string,
    plan: r.plan as BillingOrder['plan'],
    period: r.period as BillingOrder['period'],
    amount: r.amount as number,
    status: r.status as BillingOrder['status'],
    paymentType: (r.payment_type as string) ?? null,
    createdAt: r.created_at as string,
    paidAt: (r.paid_at as string) ?? null,
    listAmount: (r.list_amount as number) ?? null,
    discountAmount: (r.discount_amount as number) ?? 0,
    promoCode: ((r.promo_codes as { code?: string } | null)?.code) ?? null,
    redirectUrl: (r.redirect_url as string) ?? null,
  }
}

const ORDER_COLS = '*, promo_codes(code)'
const SUB_COLS = 'plan, expires_at, cancelled_at, credit_pool, credit_from'
const mapSub = (d: Record<string, unknown>): Subscription => ({
  plan: d.plan as Subscription['plan'],
  expiresAt: d.expires_at as string,
  cancelledAt: (d.cancelled_at as string) ?? null,
  creditPool: (d.credit_pool as number) ?? null,
  creditFrom: (d.credit_from as string) ?? null,
})

/** Supabase subscription + order store (service-role; gated in routes). */
export class SupabaseBillingRepository implements BillingRepository {
  constructor(private readonly sb: SupabaseClient) {}

  async getSubscription(userId: string): Promise<Subscription | null> {
    const { data, error } = await this.sb.from('subscriptions').select(SUB_COLS).eq('user_id', userId).maybeSingle()
    if (error) throw error
    return data ? mapSub(data) : null
  }
  async saveSubscription(userId: string, sub: Subscription, prev: Subscription | null): Promise<boolean> {
    const row = { plan: sub.plan, expires_at: sub.expiresAt, cancelled_at: null, credit_pool: sub.creditPool ?? null, credit_from: sub.creditFrom ?? null, updated_at: new Date().toISOString() }
    if (!prev) {
      const { error } = await this.sb.from('subscriptions').insert({ user_id: userId, ...row })
      if (error?.code === '23505') return false // someone else created it first
      if (error) throw error
      return true
    }
    // compare-and-set: two payments landing together can't overwrite each other's extension
    const { data, error } = await this.sb.from('subscriptions').update(row)
      .eq('user_id', userId).eq('plan', prev.plan).eq('expires_at', prev.expiresAt).select('user_id')
    if (error) throw error
    return (data?.length ?? 0) > 0
  }
  async cancelSubscription(userId: string): Promise<void> {
    const now = new Date().toISOString()
    const { error } = await this.sb.from('subscriptions').update({ cancelled_at: now, updated_at: now }).eq('user_id', userId)
    if (error) throw error
  }
  async createOrder(order: Pick<BillingOrder, 'id' | 'userId' | 'plan' | 'period' | 'amount'>): Promise<void> {
    const { error } = await this.sb.from('billing_orders').insert({ id: order.id, user_id: order.userId, plan: order.plan, period: order.period, amount: order.amount })
    if (error) throw error
  }
  async setRedirectUrl(id: string, url: string): Promise<void> {
    const { error } = await this.sb.from('billing_orders').update({ redirect_url: url }).eq('id', id)
    if (error) throw error
  }
  async recordCredit(id: string, credit: number): Promise<void> {
    const { error } = await this.sb.from('billing_orders').update({ credit_value: Math.max(0, Math.round(credit)) }).eq('id', id)
    if (error) throw error
  }
  async getOrder(id: string): Promise<BillingOrder | null> {
    const { data, error } = await this.sb.from('billing_orders').select(ORDER_COLS).eq('id', id).maybeSingle()
    if (error) throw error
    return data ? mapOrder(data) : null
  }
  async listOrders(userId: string): Promise<BillingOrder[]> {
    const { data, error } = await this.sb.from('billing_orders').select(ORDER_COLS).eq('user_id', userId).order('created_at', { ascending: false })
    if (error) throw error
    return (data ?? []).map(mapOrder)
  }
  async markPaid(id: string, paymentType?: string): Promise<boolean> {
    // only the pending -> paid transition wins, so a repeated webhook can't extend twice
    const { data, error } = await this.sb.from('billing_orders')
      .update({ status: 'paid', paid_at: new Date().toISOString(), payment_type: paymentType ?? null })
      .eq('id', id).eq('status', 'pending').select('id')
    if (error) throw error
    return (data?.length ?? 0) > 0
  }
  async markFailed(id: string): Promise<void> {
    const { error } = await this.sb.from('billing_orders').update({ status: 'failed' }).eq('id', id).eq('status', 'pending')
    if (error) throw error
  }
  async reopenOrder(id: string): Promise<void> {
    const { error } = await this.sb.from('billing_orders').update({ status: 'pending', paid_at: null, payment_type: null }).eq('id', id)
    if (error) throw error
  }
}
