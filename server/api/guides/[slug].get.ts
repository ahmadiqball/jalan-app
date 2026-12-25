import { publicProviders } from '../../../shared/utils/providers'

/** GET /api/guides/:slug — one public guide + its places. Cached, so never plan-dependent. */
export default defineEventHandler(async (event) => {
  const slug = getRouterParam(event, 'slug')!
  const repo = useRepositories(event)
  const destination = await repo.destinations.getBySlug(slug)
  if (!destination || !destination.published || !destination.isPublic) {
    throw createError({ statusCode: 404, statusMessage: 'Destinasi tidak ditemukan' })
  }
  const [places, providers] = await Promise.all([
    repo.places.listByDestination(destination.id),
    repo.providers.listByDestination(destination.id),
  ])
  return { ...destination, places: places.map(withPlaceCoords), providers: publicProviders(providers ?? []) }
})
