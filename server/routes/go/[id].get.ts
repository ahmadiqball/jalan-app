/**
 * GET /go/:id — a buy link from the Barang catalog. Looks up the item's current
 * link (so a dead or changed affiliate link is fixed once, in admin, for every
 * trip), counts the click, and redirects. Only links stored in the catalog are
 * followed, so this can't be used as an open redirect.
 */
export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id') || ''
  setResponseHeader(event, 'X-Robots-Tag', 'noindex, nofollow')
  setResponseHeader(event, 'Cache-Control', 'no-store')

  let url = ''
  try {
    const doc = await useRepositories(event).content.get()
    url = doc.recs.find((r) => r.id === id)?.url || ''
  } catch { /* content unavailable: fall through to home */ }
  if (!/^https:\/\/\S+$/i.test(url)) return sendRedirect(event, '/', 302)

  // counting must never block the shopper: the table may not exist yet (migration 0009)
  try {
    await useSupabase(event).from('affiliate_clicks').insert({ rec_id: id })
  } catch { /* ignore */ }
  return sendRedirect(event, url, 302)
})
