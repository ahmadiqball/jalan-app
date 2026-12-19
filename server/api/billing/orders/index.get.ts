/** GET /api/billing/orders — the signed-in user's payment history, newest first. */
export default defineEventHandler(async (event) => {
  const actor = await requireActor(event)
  const orders = await useRepositories(event).billing.listOrders(actor.id)
  const now = Date.now()
  return orders.map(({ userId, redirectUrl, ...o }) => ({
    ...o,
    // an unpaid order can still be paid while its page lives (24 h); a free one always activates
    resumeUrl: o.status === 'pending' && redirectUrl && (redirectUrl.startsWith('/') || now - Date.parse(o.createdAt || '') < 24 * 3600_000) ? redirectUrl : null,
  }))
})
