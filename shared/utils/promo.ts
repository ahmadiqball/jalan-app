/**
 * Promo and referral codes, shared by the server and the app (docs/promo-referral.md).
 * Price maths and checks live only in the database (promo_check); this file holds the
 * shapes, code formatting, WIB dates and the admin-table status.
 */
import type { BillingPeriod, PlanId } from './plans'

export type DiscountType = 'percent' | 'amount'
export const SOCIALS = ['instagram', 'tiktok', 'x', 'threads', 'youtube'] as const
export type Social = (typeof SOCIALS)[number]

export interface Referrer {
  id: string
  name: string
  email: string | null
  phone: string | null
  socials: Partial<Record<Social, string>>
  note: string | null
  /** share of what a buyer paid with this partner's codes, 0–100; null = not agreed yet */
  commissionPercent: number | null
  createdAt: string
}
export interface ReferrerStats {
  codes: number
  paidUses: number
  buyers: number
  revenue: number
  discountGiven: number
  holding: number
  signups: number
  newAccounts: number
}

export interface PromoCode {
  id: string
  code: string
  name: string
  referrerId: string | null
  discountType: DiscountType
  discountValue: number
  maxDiscount: number | null
  plans: PlanId[] | null
  periods: BillingPeriod[] | null
  startsAt: string | null
  endsAt: string | null
  maxUses: number | null
  maxUsesPerUser: number | null
  newUsersOnly: boolean
  active: boolean
  createdAt: string
}
export interface PromoCodeStats {
  paidUses: number
  buyers: number
  holding: number
  revenue: number
  discountGiven: number
  signups: number
  newAccounts: number
  /** an order or a sign-up uses it, so code, discount, cap and referrer can't change */
  locked: boolean
}

/** What the admin form sends. Dates are WIB calendar days (YYYY-MM-DD); end is the last valid day. */
export interface PromoCodeInput {
  code: string
  name: string
  referrerId: string | null
  discountType: DiscountType
  discountValue: number
  maxDiscount: number | null
  plans: PlanId[] | null
  periods: BillingPeriod[] | null
  startDate: string | null
  endDate: string | null
  maxUses: number | null
  maxUsesPerUser: number | null
  newUsersOnly: boolean
  active: boolean
}
export interface ReferrerInput {
  name: string
  email: string | null
  phone: string | null
  socials: Partial<Record<Social, string>>
  note: string | null
  commissionPercent: number | null
}

/* ---- monthly report (0014) ---- */

/** Counts for one month or all time. Money is what buyers paid (after discount); paid orders only. */
export interface ReportCounts {
  paidUses: number
  buyers: number
  revenue: number
  discountGiven: number
  commission: number
  signups: number
  newAccounts: number
}
export interface PromoReport {
  /** first days of WIB months that have anything, newest first (YYYY-MM-01) */
  months: string[]
  summary: { orders: number; buyers: number; revenue: number; codeOrders: number; codeRevenue: number; discount: number; commission: number; paidOut: number; signups: number; newAccounts: number }
  codes: Record<string, ReportCounts>
  referrers: Record<string, ReportCounts & { paidOut: number }>
}
/** One partner, one month. */
export interface LedgerMonth { month: string; paidUses: number; revenue: number; commission: number; paidOut: number }
/** A transfer of commission to a partner. */
export interface Payout {
  id: string
  referrerId: string
  /** the month it pays for, YYYY-MM-01 */
  month: string
  amount: number
  /** when the money was sent, YYYY-MM-DD */
  paidOn: string
  method: string | null
  reference: string | null
  note: string | null
  createdAt: string
}
export type PayoutInput = Omit<Payout, 'id' | 'referrerId' | 'createdAt'>

