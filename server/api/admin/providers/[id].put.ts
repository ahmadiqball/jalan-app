import { readProvider, uploadedAtFor } from '../../../../shared/utils/providers'

/** PUT /api/admin/providers/:id — admin: add or change a rental or open trip provider. */
export default defineEventHandler(async (event) => {
  await requireAdmin(event)
  const id = getRouterParam(event, 'id')!
  const read = readProvider(await readBody(event))
  if ('error' in read) throw createError({ statusCode: 400, statusMessage: read.error })
  const repo = useRepositories(event).providers
  const prev = await repo.getById(id)
  const saved = await repo.upsert({ ...read.ok, id, uploadedAt: uploadedAtFor(prev, read.ok.items) })
  await bustContentCache()
  return saved
})
