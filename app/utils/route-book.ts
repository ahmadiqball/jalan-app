import type { Trip } from '~/types/domain'

/**
 * Rute Kelana as guidebooks: every route is a book with its own spine colour,
 * a number on the spine cap, and a thickness that grows with its length.
 * The look comes from the route's place in the published list, so a book keeps
 * its colour and number on the shelf and on its own page.
 */
export interface BookLook { bg: string; fg: string; cap: string; capFg: string }

const LOOKS: BookLook[] = [
  { bg: '#0E6E76', fg: '#FFFFFF', cap: '#F6C453', capFg: '#10262B' },
  { bg: '#F0713A', fg: '#FFFFFF', cap: '#10262B', capFg: '#FFFFFF' },
  { bg: '#F6E2CE', fg: '#10262B', cap: '#F0713A', capFg: '#FFFFFF' },
  { bg: '#10262B', fg: '#FFFFFF', cap: '#F4A6A0', capFg: '#10262B' },
  { bg: '#F6C453', fg: '#10262B', cap: '#0E6E76', capFg: '#FFFFFF' },
  { bg: '#4FA9CF', fg: '#FFFFFF', cap: '#10262B', capFg: '#FFFFFF' },
  { bg: '#B8521F', fg: '#FFFFFF', cap: '#9ED3E6', capFg: '#10262B' },
  { bg: '#9C86D6', fg: '#FFFFFF', cap: '#F6C453', capFg: '#10262B' },
  { bg: '#2E9A9A', fg: '#FFFFFF', cap: '#FCE7B0', capFg: '#10262B' },
  { bg: '#E9819B', fg: '#10262B', cap: '#10262B', capFg: '#FFFFFF' },
]

export function bookLook(n: number): BookLook {
  return LOOKS[((n % LOOKS.length) + LOOKS.length) % LOOKS.length]!
}

/** "01" */
export function bookNo(n: number): string {
  return String(n + 1).padStart(2, '0')
}

/** the route's place in the published list (its book number), 0 when unknown */
export function bookIndex(list: Trip[], tp: Trip): number {
  const i = list.findIndex((t) => t.id === tp.id)
  return i < 0 ? 0 : i
}

/** Wikimedia only serves its standard thumbnail widths */
export function sizedPhoto(url: string | undefined, px: number): string {
  return (url || '').replace(/\/(\d{3,4})px-/, `/${px}px-`)
}

/** length groups for the shelf's filter */
export type LengthGroup = 'all' | 'short' | 'mid' | 'long'
export function lengthGroup(tp: Trip): Exclude<LengthGroup, 'all'> {
  const d = tp.days.length
  return d <= 3 ? 'short' : d <= 5 ? 'mid' : 'long'
}

/** "2 j 30 m" / "45 m" */
export function stepDur(min: number, locale = 'id'): string {
  if (!(min > 0)) return ''
  const h = Math.floor(min / 60)
  const m = min % 60
  const hh = locale === 'en' ? 'h' : ' j'
  const mm = locale === 'en' ? 'm' : ' m'
  return [h ? h + hh : '', m ? m + mm : ''].filter(Boolean).join(' ')
}

/**
 * Opening a book from the shelf: the shelf names its cover for a view
 * transition and the book page waits for it before swinging the cover open.
 */
let opening: Promise<void> | null = null
export function setBookOpening(p: Promise<void> | null) { opening = p }
export function takeBookOpening(): Promise<void> | null {
  const p = opening
  opening = null
  return p
}

/** one colour per day, for strings on maps and the contents list */
export const DAY_COLORS = ['#F0713A', '#0E6E76', '#9C86D6', '#E9A800', '#E9819B', '#4FA9CF', '#B8521F', '#2E9A9A']
export const dayColor = (i: number) => DAY_COLORS[i % DAY_COLORS.length]!

type Located = { lat?: number, lng?: number }
/** [lng, lat] of a stop, when it is known */
export function stopAt(a: Located): [number, number] | null {
  return a.lat != null && a.lng != null ? [a.lng, a.lat] : null
}
/** straight-line distance in km */
export function kmBetween(a: [number, number], b: [number, number]): number {
  const R = 6371
  const dLat = ((b[1] - a[1]) * Math.PI) / 180
  const dLng = ((b[0] - a[0]) * Math.PI) / 180
  const s = Math.sin(dLat / 2) ** 2 + Math.cos((a[1] * Math.PI) / 180) * Math.cos((b[1] * Math.PI) / 180) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(s))
}
/** how you'd likely get from one stop to the next, by distance */
export function hopOf(km: number): { icon: string, mode: 'walk' | 'ride' | 'far' } {
  if (km < 1.2) return { icon: 'i-lucide-footprints', mode: 'walk' }
  if (km < 120) return { icon: 'i-lucide-car-front', mode: 'ride' }
  return { icon: 'i-lucide-plane', mode: 'far' }
}
/** "± 650 m" / "± 12 km" */
export function distLabel(km: number): string {
  if (km < 1) return `± ${Math.max(50, Math.round((km * 1000) / 50) * 50)} m`
  return `± ${km < 10 ? km.toFixed(1).replace('.', ',') : Math.round(km)} km`
}