export const isMonth = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-(0[1-9]|1[0-2])-01$/.test(s)
/** The WIB month (YYYY-MM-01) a moment falls in. */
export function wibMonth(at: Date | string = new Date()): string {
  return new Date(new Date(at).getTime() + 7 * 3600_000).toISOString().slice(0, 7) + '-01'
}
/** "Desember 2026" */
export const monthLabel = (month: string, locale = 'id-ID') =>
  new Date(month + 'T00:00:00Z').toLocaleDateString(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' })

export function validatePayoutInput(i: PayoutInput): Record<string, string> {
  const e: Record<string, string> = {}
  if (!isMonth(i.month)) e.month = 'Pilih bulan'
  if (!Number.isInteger(i.amount) || i.amount <= 0 || i.amount > 1_000_000_000) e.amount = 'Jumlah harus lebih dari 0'
  if (!/^\d{4}-\d{2}-\d{2}$/.test(i.paidOn || '') || Number.isNaN(Date.parse(i.paidOn))) e.paidOn = 'Tanggal transfer wajib'
  if (i.method && i.method.length > 60) e.method = 'Maksimal 60 karakter'
  if (i.reference && i.reference.length > 120) e.reference = 'Maksimal 120 karakter'
  if (i.note && i.note.length > 300) e.note = 'Maksimal 300 karakter'
  return e
}

/** Why a code can't be used, as promo_check reports it. */
export type PromoReason = 'not_found' | 'own_code' | 'inactive' | 'not_started' | 'ended' | 'not_eligible' | 'not_new' | 'open_elsewhere' | 'used' | 'used_up' | 'busy'

/** One plan x period cell of a quote, as the browser sees it (no ids). */
export type QuoteCell =
  | { amount: number; discount: number; resume?: boolean }
  | { reason: PromoReason; startsAt?: string; plans?: PlanId[] | null; periods?: BillingPeriod[] | null; plan?: PlanId; period?: BillingPeriod }
export type Quote = Record<PlanId, Record<BillingPeriod, QuoteCell>>

/** Lowest charge for a discounted, non-free order: smaller payments cost more in fees than they bring. */
export const MIN_CHARGE = 10000

/** Trim, uppercase, drop spaces and dashes — the same as promo_normalize in SQL. */
export function normalizeCode(v: unknown): string {
  return typeof v === 'string' ? v.replace(/[\s-]/g, '').toUpperCase() : ''
}
export const isValidCode = (code: string) => /^[A-Z0-9]{4,24}$/.test(code)

/** No look-alikes (0/O, 1/I/L). */
export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
export function generateCode(length = 8, random: (n: number) => number = (n) => crypto.getRandomValues(new Uint32Array(1))[0]! % n): string {
  let out = ''
  for (let i = 0; i < length; i++) out += CODE_ALPHABET[random(CODE_ALPHABET.length)]
  return out
}

/* ---- WIB dates: codes start at 00:00 WIB and end at 00:00 WIB the day after the last day ---- */
const WIB_MS = 7 * 3600_000
const isDay = (d: unknown): d is string => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d + 'T00:00:00Z'))
/** First moment of a WIB day. */
export function wibStart(day: string): string {
  return new Date(Date.parse(day + 'T00:00:00+07:00')).toISOString()
}
/** Exclusive end for a last valid WIB day: 00:00 WIB the next day. */
export function wibEndExclusive(lastDay: string): string {
  return new Date(Date.parse(lastDay + 'T00:00:00+07:00') + 86400_000).toISOString()
}
/** The WIB day a moment falls on. */
export function wibDay(iso: string): string {
  return new Date(Date.parse(iso) + WIB_MS).toISOString().slice(0, 10)
}
/** The last valid WIB day for an exclusive end. */
export function wibLastDay(endExclusive: string): string {
  return wibDay(new Date(Date.parse(endExclusive) - 1).toISOString())
}

export type CodeStatus = 'active' | 'off' | 'scheduled' | 'ended' | 'used_up'
export function codeStatus(c: Pick<PromoCode, 'active' | 'startsAt' | 'endsAt' | 'maxUses'>, s: Pick<PromoCodeStats, 'paidUses' | 'holding'>, now = new Date()): CodeStatus {
  if (!c.active) return 'off'
  if (c.endsAt && Date.parse(c.endsAt) <= now.getTime()) return 'ended'
  if (c.maxUses != null && s.paidUses + s.holding >= c.maxUses) return 'used_up'
  if (c.startsAt && Date.parse(c.startsAt) > now.getTime()) return 'scheduled'
  return 'active'
}

