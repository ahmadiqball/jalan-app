/** GET /api/templates — public list of starter templates. */
export default defineEventHandler(async (event) => {
  return (await useRepositories(event).templates.list()).map(withStopCoords)
})
