/** GET /api/admin/promo/referrers/:id/ledger — admin: one partner month by month, with the transfers. */
export default defineEventHandler(async (event) => {
  await requireAdmin(event)
  const id = getRouterParam(event, 'id')!
  const repo = useRepositories(event).promo
  const [months, payouts] = await Promise.all([repo.ledger(id), repo.listPayouts(id)])
  return { months, payouts }
})
