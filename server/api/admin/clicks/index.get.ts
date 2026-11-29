/**
 * GET /api/admin/clicks — buy-link clicks per catalog item over the last 30 days.
 * { available: false } until migration 0009_affiliate_clicks.sql has been run.
 */
export default defineEventHandler(async (event) => {
  await requireAdmin(event)
  const since = new Date(Date.now() - 30 * 86400_000).toISOString()
  const { data, error } = await useSupabase(event).from('affiliate_clicks').select('rec_id').gte('created_at', since).limit(50000)
  if (error) return { available: false, days: 30, counts: {} as Record<string, number> }
  const counts: Record<string, number> = {}
  for (const r of data as { rec_id: string }[]) counts[r.rec_id] = (counts[r.rec_id] || 0) + 1
  return { available: true, days: 30, counts }
})
