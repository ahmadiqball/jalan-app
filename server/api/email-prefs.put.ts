import { parsePrefsPatch, POLICY_VERSION } from '../../shared/utils/legal'

/** PUT /api/email-prefs — change newsletter and/or promos; logged as consent from the Akun page. */
export default defineEventHandler(async (event) => {
  const actor = await requireActor(event)
  const patch = parsePrefsPatch(await readBody(event).catch(() => null))
  if (!patch) throw createError({ statusCode: 400, statusMessage: 'Pilihan email tidak valid' })
  const prefs = await useRepositories(event).emailPrefs.set(actor.id, patch, 'akun', POLICY_VERSION)
  // mirror to Brevo's lists; the choice is already saved, so a Brevo hiccup
  // doesn't fail the switch (scripts/brevo-sync.mjs catches up later)
  const brevo = brevoSettings()
  if (brevo) {
    try { await syncContact(brevo, actor.email, actor.id, prefs) } catch (e) { console.error('[brevo] sync failed', (e as Error).message) }
  }
  return prefs
})
