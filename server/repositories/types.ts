/**
 * Storage-agnostic contract the trip API depends on. Swapping databases = a new
 * implementation; routes never change. A trip is stored as an opaque JSON
 * document (`data`) keyed by its client-generated id and scoped to an owner —
 * the natural realization of "JSONB whole-doc + patchTrip".
 */
import type { ConsentSource, EmailPrefs } from '../../shared/utils/legal'
import type { BillingPeriod, PlanId, Subscription } from '../../shared/utils/plans'
import type { Provider } from '../../shared/utils/providers'
import type { LedgerMonth, Payout, PayoutInput, PromoCode, PromoCodeInput, PromoCodeStats, PromoReason, PromoReport, Referrer, ReferrerInput, ReferrerStats } from '../../shared/utils/promo'

export type TripData = Record<string, unknown> & { id: string }

export interface TripRow {
  id: string
  ownerId: string
  data: TripData
  shareId: string | null
  version: number
  updatedAt: string
}

export interface TripRepository {
  /** Trips a user can see: owned OR a member (by email). Newest first. */
  listForUser(userId: string, email: string): Promise<TripRow[]>
  /** Trips this user owns (for plan limits). */
  listOwned(ownerId: string): Promise<TripRow[]>
  /** One trip by id, regardless of owner (route enforces access). */
  get(id: string): Promise<TripRow | null>
  /** Public read: a trip exposed under a share slug. */
  getByShare(shareId: string): Promise<TripRow | null>
  /** Create a new trip owned by ownerId. */
  create(ownerId: string, trip: TripData): Promise<TripRow>
  /** Overwrite the trip and bump its version. With `expectedVersion`, only if the
   *  row is still at that version (compare-and-swap); null when it isn't, or when
   *  the trip doesn't exist. */
  replace(id: string, trip: TripData, expectedVersion?: number): Promise<TripRow | null>
  /** Delete a trip the owner owns. Returns whether a row was removed. */
  remove(ownerId: string, id: string): Promise<boolean>
  /** Enable (slug) or disable (null) public sharing; returns the updated row. */
  setShare(ownerId: string, id: string, shareId: string | null): Promise<TripRow | null>
}

/* ── app content (admin-managed): starter templates + packing recommendations ── */
/** A template is a full trip document stored opaquely (client owns its shape). */
export type TemplateTrip = TripData
export interface PackRecItem {
  id: string
  label: string
  /** barang groups this item belongs to (multiselect) */
  groups: string[]
  req?: boolean
  url?: string
  /** limit to these trip motifs (empty/undefined = all) */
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

export interface ContentRepository {
  get(): Promise<ContentDoc>
  save(doc: ContentDoc): Promise<ContentDoc>
}

/** Starter templates, one row per template (data = a full trip document). */
export interface TemplateRepository {
  /** published routes only (public catalog) */
  list(): Promise<TemplateTrip[]>
  /** every route incl. drafts, with `published` on each document (admin) */
  listAll(): Promise<TemplateTrip[]>
  get(id: string): Promise<TemplateTrip | null>
  upsert(tpl: TemplateTrip): Promise<TemplateTrip>
  remove(id: string): Promise<boolean>
}

/* ── Guides: curated destinations + places catalog ── */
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
  /** fuzzy-match a trip's free-text destination to this guide */
  aliases?: string[]
  /** template trip cloned by "Gunakan panduan untuk trip saya" */
  itineraryTemplateId?: string
  featured?: boolean
  published?: boolean
  /** free for everyone; otherwise needs a plan that includes guides */
  isPublic?: boolean
  sort?: number
  /** English copy, stored as-is (jsonb, migration 0010) */
  en?: Record<string, unknown>
}
export interface Place {
  id: string
  destinationId: string
  name: string
  /** hotel | makan | aktivitas | hidden_gem */
  type: string
  area?: string
  priceText?: string
  tags?: string[]
  shortDesc?: string
  longDesc?: string
  /** self-hosted image URLs; [0] = cover */
  gallery?: string[]
  goodToKnow?: string[]
  tips?: string[]
  /** Google Maps reference — location only (deep link + coords), never images */
  gmapsPlaceId?: string
  lat?: number
  lng?: number
  openHours?: string
  url?: string
  badge?: string
  featured?: boolean
  sort?: number
  /** English copy, stored as-is (jsonb, migration 0010) */
  en?: Record<string, unknown>
}

export interface DestinationRepository {
  list(opts?: { region?: string; includeUnpublished?: boolean }): Promise<Destination[]>
  getBySlug(slug: string): Promise<Destination | null>
  getById(id: string): Promise<Destination | null>
  upsert(dest: Destination): Promise<Destination>
  remove(id: string): Promise<boolean>
}
export interface PlaceRepository {
  listByDestination(destinationId: string): Promise<Place[]>
  getById(id: string): Promise<Place | null>
  upsert(place: Place): Promise<Place>
  remove(id: string): Promise<boolean>
}

/** Rental and open trip providers of a destination (migration 0016). */
export interface ProviderRepository {
  /** newest pictures first; null when the table isn't in the database yet */
  listByDestination(destinationId: string): Promise<Provider[] | null>
  getById(id: string): Promise<Provider | null>
  upsert(provider: Provider): Promise<Provider>
  remove(id: string): Promise<boolean>
}

