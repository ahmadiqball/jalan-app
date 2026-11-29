/**
 * GET /api/admin/destinations — admin: all destinations (incl. unpublished),
 * each with `stats`: how many places it has and how many still have no photo
 * (photos never come in through an import, so the admin list flags them).
 */
export default defineEventHandler(async (event) => {
  await requireAdmin(event)
  const destinations = await useRepositories(event).destinations.list({ includeUnpublished: true })
  const stats: Record<string, { places: number; noPhoto: number }> = {}
  // one light query for every destination; the list still loads if it fails
  const { data } = await useSupabase(event).from('places').select('destination_id, gallery')
  for (const r of (data || []) as { destination_id: string; gallery: string[] | null }[]) {
    const s = (stats[r.destination_id] ||= { places: 0, noPhoto: 0 })
    s.places++
    if (!r.gallery?.length) s.noPhoto++
  }
  return destinations.map((d) => ({ ...d, stats: stats[d.id] || { places: 0, noPhoto: 0 } }))
})
