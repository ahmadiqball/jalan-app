import { isMonth } from '../../../../shared/utils/promo'

/** GET /api/admin/promo/report?month=YYYY-MM-01 — admin: every count for one WIB month; no month = all time. */
export default defineEventHandler(async (event) => {
  await requireAdmin(event)
  const month = getQuery(event).month
  if (month !== undefined && month !== '' && !isMonth(month)) throw createError({ statusCode: 400, statusMessage: 'Bulan tidak valid' })
  return useRepositories(event).promo.report(isMonth(month) ? month : null)
})
