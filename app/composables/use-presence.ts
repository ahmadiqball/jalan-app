import type { Trip } from '~/types/domain'
import { answerDays, applyAnswer, type Answer, type AnswerEffect } from '#shared/utils/presence'
import { shortName } from '~/utils/transport'

/**
 * "Siapa ikut" for one trip: who the signed-in person is among the members,
 * who they may answer for, and saving an answer (with a "Batalkan" toast).
 *
 * Owners and editors save through the store (synced like any edit). A
 * view-only member answers for themselves through the server, which runs the
 * same rule (shared/utils/presence).
 */
export function usePresence(trip: () => Trip) {
  const session = useSessionStore()
  const trips = useTripsStore()
  const { canEdit } = useTripAccess()
  const { apiFetch } = useApi()
  const { flash } = useToast()
  const nuxt = useNuxtApp()

  const me = computed(() => {
    const e = session.email.toLowerCase()
    return e ? trip().members.find((m) => (m.email || '').toLowerCase() === e) : undefined
  })
  /** owner / "Bisa ubah", or a trip that only lives on this device */
  const editor = computed(() => !session.authed || canEdit(trip()))
  const canAnswer = (memberId: string) => editor.value || me.value?.id === memberId

  /** what an answer would do, without saving it */
  function preview(memberId: string, answer: Answer | undefined, days: number[]): AnswerEffect {
    const copy = structuredClone(toRaw(trip()))
    return applyAnswer(copy, memberId, answer, days)
  }

  async function save(memberId: string, answer: Answer | undefined, days: number[], note?: string): Promise<boolean> {
    const t = trip()
    const m = t.members.find((x) => x.id === memberId)
    if (!m || !canAnswer(memberId)) return false
    const self = me.value?.id === memberId
    const name = self ? 'Kamu' : shortName(m.name)
    const before = structuredClone(toRaw(t))
    let effect: AnswerEffect
    if (editor.value) {
      effect = trips.setAnswer(t.id, memberId, answer, days, note)
    } else {
      try {
        effect = preview(memberId, answer, days)
        const saved = await apiFetch<Trip & { _v?: number }>(`/api/trips/${t.id}/answer`, { method: 'POST', body: { memberId, answer: answer ?? null, days, note } })
        await (nuxt.$adoptSaved as ((r: unknown) => Promise<void>) | undefined)?.(saved)
      } catch (e) {
        const err = e as { data?: { message?: string } }
        flash(err.data?.message || 'Jawaban belum tersimpan. Coba lagi.')
        return false
      }
    }
    const lost = [
      effect.acts.length ? [...new Set(effect.acts)].join(', ') : '',
      effect.seats ? (effect.seats > 1 ? `${effect.seats} kursi kendaraan` : 'kursi kendaraan') : '',
    ].filter(Boolean).join(' dan ')
    const msg = lost ? `${name} keluar dari ${lost}` : self ? 'Jawabanmu tersimpan' : `Jawaban ${name} tersimpan`
    // undo puts the whole trip back (activities and seats included); a viewer can only re-send their old answer
    const prev = { answer: m.rsvp, days: answerDays(before, memberId), note: m.note || '' }
    flash(msg, {
      label: 'Batalkan',
      run: () => {
        if (editor.value) trips.patchTrip(t.id, () => before)
        else void save(memberId, prev.answer, prev.days, prev.note)
      },
    })
    return true
  }

  return { me, editor, canAnswer, preview, save }
}

