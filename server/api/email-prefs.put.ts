import { parsePrefsPatch, POLICY_VERSION } from '../../shared/utils/legal'

/** PUT /api/email-prefs — change newsletter and/or promos; logged as consent from the Akun page. */
export default defineEventHandler(async (event) => {
  const actor = await requireActor(event)
  const patch = parsePrefsPatch(await readBody(event).catch(() => null))
  if (!patch) throw createError({ statusCode: 400, statusMessage: 'Pilihan email tidak valid' })
  return useRepositories(event).emailPrefs.set(actor.id, patch, 'akun', POLICY_VERSION)
})
