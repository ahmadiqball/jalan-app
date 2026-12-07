// Domain model for Kelana. Ported from the prototype state shape.

/** Budget categories that carry an allocation line. Also the activity picker.
 *  The stored key stays "Lain" (displayed as "Lainnya" via catLabel) so existing
 *  trips' budget data keeps matching. */
export const CATEGORIES = [
  'Makan & minum',
  'Transport',
  'Penginapan',
  'Tiket & atraksi',
  'Belanja',
  'Lain',
] as const
export type Category = (typeof CATEGORIES)[number]

/** Legacy activity-only categories, kept so old data still resolves; they fold
 *  into a budget line via budgetCatOf and are no longer offered in the picker. */
export type ActivityCategory = Category | 'Santai' | 'Tempat'

export type TripStatus = 'live' | 'plan' | 'draft' | 'template'

/** Category keys drive the cover art / photo. */
export type MotifKey =
  | 'pantai'
  | 'gunung'
  | 'alam'
  | 'budaya'
  | 'kota'
  | 'kuliner'
  | 'pulau'
  | 'lainnya'

export interface Activity {
  id: string
  /** "HH.MM" (dot separator) or "" */
  time: string
  /** duration in minutes */
  dur: number
  title: string
  cat: string
  /** display name of the place (from Google autocomplete, or free text) */
  place: string
  /** Google place_id when the place was picked from autocomplete; enables
   *  accurate map pins/links. Absent for free-text or unset locations. */
  placeId?: string
  /** id of the Kurasi Kelana place this stop was taken from (a copy, not a live
   *  link: the fields are copied once, this only remembers the source) */
  guidePlaceId?: string
  cost: number
  note: string
  /** Rute Kelana: "Ada apa di sana", what the place is like; copied like `why` */
  what?: string
  /** Rute Kelana: a photograph of the place (public URL); copied like `why` */
  photo?: string
  /** who took `photo` and under which licence, e.g. "Jane Doe, CC BY-SA 4.0" */
  photoCredit?: string
  /** the photo's source page (licence attribution link) */
  photoSource?: string
  /** Rute Kelana: the curator's reason for this stop ("Kenapa ke sini");
   *  copied into trips made from the route, read-only there */
  why?: string
  /** Rute Kelana: the curator's tip for this stop; copied like `why` */
  tip?: string
  /** where the stop is on the map (WGS84), when known */
  lat?: number
  lng?: number
  /** member ids who join this activity; undefined = everyone */
  participants?: string[]
  /** true once the cost has actually been spent — only then is it an expense.
   *  Until then the cost is just a plan and does not count as "terpakai". */
  paid?: boolean
  /** actual amount spent when it differs from the planned cost; used as the
   *  expense amount while the planned cost stays as the budget plan. */
  actual?: number
  /** who paid this cost once recorded; undefined = the trip owner (legacy) */
  payers?: Payer[]
  /** what each person owes when it isn't an equal split; see ManualExpense.shares */
  shares?: Payer[]
  /** recorded, but who it's for isn't decided yet; see ManualExpense.splitLater */
  splitLater?: boolean
  /** Transport activities: where the trip starts (the destination is `place`) */
  from?: string
  /** Transport activities: who rides in what (see Ride) */
  rides?: Ride[]
  /** Transport activities: everyone sorts this one out themselves (a Grab, a
   *  walk), so nobody is flagged as missing a ride */
  noRides?: boolean
}

/** A group vehicle used on more than one trip (a member's car, a rental). */
export interface Vehicle {
  id: string
  kind: 'mobil' | 'motor'
  name: string
  seats: number
}

/** One-off ways to travel that belong to a single trip, not the vehicle list. */
export const ONCE_KINDS = ['kereta', 'pesawat', 'travel', 'kapal', 'ojek'] as const
export type OnceKind = (typeof ONCE_KINDS)[number]

/** One vehicle on one Transport activity: a group vehicle (`vehicleId`) or a
 *  one-off ride (`kind` + `name`), and the members in it. */
export interface Ride {
  id: string
  vehicleId?: string
  kind?: OnceKind
  /** one-off rides: e.g. "Travel ke bandara" */
  name?: string
  /** one-off rides: train number, booking code, pickup point */
  note?: string
  people: string[]
}

/** One member's part of paying an expense. Amounts are scaled to the expense
 *  total when they stop adding up (e.g. the amount was edited later). */
export interface Payer {
  id: string
  amount: number
}

/** Members who joined after expenses were recorded, and those expenses. Until
 *  someone answers, the expenses stay split among the people there before. */
export interface JoinReview {
  members: string[]
  expenses: string[]
  /** ISO timestamp of the first join it covers */
  at: string
}

/** A recorded "X paid Y back" so balances can reach zero. */
export interface Settlement {
  id: string
  from: string
  to: string
  amount: number
  /** ISO timestamp */
  at: string
}

export interface Day {
  /** short label e.g. "Sen, 14 Sep" */
  date: string
  /** long label e.g. "Senin, 14 September" */
  long: string
  title: string
  /** Rute Kelana: "Cerita hari ini", why the day is shaped this way */
  story?: string
  /** free-text legacy outfit note (kept for parity; outfitSets is canonical) */
  outfit: string
  acts: Activity[]
  /** members who answered "ikut" and come this day (see shared/utils/presence) */
  going?: string[]
  /** members who answered "mungkin" for this day */
  maybe?: string[]
}

export interface Budget {
  id: string
  name: string
  note: string
  /** per-category rupiah allocation */
  alloc: Record<string, number>
}

