/**
 * DOKU Checkout shown over Kelana instead of a full page change. Does what DOKU's own
 * pop-up script (jokul-checkout-1.0.0.js) does, without loading it: the same payment
 * page with `?view=iframe`, closed when the page posts `{ func: 'closeJokul' }`. After
 * a payment DOKU moves the whole window to our return page itself.
 */

/** Where DOKU's payment pages live (the list in DOKU's script). */
export const DOKU_ORIGINS = [
  'https://checkout.doku.com',
  'https://jokul.doku.com',
  'https://sandbox.doku.com',
  'https://staging.doku.com',
  'https://app-uat.doku.com',
  'https://app-sit.doku.com',
]

/** A DOKU payment page we may show in a frame. */
export function isDokuPayUrl(url: string): boolean {
  try {
    const u = new URL(url)
    return DOKU_ORIGINS.includes(u.origin)
  } catch {
    return false
  }
}

/** The payment page's frame view. */
export function framedUrl(url: string): string {
  const u = new URL(url)
  u.searchParams.set('view', 'iframe')
  return u.toString()
}

/** The message DOKU's page sends when its close button is pressed. */
export function isDokuClose(e: Pick<MessageEvent, 'origin' | 'data'>): boolean {
  return DOKU_ORIGINS.includes(e.origin) && !!e.data && typeof e.data === 'object' && (e.data as { func?: unknown }).func === 'closeJokul'
}

/** Phones get the full page: payment apps (OVO, ShopeePay) may not open from inside a frame. */
export const FRAME_MIN_WIDTH = 768
