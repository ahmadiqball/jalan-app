/**
 * GET /go/:id — a buy link from the Barang catalog. Looks up the item's current
 * link (so a dead or changed affiliate link is fixed once, in admin, for every
 * trip), counts the click, and redirects. Only links stored in the catalog are
 * followed, so this can't be used as an open redirect.
 */
// one count per visitor per item every 10 minutes, so reloads and bots hammering
// a link don't inflate the numbers. Per server instance, which is good enough
// for a rough click count (it isn't billing).
const RECOUNT_AFTER_MS = 10 * 60_000
const lastCounted = new Map<string, number>()

function shouldCount(key: string, now: number): boolean {
  const last = lastCounted.get(key)
  if (last && now - last < RECOUNT_AFTER_MS) return false
  if (lastCounted.size > 5000) {
    for (const [k, t] of lastCounted) if (now - t >= RECOUNT_AFTER_MS) lastCounted.delete(k)
    if (lastCounted.size > 5000) lastCounted.clear()
  }
  lastCounted.set(key, now)
  return true
}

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
  const visitor = getRequestIP(event, { xForwardedFor: true }) || 'unknown'
  if (shouldCount(visitor + '|' + id, Date.now())) {
    try {
      await useSupabase(event).from('affiliate_clicks').insert({ rec_id: id })
    } catch { /* ignore */ }
  }
  return sendRedirect(event, url, 302)
})
