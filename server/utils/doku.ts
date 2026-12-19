import { createHash, createHmac, randomUUID, timingSafeEqual } from 'node:crypto'
import type { H3Event } from 'h3'
import type { PaymentStatus } from './billing'

/**
 * DOKU Checkout (non-SNAP): a hosted payment page, like Midtrans Snap.
 * https://developers.doku.com/accept-payments/doku-checkout
 */
export const DOKU_NOTIFY_PATH = '/api/billing/doku/notify'

/* ---- signing ---- */

export interface DokuSigned { clientId: string; requestId: string; timestamp: string; target: string; body?: string }

/** `HMACSHA256=…` over the request's components. Only requests with a body carry a Digest. */
export function dokuSignature(secret: string, r: DokuSigned): string {
  const lines = [`Client-Id:${r.clientId}`, `Request-Id:${r.requestId}`, `Request-Timestamp:${r.timestamp}`, `Request-Target:${r.target}`]
  if (r.body !== undefined) lines.push(`Digest:${createHash('sha256').update(r.body, 'utf8').digest('base64')}`)
  return 'HMACSHA256=' + createHmac('sha256', secret).update(lines.join('\n')).digest('base64')
}

export function dokuSignatureValid(secret: string, r: DokuSigned, given: string): boolean {
  const a = Buffer.from(dokuSignature(secret, r))
  const b = Buffer.from(given)
  return a.length === b.length && timingSafeEqual(a, b)
}

/* ---- statuses ---- */

export interface DokuTransaction {
  order?: { invoice_number?: string; amount?: number | string; status?: string }
  transaction?: { status?: string }
  channel?: { id?: string }
}

/**
 * What a DOKU transaction means for our order. FAILED isn't final: on the same
 * page the customer can try again or pick another method, so only an expired
 * order counts as failed.
 */
export function dokuStatus(tx: DokuTransaction): PaymentStatus {
  const state = tx.transaction?.status === 'SUCCESS'
    ? 'paid'
    : tx.transaction?.status === 'EXPIRED' || tx.order?.status === 'ORDER_EXPIRED' ? 'failed' : 'pending'
  return { orderId: tx.order?.invoice_number, amount: Number(tx.order?.amount), state, method: tx.channel?.id?.toLowerCase() || undefined }
}

/* ---- API ---- */

function config(event: H3Event) {
  const cfg = useRuntimeConfig(event)
  const clientId = String(cfg.dokuClientId || '')
  const secret = String(cfg.dokuSecretKey || '')
  if (!clientId || !secret) throw createError({ statusCode: 503, statusMessage: 'Pembayaran belum tersedia' })
  const live = String(cfg.dokuProduction) === 'true'
  return { clientId, secret, base: live ? 'https://api.doku.com' : 'https://api-sandbox.doku.com' }
}

export function dokuEnabled(event: H3Event): boolean {
  const cfg = useRuntimeConfig(event)
  return !!(cfg.dokuClientId && cfg.dokuSecretKey)
}

async function call<T>(event: H3Event, target: string, payload?: object) {
  const { clientId, secret, base } = config(event)
  const requestId = randomUUID()
  const timestamp = new Date().toISOString().slice(0, 19) + 'Z'
  // the digest covers these exact bytes, so the string itself is sent
  const body = payload && JSON.stringify(payload)
  return $fetch.raw<T>(base + target, {
    method: body ? 'POST' : 'GET',
    headers: {
      'Client-Id': clientId,
      'Request-Id': requestId,
      'Request-Timestamp': timestamp,
      Signature: dokuSignature(secret, { clientId, requestId, timestamp, target, body }),
      Accept: 'application/json',
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body,
    ignoreResponseError: true,
  })
}

/** Create a hosted DOKU Checkout page; returns its URL. */
export async function createDokuPayment(event: H3Event, input: { orderId: string; amount: number; itemName: string; finishUrl: string }): Promise<string> {
  const origin = getRequestURL(event).origin
  const res = await call<{ response?: { payment?: { url?: string } } }>(event, '/checkout/v1/payment', {
    order: {
      amount: input.amount,
      invoice_number: input.orderId,
      callback_url: input.finishUrl,
      callback_url_result: input.finishUrl,
      auto_redirect: true,
      line_items: [{ name: input.itemName, price: input.amount, quantity: 1 }],
    },
    payment: { payment_due_date: 24 * 60 }, // minutes
    // each deployment hears about its own payments; DOKU can't reach plain http (localhost)
    ...(origin.startsWith('https:') ? { additional_info: { override_notification_url: origin + DOKU_NOTIFY_PATH } } : {}),
  })
  const url = res._data?.response?.payment?.url
  if (!res.ok || !url) {
    console.error('[doku] checkout failed', res.status, JSON.stringify(res._data)?.slice(0, 500))
    // DOKU answered: no page exists, so nobody can pay this order
    throw createError({ statusCode: 502, statusMessage: 'DOKU error', message: 'Halaman pembayaran belum bisa dibuka. Coba lagi sebentar lagi.', data: { rejected: true } })
  }
  return url
}

/** The order as DOKU has it. Before a payment method is chosen DOKU may not know it yet: pending. */
export async function getDokuStatus(event: H3Event, orderId: string): Promise<PaymentStatus> {
  const res = await call<DokuTransaction>(event, `/orders/v1/status/${encodeURIComponent(orderId)}`)
  if (res.ok && res._data) return dokuStatus(res._data)
  if (res.status === 404 || /not.?found/i.test(JSON.stringify(res._data) ?? '')) return { state: 'pending' }
  console.error('[doku] status failed', res.status, JSON.stringify(res._data)?.slice(0, 500))
  throw createError({ statusCode: 502, statusMessage: 'DOKU tidak merespons' })
}

/** The transaction in a notification, or null when DOKU didn't sign it with our key. */
export async function readDokuNotification(event: H3Event): Promise<PaymentStatus | null> {
  const { clientId, secret } = config(event)
  const body = (await readRawBody(event)) || ''
  const signed = {
    clientId,
    requestId: getHeader(event, 'request-id') || '',
    timestamp: getHeader(event, 'request-timestamp') || '',
    target: DOKU_NOTIFY_PATH,
    body,
  }
  if (!dokuSignatureValid(secret, signed, getHeader(event, 'signature') || '')) return null
  try { return dokuStatus(JSON.parse(body) as DokuTransaction) } catch { return null }
}
