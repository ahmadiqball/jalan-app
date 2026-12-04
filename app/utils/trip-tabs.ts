/**
 * The trip's sections, each a coloured sheet in a pile of documents: the tab
 * on top and the page under it share the colour. Light tints, so white cards
 * and ink text stay readable on them.
 */
export const TRIP_TABS = [
  { key: 'overview', icon: 'i-lucide-layout-dashboard', sheet: '#FFF1DC' },
  { key: 'days', icon: 'i-lucide-calendar-days', sheet: '#D9EEF4' },
  { key: 'budget', icon: 'i-lucide-wallet', sheet: '#FCEDC6' },
  { key: 'expenses', icon: 'i-lucide-receipt', sheet: '#FADFD2' },
  { key: 'packing', icon: 'i-lucide-luggage', sheet: '#E5DEF4' },
  { key: 'outfit', icon: 'i-lucide-shirt', sheet: '#F9DDE3' },
  { key: 'members', icon: 'i-lucide-users', sheet: '#D6ECE8' },
] as const

export type TripTabKey = typeof TRIP_TABS[number]['key']

export function tabSheet(key: string): string {
  return (TRIP_TABS.find((x) => x.key === key) || TRIP_TABS[0]).sheet
}
