import type { H3Event } from 'h3'
import type { PaymentStatus } from './billing'

function config(event: H3Event) {
  const cfg = useRuntimeConfig(event)
  const serverKey = cfg.midtransServerKey as string
  if (!serverKey) throw createError({ statusCode: 503, statusMessage: 'Pembayaran belum tersedia' })
  const live = String(cfg.midtransProduction) === 'true'
  const env = live ? '' : '.sandbox'
  return {
    authorization: 'Basic ' + Buffer.from(serverKey + ':').toString('base64'),
    snapUrl: `https://app${env}.midtrans.com/snap/v1/transactions`,
    apiUrl: `https://api${env}.midtrans.com/v2`,
  }
}

/** Create a hosted Snap payment page; returns its URL. */
export async function createSnapPayment(event: H3Event, input: { orderId: string; amount: number; itemName: string; finishUrl: string }): Promise<string> {
  const { authorization, snapUrl } = config(event)
  const res = await $fetch<{ redirect_url: string }>(snapUrl, {
    method: 'POST',
    headers: { Authorization: authorization, Accept: 'application/json' },
    body: {
      transaction_details: { order_id: input.orderId, gross_amount: input.amount },
      item_details: [{ id: input.itemName, name: input.itemName, price: input.amount, quantity: 1 }],
      callbacks: { finish: input.finishUrl },
      // same lifetime as DOKU's page; promo limits free an unpaid order's slot after 25 h
      expiry: { unit: 'minutes', duration: 24 * 60 },
    },
  })
  return res.redirect_url
}

interface MidtransTransaction {
  order_id?: string
  gross_amount?: string
  transaction_status?: string
  fraud_status?: string
  payment_type?: string
}

/**
 * The order as Midtrans has it. One not paid yet is pending: Midtrans answers
 * 404 until a payment method is chosen.
 */
export async function getMidtransStatus(event: H3Event, orderId: string): Promise<PaymentStatus> {
  const { authorization, apiUrl } = config(event)
  const res = await $fetch.raw<MidtransTransaction>(`${apiUrl}/${encodeURIComponent(orderId)}/status`, {
    headers: { Authorization: authorization, Accept: 'application/json' },
    ignoreResponseError: true,
  })
  if (res.status === 404) return { state: 'pending' }
  if (!res.ok) throw createError({ statusCode: 502, statusMessage: 'Midtrans tidak merespons' })
  const tx = res._data ?? {}
  const paid = tx.transaction_status === 'settlement' || (tx.transaction_status === 'capture' && tx.fraud_status === 'accept')
  const failed = ['deny', 'cancel', 'expire', 'failure'].includes(String(tx.transaction_status))
  return { orderId: tx.order_id, amount: Number(tx.gross_amount), state: paid ? 'paid' : failed ? 'failed' : 'pending', method: tx.payment_type }
}
