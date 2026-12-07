/**
 * The trip's sections. They all sit on one warm cream sheet (a folder); each
 * index tab carries its own colour mark so the sections stay easy to tell
 * apart without the page changing colour under you.
 */
export const TRIP_SHEET = '#FFF3E3'

export const TRIP_TABS = [
  { key: 'overview', icon: 'i-lucide-layout-dashboard', mark: '#E8A33D' },
  { key: 'days', icon: 'i-lucide-calendar-days', mark: '#4FA9CF' },
  { key: 'transport', icon: 'i-lucide-car', mark: '#7C9BD6' },
  { key: 'budget', icon: 'i-lucide-wallet', mark: '#E9B530' },
  { key: 'expenses', icon: 'i-lucide-receipt', mark: '#F0713A' },
  { key: 'packing', icon: 'i-lucide-luggage', mark: '#9C86D6' },
  { key: 'outfit', icon: 'i-lucide-shirt', mark: '#E9819B' },
  { key: 'members', icon: 'i-lucide-users', mark: '#2E9A9A' },
] as const

export type TripTabKey = typeof TRIP_TABS[number]['key']
