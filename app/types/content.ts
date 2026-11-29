import type { Trip } from '~/types/domain'

/** A template is a full trip document (status: 'template'). */
export type TemplateTrip = Trip

export interface PackRecItem {
  id: string
  label: string
  /** barang groups this item belongs to (multiselect) */
  groups: string[]
  req?: boolean
  url?: string
  /** limit to these trip motifs (empty = all) */
  mats?: string[]
  /** surface when the trip has activities in these categories (empty = any) */
  cats?: string[]
  /** one per trip, brought by one person (P3K, speaker) */
  shared?: boolean
  /** part of the starter list a trip can start from (else only a suggestion) */
  starter?: boolean
  /** the recommended product, shown next to the buy link */
  product?: string
}

export interface ContentDoc {
  recs: PackRecItem[]
}
