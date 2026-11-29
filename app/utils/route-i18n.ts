import type { RouteEn, Trip, Tx } from '~/types/domain'

/**
 * English copy for Rute Kelana, written by the team.
 *
 * The Indonesian lives in the route itself; the English sits beside it in
 * `trip.en`, one entry per text. Each entry remembers the Indonesian it was
 * written from, so when the Indonesian is edited later the admin sees
 * "ID berubah, cek ulang" instead of a silently outdated translation.
 *
 * Place names (destination, activity places) are proper nouns and stay as is.
 */

export type UnitStatus = 'missing' | 'stale' | 'done'

export interface TxUnit {
  /** stable key, e.g. "intro", "day.0.title", "act.a12.why" */
  key: string
  /** section heading in the admin editor */
  section: string
  /** field label in the admin editor */
  label: string
  /** the current Indonesian */
  src: string
  en?: Tx
  status: UnitStatus
  multiline: boolean
}

// "Belum diberi nama" is the editor's placeholder for an unnamed day, not copy
const realDayTitle = (t: string) => (t && t !== 'Belum diberi nama' ? t : '')

/** Every text on the route that needs English, in page order. Empty Indonesian is skipped. */
export function routeUnits(trip: Trip): TxUnit[] {
  const en = trip.en || {}
  const out: TxUnit[] = []
  const push = (key: string, section: string, label: string, src: string | undefined, tx: Tx | undefined, multiline = false) => {
    const s = (src || '').trim()
    if (!s) return
    const status: UnitStatus = !tx?.text.trim() ? 'missing' : tx.src.trim() !== s ? 'stale' : 'done'
    out.push({ key, section, label, src: s, en: tx, status, multiline })
  }
  const st = trip.story || {}
  push('name', 'Info rute', 'Nama rute', trip.name, en.name)
  push('intro', 'Info rute', 'Kenapa rute ini', st.intro, en.intro, true)
  push('reasons', 'Info rute', 'Kenapa susunannya begini (satu per baris)', (st.reasons || []).join('\n'), en.reasons, true)
  push('goodFor', 'Info rute', 'Cocok untuk', st.goodFor, en.goodFor)
  push('bestTime', 'Info rute', 'Waktu terbaik', st.bestTime, en.bestTime)
  push('budgetNote', 'Info rute', 'Catatan anggaran', st.budgetNote, en.budgetNote)
  trip.days.forEach((d, di) => {
    const section = `Hari ${di + 1}${realDayTitle(d.title) ? ' · ' + d.title : ''}`
    push(`day.${di}.title`, section, 'Judul hari', realDayTitle(d.title), en.days?.[di]?.title)
    push(`day.${di}.story`, section, 'Cerita hari ini', d.story, en.days?.[di]?.story, true)
    for (const a of d.acts) {
      const name = a.title || a.place || 'Aktivitas'
      const ae = en.acts?.[a.id]
      push(`act.${a.id}.title`, section, `${name}: judul`, a.title, ae?.title)
      push(`act.${a.id}.what`, section, `${name}: deskripsi`, a.what, ae?.what, true)
      push(`act.${a.id}.why`, section, `${name}: kenapa ke sini`, a.why, ae?.why, true)
      push(`act.${a.id}.tip`, section, `${name}: tips`, a.tip, ae?.tip, true)
    }
  })
  return out
}

export function routeProgress(trip: Trip) {
  const units = routeUnits(trip)
  const done = units.filter((u) => u.status === 'done').length
  return {
    total: units.length,
    done,
    missing: units.filter((u) => u.status === 'missing').length,
    stale: units.filter((u) => u.status === 'stale').length,
    complete: units.length > 0 && done === units.length,
  }
}

/** Write one English text (mutates `en`), remembering the Indonesian it was written from. */
export function setEnText(en: RouteEn, key: string, text: string, src: string): RouteEn {
  const tx: Tx | undefined = text.trim() ? { text, src } : undefined
  const parts = key.split('.')
  if (parts[0] === 'day') {
    const day = ((en.days ||= {})[parts[1]!] ||= {})
    day[parts[2] as 'title' | 'story'] = tx
  } else if (parts[0] === 'act') {
    const act = ((en.acts ||= {})[parts[1]!] ||= {})
    act[parts[2] as 'title' | 'what' | 'why' | 'tip'] = tx
  } else {
    en[key as 'name' | 'intro' | 'reasons' | 'goodFor' | 'bestTime' | 'budgetNote'] = tx
  }
  return en
}

/** Mark an English text as still right for the current Indonesian ("sudah dicek"). */
export function confirmEnText(en: RouteEn, key: string, src: string): RouteEn {
  const cur = getEn(en, key)
  return cur ? setEnText(en, key, cur.text, src) : en
}

export function getEn(en: RouteEn | undefined, key: string): Tx | undefined {
  if (!en) return undefined
  const parts = key.split('.')
  if (parts[0] === 'day') return en.days?.[parts[1]!]?.[parts[2] as 'title' | 'story']
  if (parts[0] === 'act') return en.acts?.[parts[1]!]?.[parts[2] as 'title' | 'what' | 'why' | 'tip']
  return en[key as 'name' | 'intro' | 'reasons' | 'goodFor' | 'bestTime' | 'budgetNote']
}

/**
 * The route as a visitor on `locale` reads it. English replaces each text that
 * has a translation; a text without one keeps its Indonesian (it shouldn't
 * happen once a route is done, and a hole beats an empty heading).
 * The `en` overlay itself is dropped from the copy.
 */
export function localizeRoute(trip: Trip, locale: string): Trip {
  const { en, ...rest } = trip
  if (locale !== 'en' || !en) return rest as Trip
  const pick = (tx: Tx | undefined, id?: string) => (tx?.text.trim() ? tx.text : id)
  const story = rest.story
    ? {
        ...rest.story,
        intro: pick(en.intro, rest.story.intro),
        reasons: en.reasons?.text.trim() ? en.reasons.text.split('\n').map((s) => s.trim()).filter(Boolean) : rest.story.reasons,
        goodFor: pick(en.goodFor, rest.story.goodFor),
        bestTime: pick(en.bestTime, rest.story.bestTime),
        budgetNote: pick(en.budgetNote, rest.story.budgetNote),
      }
    : rest.story
  return {
    ...rest,
    name: pick(en.name, rest.name) || rest.name,
    story,
    days: rest.days.map((d, di) => ({
      ...d,
      title: pick(en.days?.[di]?.title, d.title) ?? d.title,
      story: pick(en.days?.[di]?.story, d.story),
      acts: d.acts.map((a) => {
        const ae = en.acts?.[a.id]
        return { ...a, title: pick(ae?.title, a.title) ?? a.title, what: pick(ae?.what, a.what), why: pick(ae?.why, a.why), tip: pick(ae?.tip, a.tip) }
      }),
    })),
  }
}
