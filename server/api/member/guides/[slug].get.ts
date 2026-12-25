import { publicProviders } from '../../../../shared/utils/providers'

/** GET /api/member/guides/:slug — any published guide, for plans that include guides. */
export default defineEventHandler(async (event) => {
  await requireGuides(event)
  const repo = useRepositories(event)
  const destination = await repo.destinations.getBySlug(getRouterParam(event, 'slug')!)
  if (!destination || !destination.published) throw createError({ statusCode: 404, statusMessage: 'Destinasi tidak ditemukan' })
  const [places, providers] = await Promise.all([
    repo.places.listByDestination(destination.id),
    repo.providers.listByDestination(destination.id),
  ])
  return { ...destination, places: places.map(withPlaceCoords), providers: publicProviders(providers ?? []) }
})
