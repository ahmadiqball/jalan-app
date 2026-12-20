import { canDeleteAccount } from '../../shared/utils/app-env'

/**
 * DELETE /api/account — remove the signed-in account. Only when NUXT_PUBLIC_ENV
 * is development or staging; production (or unset) answers 404 as if the route
 * did not exist.
 *
 * Deleting the auth user cascades to the account's own trips, subscription,
 * orders and referral sign-up. saved_items has no foreign key, so it goes first.
 */
export default defineEventHandler(async (event) => {
  if (!canDeleteAccount(useRuntimeConfig(event).public.env)) throw createError({ statusCode: 404, statusMessage: 'Not Found' })
  const actor = await requireActor(event)

  const db = useSupabase(event)
  const saved = await db.from('saved_items').delete().eq('user_id', actor.id)
  if (saved.error) throw createError({ statusCode: 500, statusMessage: saved.error.message })
  const { error } = await db.auth.admin.deleteUser(actor.id)
  if (error) throw createError({ statusCode: 500, statusMessage: error.message })
  return { ok: true }
})
