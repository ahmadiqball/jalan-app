/** Client-side shapes for the Guides module (mirror the server domain). */
import type { Tx } from '~/types/domain'
import type { Provider } from '#shared/utils/providers'

/** English copy of a destination, written by the team (see utils/guide-i18n). */
export interface DestinationEn {
  name?: Tx
  region?: Tx
  summary?: Tx
  bestTime?: Tx
  idealDuration?: Tx
  /** comma-separated, like the Indonesian field */
  goodFor?: Tx
  tripTypes?: Tx
  /** one per line */
  tips?: Tx
}

/** English copy of a place. The name is optional: most names are proper nouns. */
export interface PlaceEn {
  name?: Tx
  priceText?: Tx
  /** comma-separated */
  tags?: Tx
  shortDesc?: Tx
  longDesc?: Tx
  /** one per line */
  tips?: Tx
  goodToKnow?: Tx
  openHours?: Tx
  badge?: Tx
}
export interface Destination {
  id: string
  slug: string
  name: string
  region: string
  heroImage?: string
  cardImage?: string
  summary?: string
  bestTime?: string
  idealDuration?: string
  goodFor?: string[]
  tripTypes?: string[]
  tips?: string[]
  aliases?: string[]
  itineraryTemplateId?: string
  featured?: boolean
  published?: boolean
  isPublic?: boolean
  sort?: number
  /** English copy (migration 0010) */
  en?: DestinationEn
}

export interface Place {
  id: string
  destinationId: string
  name: string
  type: string
  area?: string
  priceText?: string
  tags?: string[]
  shortDesc?: string
  longDesc?: string
  gallery?: string[]
  goodToKnow?: string[]
  tips?: string[]
  gmapsPlaceId?: string
  lat?: number
  lng?: number
  openHours?: string
  url?: string
  badge?: string
  featured?: boolean
  sort?: number
  /** English copy (migration 0010) */
  en?: PlaceEn
  /** set on the English page when the name is translated: the Indonesian name,
   *  kept for Google Maps search ("Pantai Pink" finds it, "Pink Beach" may not) */
  localName?: string
}

/** destination with its places (GET /api/guides/:slug) */
export type GuideDetail = Destination & { places: Place[]; providers?: Provider[] | null }
/** place with parent context (GET /api/places/:id) */
export type PlaceDetail = Place & { destination: { slug: string; name: string } }