/** scope: "day:<index>" | "act:<id>" */
export interface OutfitSet {
  id: string
  scope: string
  /** member id this set is for; undefined = shared / everyone */
  person?: string
  top: string
  bottom: string
  shoes: string
  other: string
}

export interface ManualExpense {
  id: string
  title: string
  cat: string
  dayIdx: number
  amount: number
  note: string
  /** who paid; undefined = the trip owner (legacy) */
  payers?: Payer[]
  /** member ids sharing the cost equally; undefined = everyone */
  participants?: string[]
  /** unequal split: what each person owes, summing to `amount` (scaled when it
   *  doesn't). Takes precedence over `participants`. */
  shares?: Payer[]
  /** recorded, but not split yet: left out of balances until it is, and the
   *  Orang view reminds the group about it */
  splitLater?: boolean
}

export interface PackItem {
  id: string
  label: string
  req: boolean
  /** shared items: someone has it packed. Personal items before doneBy existed:
   *  one tick for the whole trip (read as "packed" for everyone). */
  done: boolean
  /** legacy direct buy link; catalog items link through /go/<recId> instead */
  url?: string
  /** the Kelana catalog item this came from (its link is resolved live) */
  recId?: string
  /** one per trip (P3K, speaker): someone brings it for everyone */
  shared?: boolean
  /** shared items: the member bringing it */
  bringer?: string
  /** personal items: members who packed it (each person ticks their own) */
  doneBy?: string[]
  /** members who still need to buy it ("perlu beli") */
  buyBy?: string[]
}

export interface PackGroup {
  name: string
  items: PackItem[]
}

export type MemberRole = 'Pemilik' | 'Bisa ubah' | 'Hanya lihat'
export type MemberStatus = 'aktif' | 'menunggu'

export interface Member {
  id: string
  name: string
  email: string
  role: MemberRole
  status: MemberStatus
  /** e.g. "Pulang Senin sore" */
  note?: string
  /** their answer to "ikut?": y ikut, m mungkin, n tidak; unset = belum jawab */
  rsvp?: 'y' | 'm' | 'n'
}

/** Story-page content of a Rute Kelana route (curator-written). */
export interface RouteStory {
  /** URL part of /rute/<slug>; falls back to the route id */
  slug?: string
  /** "Kenapa rute ini": 2–3 sentences from the curator */
  intro?: string
  /** "Kenapa susunannya begini": why the order/pacing is optimal, one point each */
  reasons?: string[]
  /** who the route suits, e.g. "Pasangan, teman" */
  goodFor?: string
  /** e.g. "Mei–Sep" */
  bestTime?: string
  /** what the budget leaves out, e.g. "Belum termasuk tiket pesawat." */
  budgetNote?: string
  /** credit + source page for the route's cover photo */
  coverCredit?: string
  coverSource?: string
}

/** One translated text plus the Indonesian it was written from, so the admin
 *  can tell when the Indonesian changed afterwards ("cek ulang"). */
export interface Tx {
  text: string
  src: string
}

/** English copy of a Rute Kelana route. Days by index, activities by id, so a
 *  reordered activity keeps its translation. */
export interface RouteEn {
  name?: Tx
  intro?: Tx
  /** one reason per line, like the Indonesian editor */
  reasons?: Tx
  goodFor?: Tx
  bestTime?: Tx
  budgetNote?: Tx
  days?: Record<string, { title?: Tx; story?: Tx }>
  acts?: Record<string, { title?: Tx; what?: Tx; why?: Tx; tip?: Tx }>
}

export interface Trip {
  id: string
  name: string
  place: string
  /** Google place_id for the destination (from autocomplete); exact map pin */
  placeId?: string
  /** motif key */
  mat: string
  /** cover image path, may be "" */
  cover: string
  /** display range string e.g. "12–15 Sep" */
  dates: string
  status: TripStatus
  people: number
  /** legacy flat plan figure; allocation total supersedes it when present */
  plan: number
  /** ISO start date, used to regenerate day labels */
  startIso?: string
  /** role granted to anyone who opens the invite link (owner-controlled, so a
   *  view link can't be escalated to edit by editing the URL) */
  inviteRole?: MemberRole
  /** per-category custom icon (lucide class), overrides the default map */
  catIcons?: Record<string, string>
  /** manual guide-destination override when the trip's place text can't be
   *  auto-matched to a Guides destination (used by in-trip recommendations) */
  region?: string
  /** Rute Kelana only: visible to users. Missing = published (legacy rows). */
  published?: boolean
  /** Rute Kelana only: the story page's content */
  story?: RouteStory
  /** Rute Kelana only: the English copy, written by the team (not machine
   *  translated). Shown on /en; see utils/route-i18n. */
  en?: RouteEn
  days: Day[]
  activeBudget: string
  budgets: Budget[]
  outfitSets: OutfitSet[]
  manual: ManualExpense[]
  /** paybacks between members, recorded from the Pengeluaran > Orang view */
  settlements?: Settlement[]
  /** open question after someone joined: should expenses from before they
   *  joined be split with them too? Set by freezeForJoin, cleared once answered. */
  joinReview?: JoinReview
  packing: PackGroup[]
  members: Member[]
  /** cars and motorbikes used across the trip's Transport activities */
  vehicles?: Vehicle[]
}

/** A computed expense line (derived from an activity cost, or a manual entry). */
export interface ExpenseLine {
  id: string
  title: string
  cat: string
  dayIdx: number
  amount: number
  /** for derived lines, the planned activity cost (amount may differ when actual was recorded) */
  planned?: number
  derived: boolean
  time: string
  dayLabel: string
}
