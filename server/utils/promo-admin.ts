import type { H3Event } from 'h3'
import { PromoAdminError } from '../repositories/types'
import { cleanSocials, normalizeCode, validateCodeInput, validatePayoutInput, validateReferrerInput, type PayoutInput, type PromoCodeInput, type ReferrerInput } from '../../shared/utils/promo'

const MESSAGES: Record<PromoAdminError['kind'], [number, string]> = {
  locked: [409, 'Sudah dipakai — kode, diskon, batas diskon dan referral tidak bisa diubah. Buat kode baru untuk penawaran lain.'],
  duplicate: [409, 'Kode ini sudah ada'],
  in_use: [409, 'Masih dipakai, jadi tidak bisa dihapus'],
  not_found: [404, 'Tidak ditemukan'],
}
/** Runs an admin write, turning database rules into readable 4xx errors. */
export async function promoAdmin<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn()
  } catch (e) {
    if (e instanceof PromoAdminError) {
      const [statusCode, message] = MESSAGES[e.kind]
      throw createError({ statusCode, statusMessage: 'Promo', message, data: { kind: e.kind } })
    }
    throw e
  }
}

const numOrNull = (v: unknown) => (v === null || v === undefined || v === '' ? null : Number(v))
const listOrNull = <T>(v: unknown) => (Array.isArray(v) && v.length ? (v as T[]) : null)
const dayOrNull = (v: unknown) => (typeof v === 'string' && v ? v : null)

export async function readCodeInput(event: H3Event): Promise<PromoCodeInput> {
  const b = await readBody<Record<string, unknown>>(event)
  const input: PromoCodeInput = {
    code: normalizeCode(b.code),
    name: String(b.name ?? ''),
    referrerId: typeof b.referrerId === 'string' && b.referrerId ? b.referrerId : null,
    discountType: b.discountType as PromoCodeInput['discountType'],
    discountValue: Number(b.discountValue),
    maxDiscount: numOrNull(b.maxDiscount),
    plans: listOrNull(b.plans),
    periods: listOrNull(b.periods),
    startDate: dayOrNull(b.startDate),
    endDate: dayOrNull(b.endDate),
    maxUses: numOrNull(b.maxUses),
    maxUsesPerUser: numOrNull(b.maxUsesPerUser),
    newUsersOnly: b.newUsersOnly === true,
    active: b.active !== false,
  }
  const errors = validateCodeInput(input)
  if (Object.keys(errors).length) throw createError({ statusCode: 400, statusMessage: 'Data kode belum benar', message: Object.values(errors)[0], data: { errors } })
  return input
}

export async function readReferrerInput(event: H3Event): Promise<ReferrerInput> {
  const b = await readBody<Record<string, unknown>>(event)
  const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null)
  const input: ReferrerInput = {
    name: String(b.name ?? ''),
    email: str(b.email),
    phone: str(b.phone),
    socials: cleanSocials(b.socials as Record<string, string>),
    note: str(b.note),
    commissionPercent: numOrNull(b.commissionPercent),
  }
  const errors = validateReferrerInput(input)
  if (Object.keys(errors).length) throw createError({ statusCode: 400, statusMessage: 'Data referral belum benar', message: Object.values(errors)[0], data: { errors } })
  return input
}

export async function readPayoutInput(event: H3Event): Promise<PayoutInput> {
  const b = await readBody<Record<string, unknown>>(event)
  const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null)
  const input: PayoutInput = {
    month: String(b.month ?? ''),
    amount: Number(b.amount),
    paidOn: String(b.paidOn ?? ''),
    method: str(b.method),
    reference: str(b.reference),
    note: str(b.note),
  }
  const errors = validatePayoutInput(input)
  if (Object.keys(errors).length) throw createError({ statusCode: 400, statusMessage: 'Data transfer belum benar', message: Object.values(errors)[0], data: { errors } })
  return input
}
