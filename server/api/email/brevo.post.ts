import { NO_EMAIL, POLICY_VERSION } from '../../../shared/utils/legal'

/**
 * POST /api/email/brevo — Brevo's marketing webhook. When someone uses the
 * unsubscribe link in a Kelana email, turn off both newsletter and promos on
 * their account (logged with source "brevo"), so the Akun page matches.
 * Brevo must send the X-Kelana-Webhook header with NUXT_BREVO_WEBHOOK_SECRET.
 */
export default defineEventHandler(async (event) => {
  const secret = String(useRuntimeConfig().brevoWebhookSecret || '')
  if (!secretMatches(getHeader(event, 'x-kelana-webhook'), secret)) throw createError({ statusCode: 401, statusMessage: 'Unauthorized' })
  const emails = unsubscribedEmails(await readBody(event).catch(() => null))
  const repo = useRepositories(event).emailPrefs
  let changed = 0
  for (const email of emails) {
    const userId = await repo.userIdByEmail(email)
    if (!userId) continue
    await repo.set(userId, { ...NO_EMAIL }, 'brevo', POLICY_VERSION)
    changed++
  }
  return { ok: true, changed }
})
