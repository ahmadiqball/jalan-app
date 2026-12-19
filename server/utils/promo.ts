import type { PromoCheck } from '../repositories/types'
import type { PromoReason, QuoteCell } from '../../shared/utils/promo'
import { PERIOD_LABELS, PLANS } from '../../shared/utils/plans'

const fmtDay = (iso: string) => new Date(iso).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta' })

/** The buyer-facing reason, in Indonesian (the app shows `data.message`; it can also translate `data.reason`). */
export function promoMessage(c: Extract<PromoCheck, { result: 'refused' }> | { result: 'busy'; reason?: undefined }): string {
  if (c.result === 'busy') return 'Pembayaran sedang disiapkan, coba lagi sebentar'
  const m: Record<PromoReason, string> = {
    not_found: 'Kode tidak ditemukan',
    own_code: 'Kode referral tidak bisa dipakai sendiri',
    inactive: 'Kode ini sudah tidak berlaku',
    not_started: `Kode ini berlaku mulai ${c.startsAt ? fmtDay(c.startsAt) : 'nanti'}`,
    ended: 'Kode ini sudah berakhir',
    not_eligible: `Kode ini hanya untuk ${[c.plans?.map((p) => PLANS[p].name.replace('Kelana ', '')).join(', '), c.periods?.map((p) => PERIOD_LABELS[p]).join(', ')].filter(Boolean).join(' · ')}`,
    not_new: 'Kode ini khusus pengguna baru',
    open_elsewhere: `Selesaikan pembayaran ${c.plan ? PLANS[c.plan].name : ''} ${c.period ? PERIOD_LABELS[c.period] : ''} yang sudah dibuka`.replace(/\s+/g, ' '),
    used: 'Kamu sudah memakai kode ini',
    used_up: 'Kuota kode ini sudah habis',
    busy: 'Pembayaran sedang disiapkan, coba lagi sebentar',
  }
  return m[c.reason] ?? m.not_found
}

/** A quote cell for the browser: price or reason, never ids or other people's links. */
export function quoteCell(c: PromoCheck): QuoteCell {
  if (c.result === 'ok') return { amount: c.amount, discount: c.discount }
  if (c.result === 'resume') return { amount: c.amount, discount: c.discount, resume: true }
  if (c.result === 'busy') return { reason: 'busy' }
  return {
    reason: c.reason,
    ...(c.startsAt ? { startsAt: c.startsAt } : {}),
    ...(c.reason === 'not_eligible' ? { plans: c.plans ?? null, periods: c.periods ?? null } : {}),
    ...(c.reason === 'open_elsewhere' ? { plan: c.plan, period: c.period } : {}),
  }
}