export interface SavedItem {
  kind: string
  refId: string
}
export interface SavedRepository {
  list(userId: string): Promise<SavedItem[]>
  add(userId: string, kind: string, refId: string): Promise<void>
  remove(userId: string, kind: string, refId: string): Promise<void>
}

export interface BillingOrder {
  id: string
  userId: string
  plan: PlanId
  period: BillingPeriod
  amount: number
  status: 'pending' | 'paid' | 'failed'
  paymentType?: string | null
  createdAt?: string
  paidAt?: string | null
  /** price before a promo code (= amount + discountAmount); null for orders without a code */
  listAmount?: number | null
  discountAmount?: number
  /** the code's text, for history */
  promoCode?: string | null
  /** the payment page, or the return page for a free order */
  redirectUrl?: string | null
}
export interface BillingRepository {
  getSubscription(userId: string): Promise<Subscription | null>
  /**
   * Replaces the plan, clearing any earlier cancellation — only if it is still `prev`
   * (null = there was none). False when another payment changed it first: read again.
   */
  saveSubscription(userId: string, sub: Subscription, prev: Subscription | null): Promise<boolean>
  cancelSubscription(userId: string): Promise<void>
  createOrder(order: Pick<BillingOrder, 'id' | 'userId' | 'plan' | 'period' | 'amount'>): Promise<void>
  setRedirectUrl(id: string, url: string): Promise<void>
  /** Audit: the plan-switch credit (rupiah) this order used when it activated. */
  recordCredit(id: string, credit: number): Promise<void>
  getOrder(id: string): Promise<BillingOrder | null>
  listOrders(userId: string): Promise<BillingOrder[]>
  /** Pending -> paid. False if it already happened, so a retried webhook is a no-op. */
  markPaid(id: string, paymentType?: string): Promise<boolean>
  markFailed(id: string): Promise<void>
  /** Paid -> pending, for when the plan could not be saved after payment. */
  reopenOrder(id: string): Promise<void>
}

export interface EmailPrefsRepository {
  /** Both off when the person never changed them. */
  get(userId: string): Promise<EmailPrefs>
  /** Saves and logs the change in one step (0015 set_email_prefs). */
  set(userId: string, patch: Partial<EmailPrefs>, source: ConsentSource, policyVersion: string): Promise<EmailPrefs>
}

export interface Repositories {
  trips: TripRepository
  content: ContentRepository
  templates: TemplateRepository
  destinations: DestinationRepository
  places: PlaceRepository
  providers: ProviderRepository
  saved: SavedRepository
  billing: BillingRepository
  promo: PromoRepository
  emailPrefs: EmailPrefsRepository
}

/** promo_check's answer (docs/promo-referral.md §5). */
export type PromoCheck =
  | { result: 'ok'; amount: number; discount: number }
  | { result: 'resume'; orderId: string; redirectUrl: string; amount: number; discount: number }
  | { result: 'busy' }
  | { result: 'refused'; reason: PromoReason; startsAt?: string; plans?: PlanId[] | null; periods?: BillingPeriod[] | null; orderId?: string; plan?: PlanId; period?: BillingPeriod; redirectUrl?: string }
export type PromoOrderResult = Exclude<PromoCheck, { result: 'ok' }> | { result: 'created'; orderId: string; amount: number; discount: number }

export interface PromoRepository {
  /** promo_check for every plan x period at these list prices. */
  quote(code: string, userId: string, prices: Record<PlanId, Record<BillingPeriod, number>>): Promise<Record<PlanId, Record<BillingPeriod, PromoCheck>>>
  /** Checks under a lock and inserts the order (and the attribution) in one transaction. */
  createOrder(input: { code: string; userId: string; plan: PlanId; period: BillingPeriod; list: number; orderId: string; freeOrderId: string }): Promise<PromoOrderResult>
  /** Records "came through this code" if it's a live referral code and they have none yet. */
  attach(code: string, userId: string): Promise<void>

  listCodes(): Promise<(PromoCode & { stats: PromoCodeStats })[]>
  createCode(input: PromoCodeInput): Promise<PromoCode>
  /** Throws PromoAdminError('locked') when a locked field changes on a used code. */
  updateCode(id: string, input: PromoCodeInput): Promise<PromoCode>
  setCodeActive(id: string, active: boolean): Promise<void>
  deleteCode(id: string): Promise<void>
  listReferrers(): Promise<(Referrer & { stats: ReferrerStats })[]>
  createReferrer(input: ReferrerInput): Promise<Referrer>
  updateReferrer(id: string, input: ReferrerInput): Promise<Referrer>
  deleteReferrer(id: string): Promise<void>

  /** Every count for a WIB month (YYYY-MM-01), or all time when null. */
  report(month: string | null): Promise<PromoReport>
  /** One partner month by month, newest first. */
  ledger(referrerId: string): Promise<LedgerMonth[]>
  listPayouts(referrerId: string): Promise<Payout[]>
  createPayout(referrerId: string, input: PayoutInput, createdBy: string): Promise<Payout>
  deletePayout(referrerId: string, id: string): Promise<void>
}

/** Admin write refused by a database rule. */
export class PromoAdminError extends Error {
  constructor(readonly kind: 'locked' | 'duplicate' | 'in_use' | 'not_found') {
    super(kind)
  }
}
