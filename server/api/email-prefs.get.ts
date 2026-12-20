/** GET /api/email-prefs — the signed-in person's newsletter and promo choices. */
export default defineEventHandler(async (event) => {
  const actor = await requireActor(event)
  return useRepositories(event).emailPrefs.get(actor.id)
})
