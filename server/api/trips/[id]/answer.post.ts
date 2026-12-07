import type { Trip } from '~/types/domain'
import { applyAnswer, type Answer } from '../../../../shared/utils/presence'

/**
 * POST /api/trips/:id/answer — "Kamu ikut?". Any member, view-only included,
 * records their own answer and days; owners and editors can answer for anyone
 * (members without an account). Runs the same rule as the client store, so the
 * days' activities and rides follow. Returns the saved trip.
 */
interface Body { memberId?: string; answer?: Answer | null; days?: number[]; note?: string }
const ANSWERS = new Set(['y', 'm', 'n'])

export default defineEventHandler(async (event) => {
  const actor = await requireActor(event)
  const id = getRouterParam(event, 'id')!
  const body = await readBody<Body>(event)
  const answer = body?.answer == null ? undefined : body.answer
  if (!body?.memberId || (answer !== undefined && !ANSWERS.has(answer)) || (body.days && !Array.isArray(body.days))) {
    throw createError({ statusCode: 400, statusMessage: 'Jawaban tidak valid' })
  }
  const note = typeof body.note === 'string' ? body.note.slice(0, 200) : undefined
  const repo = useRepositories(event).trips

  // read-modify-write: retry if someone saves the trip between our read and write
  for (let attempt = 0; attempt < 3; attempt++) {
    const row = await repo.get(id)
    if (!row) throw createError({ statusCode: 404, statusMessage: 'Trip tidak ditemukan' })
    const role = roleFor(row, actor)
    if (!canRead(role)) throw createError({ statusCode: 404, statusMessage: 'Trip tidak ditemukan' })

    const data = row.data as unknown as Trip
    const target = (data.members || []).find((m) => m.id === body.memberId)
    if (!target) throw createError({ statusCode: 404, statusMessage: 'Anggota tidak ditemukan' })
    const self = (target.email || '').toLowerCase() === actor.email.toLowerCase()
    if (!self && !canWrite(role)) throw createError({ statusCode: 403, statusMessage: 'Kamu hanya bisa mengisi jawabanmu sendiri' })

    const { locked } = await ownerUsage(event, row.ownerId, actor)
    if (locked.includes(id)) throw planError('Paket pemilik trip ini sudah berakhir')

    const days = (body.days || []).filter((n) => Number.isInteger(n) && n >= 0 && n < data.days.length)
    applyAnswer(data, target.id, answer, days, note)
    const saved = await repo.replace(id, data as never, row.version)
    if (saved) return { ...saved.data, _v: saved.version, _shareId: saved.shareId, _role: roleFor(saved, actor) }
  }
  throw createError({ statusCode: 409, statusMessage: 'Trip sedang diubah, coba lagi' })
})