const PLAN_IDS = ['lite', 'plus', 'premium']
const PERIOD_IDS = ['1m', '3m', '12m']
const posInt = (v: unknown) => typeof v === 'number' && Number.isInteger(v) && v > 0
const subset = (v: unknown, all: string[]) => v === null || (Array.isArray(v) && v.length > 0 && v.every((x) => all.includes(x)) && new Set(v).size === v.length)

/** Field errors for the admin form (Indonesian, shown as is). Empty when valid. */
export function validateCodeInput(i: PromoCodeInput): Record<string, string> {
  const e: Record<string, string> = {}
  if (!isValidCode(normalizeCode(i.code))) e.code = 'Kode 4–24 huruf atau angka'
  const name = (i.name || '').trim()
  if (!name || name.length > 80) e.name = 'Nama wajib, maksimal 80 karakter'
  if (i.discountType !== 'percent' && i.discountType !== 'amount') e.discountType = 'Pilih jenis diskon'
  else if (i.discountType === 'percent' && !(posInt(i.discountValue) && i.discountValue <= 100)) e.discountValue = 'Persen 1–100'
  else if (i.discountType === 'amount' && !(posInt(i.discountValue) && i.discountValue >= 1000)) e.discountValue = 'Minimal Rp 1.000'
  if (i.maxDiscount != null && (i.discountType !== 'percent' || !posInt(i.maxDiscount))) e.maxDiscount = 'Batas diskon hanya untuk diskon persen'
  if (!subset(i.plans, PLAN_IDS)) e.plans = 'Pilih minimal satu paket'
  if (!subset(i.periods, PERIOD_IDS)) e.periods = 'Pilih minimal satu periode'
  if (i.startDate != null && !isDay(i.startDate)) e.startDate = 'Tanggal tidak valid'
  if (i.endDate != null && !isDay(i.endDate)) e.endDate = 'Tanggal tidak valid'
  if (isDay(i.startDate) && isDay(i.endDate) && i.endDate < i.startDate) e.endDate = 'Tanggal akhir sebelum tanggal mulai'
  if (i.maxUses != null && !posInt(i.maxUses)) e.maxUses = 'Angka lebih dari 0'
  if (i.maxUsesPerUser != null && !posInt(i.maxUsesPerUser)) e.maxUsesPerUser = 'Angka lebih dari 0'
  if (i.discountType === 'percent' && i.discountValue === 100 && i.maxUsesPerUser == null) e.maxUsesPerUser = 'Kode 100% wajib punya batas per orang'
  return e
}

export function validateReferrerInput(i: ReferrerInput): Record<string, string> {
  const e: Record<string, string> = {}
  const name = (i.name || '').trim()
  if (!name || name.length > 80) e.name = 'Nama wajib, maksimal 80 karakter'
  if (i.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(i.email.trim())) e.email = 'Email tidak valid'
  if (i.phone && i.phone.trim().length > 30) e.phone = 'Maksimal 30 karakter'
  if (i.note && i.note.length > 500) e.note = 'Maksimal 500 karakter'
  if (i.commissionPercent != null && (!Number.isFinite(i.commissionPercent) || i.commissionPercent < 0 || i.commissionPercent > 100 || Math.round(i.commissionPercent * 100) !== i.commissionPercent * 100)) e.commissionPercent = 'Antara 0 dan 100, maksimal 2 angka desimal'
  for (const [k, v] of Object.entries(i.socials || {})) {
    if (!(SOCIALS as readonly string[]).includes(k)) e.socials = 'Media sosial tidak dikenal'
    else if (v && (v.length > 60 || /\s/.test(v))) e.socials = 'Nama akun tanpa spasi, maksimal 60 karakter'
  }
  return e
}

/** Socials stored without '@' or a profile URL, empty ones dropped. */
export function cleanSocials(s: Partial<Record<string, string>> | undefined): Partial<Record<Social, string>> {
  const out: Partial<Record<Social, string>> = {}
  for (const k of SOCIALS) {
    const v = (s?.[k] || '').trim().replace(/^https?:\/\/[^/]+\//, '').replace(/^@/, '').replace(/\/$/, '')
    if (v) out[k] = v
  }
  return out
}
