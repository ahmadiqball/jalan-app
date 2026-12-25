/** GET /api/admin/destinations/:id — admin: one destination + its places and its rental and
 *  open trip providers (`providers` is null until migration 0016 has run). */
export default defineEventHandler(async (event) => {
  await requireAdmin(event)
  const id = getRouterParam(event, 'id')!
  const repo = useRepositories(event)
  const destination = await repo.destinations.getById(id)
  if (!destination) throw createError({ statusCode: 404, statusMessage: 'Destinasi tidak ditemukan' })
  const [places, providers] = await Promise.all([repo.places.listByDestination(id), repo.providers.listByDestination(id)])
  return { ...destination, places, providers }
})
