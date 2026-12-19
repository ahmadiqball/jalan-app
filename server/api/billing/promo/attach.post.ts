import { isValidCode, normalizeCode } from '../../../../shared/utils/promo'

/**
 * POST /api/billing/promo/attach { code } — "came through this referral code", from a
 * shared link after sign-in. Information only; always 204 so it reveals nothing.
 */
export default defineEventHandler(async (event) => {
  const actor = await requireActor(event)
  const { code: raw } = await readBody<{ code?: unknown }>(event)
  const code = normalizeCode(raw)
  if (isValidCode(code)) await useRepositories(event).promo.attach(code, actor.id).catch((e) => console.error('[promo] attach', e))
  setResponseStatus(event, 204)
  return null
})
