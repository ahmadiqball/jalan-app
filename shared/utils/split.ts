import type { Member, Payer, Settlement, Trip } from '../../app/types/domain'

/**
 * Split bill, computed entirely in Kelana.
 *
 * Every recorded expense has payers (who handed over the money) and sharers
 * (who it was for: split equally, or a set amount each). An expense marked
 * "bagi nanti" is left out until it's split. A member's balance is what they paid minus
 * what they owe, adjusted by paybacks already made. Positive = gets money back,
 * negative = still has to pay. Balances always sum to zero.
 */

export interface SplitLine {
  id: string
  amount: number
  payers: Payer[]
  sharers: string[]
  /** what each sharer owes (fractional for equal splits, rounded at the balance) */
  owes: Payer[]
  /** "bagi nanti": recorded but not split yet, so it stays out of balances */
  pending: boolean
}

/**
 * How one expense is split, as the form edits it.
 *  even   — `participants` split it equally (undefined = everyone)
 *  custom — `shares` says what each person owes ("beda-beda")
 *  later  — not decided yet ("bagi nanti"); `participants` is kept for when it is
 */
export type ShareMode = 'even' | 'custom' | 'later'
export interface ShareState {
  mode: ShareMode
  participants?: string[]
  shares?: Payer[]
}

type ShareSource = { participants?: string[]; shares?: Payer[]; splitLater?: boolean }

/** The form state for an expense's stored split fields. */
export function shareStateOf(x: ShareSource | undefined): ShareState {
  const participants = x?.participants ? [...x.participants] : undefined
  if (x?.splitLater) return { mode: 'later', participants }
  if (x?.shares?.some((s) => s.amount > 0)) return { mode: 'custom', participants, shares: x.shares.map(({ id, amount }) => ({ id, amount })) }
  return { mode: 'even', participants }
}

/** The stored fields for a form state (plain copies, safe to put in the store). */
export function shareFields(s: ShareState, allIds: string[]): { participants: string[] | undefined; shares: Payer[] | undefined; splitLater: true | undefined } {
  if (s.mode === 'custom') {
    const shares = (s.shares || []).filter((x) => x.amount > 0).map(({ id, amount }) => ({ id, amount }))
    const ids = shares.map((x) => x.id)
    // the people on a custom split are also the activity's participants
    return { participants: ids.length && ids.length < allIds.length ? ids : undefined, shares, splitLater: undefined }
  }
  return { participants: s.participants ? [...s.participants] : undefined, shares: undefined, splitLater: s.mode === 'later' ? true : undefined }
}

/** A custom split must add up to the total; the other modes always do. */
export function sharesOk(s: ShareState, total: number): boolean {
  if (s.mode !== 'custom') return true
  const list = (s.shares || []).filter((x) => x.amount > 0)
  return list.length > 0 && list.reduce((n, x) => n + x.amount, 0) === total
}

export interface Balance {
  member: Member
  paid: number
  share: number
  /** paid − share + sent − received; rounded to whole rupiah */
  net: number
}

export interface Transfer {
  from: string
  to: string
  amount: number
}

/** The member the current session maps to, else the owner, else the first. */
export function defaultPayerId(trip: Pick<Trip, 'members'>, email?: string): string {
  const e = (email || '').toLowerCase()
  const me = e && trip.members.find((m) => (m.email || '').toLowerCase() === e)
  return (me || trip.members.find((m) => m.role === 'Pemilik') || trip.members[0])?.id || ''
}

/** Distribute `total` evenly over `ids` in whole rupiah; the remainder goes to the first ids. */
export function evenPayers(ids: string[], total: number): Payer[] {
  if (!ids.length) return []
  const per = Math.floor(total / ids.length)
  let rem = total - per * ids.length
  return ids.map((id) => {
    const extra = rem > 0 ? 1 : 0
    rem -= extra
    return { id, amount: per + extra }
  })
}

/** Scale payer amounts to a new total, keeping their proportions (whole rupiah). */
export function fitPayers(payers: Payer[], total: number): Payer[] {
  const sum = payers.reduce((n, p) => n + p.amount, 0)
  if (!payers.length) return []
  if (sum === total) return payers.map((p) => ({ ...p }))
  if (sum <= 0) return evenPayers(payers.map((p) => p.id), total)
  let left = total
  return payers.map((p, i) => {
    const amount = i === payers.length - 1 ? left : Math.round((p.amount / sum) * total)
    left -= amount
    return { id: p.id, amount }
  })
}

/** Payers scaled to `amount`. Legacy expenses without payers fall back to
 *  `fallbackId` paying in full. Empty when someone who paid has left the trip:
 *  crediting their money to whoever is left would be wrong, so the expense has
 *  to be split again. */
function resolvePayers(raw: Payer[] | undefined, amount: number, ids: Set<string>, fallbackId: string): Payer[] {
  const paying = (raw || []).filter((p) => p.amount > 0)
  if (paying.some((p) => !ids.has(p.id))) return []
  if (paying.length) return fitPayers(paying, amount)
  return fallbackId ? [{ id: fallbackId, amount }] : []
}

function resolveSharers(raw: string[] | undefined, ids: Set<string>, all: string[]): string[] {
  const kept = (raw || []).filter((id) => ids.has(id))
  return kept.length ? kept : all
}

// legacy expenses without payers were assumed paid by the owner
const ownerId = (trip: Pick<Trip, 'members'>) => trip.members.find((m) => m.role === 'Pemilik')?.id || trip.members[0]?.id || ''

/** The payers an expense counts with right now (what an edit form should start from). */
export function currentPayers(trip: Pick<Trip, 'members'>, raw: Payer[] | undefined, amount: number): Payer[] {
  const ids = new Set(trip.members.map((m) => m.id))
  const resolved = resolvePayers(raw, amount, ids, ownerId(trip))
  if (resolved.length) return resolved
  // a payer has left: start the form from whoever is still here (or the owner)
  const kept = (raw || []).filter((p) => ids.has(p.id) && p.amount > 0)
  if (kept.length) return fitPayers(kept, amount)
  const owner = ownerId(trip)
  return owner ? [{ id: owner, amount }] : []
}

/** Custom shares of people still on the trip, scaled to `amount`; null when none are left. */
function resolveShares(raw: Payer[] | undefined, amount: number, ids: Set<string>): Payer[] | null {
  const kept = (raw || []).filter((s) => ids.has(s.id) && s.amount > 0)
  return kept.length ? fitPayers(kept, amount) : null
}

function line(id: string, amount: number, x: ShareSource & { payers?: Payer[] }, ids: Set<string>, all: string[], owner: string): SplitLine {
  const payers = resolvePayers(x.payers, amount, ids, owner)
  const custom = resolveShares(x.shares, amount, ids)
  const sharers = custom ? custom.map((s) => s.id) : resolveSharers(x.participants, ids, all)
  const owes = custom || sharers.map((sid) => ({ id: sid, amount: amount / sharers.length }))
  // splitting only means something with two or more people
  // no payers left (one of them left the trip): back to "belum dibagi" until someone fixes it
  return { id, amount, payers, sharers, owes, pending: (!!x.splitLater || !payers.length) && all.length > 1 }
}

/** Every recorded expense with its payers and sharers resolved against the current members. */
export function splitLines(trip: Trip): SplitLine[] {
  const all = trip.members.map((m) => m.id)
  const ids = new Set(all)
  const owner = ownerId(trip)
  const out: SplitLine[] = []
  for (const d of trip.days || []) {
    for (const a of d.acts || []) {
      if (!(a.cost > 0 && a.paid)) continue
      out.push(line(a.id, a.actual ?? a.cost, a, ids, all, owner))
    }
  }
  for (const m of trip.manual || []) out.push(line(m.id, m.amount, m, ids, all, owner))
  return out
}

/** Expenses recorded with "bagi nanti" that still need splitting. */
export function pendingLines(trip: Trip): SplitLine[] {
  return splitLines(trip).filter((l) => l.pending)
}

export function balances(trip: Trip): Balance[] {
  const paid: Record<string, number> = {}
  const share: Record<string, number> = {}
  const adj: Record<string, number> = {}
  for (const m of trip.members) { paid[m.id] = 0; share[m.id] = 0; adj[m.id] = 0 }
  for (const l of splitLines(trip)) {
    // not split yet: counting only the payer would leave balances that don't add up
    if (l.pending) continue
    for (const p of l.payers) paid[p.id]! += p.amount
    for (const o of l.owes) share[o.id]! += o.amount
  }
  for (const s of trip.settlements || []) {
    if (s.from in adj && s.to in adj) { adj[s.from]! += s.amount; adj[s.to]! -= s.amount }
  }
  return trip.members.map((member) => {
    const id = member.id
    return { member, paid: paid[id]!, share: share[id]!, net: Math.round(paid[id]! - share[id]! + adj[id]!) }
  })
}

/** One expense as it touches one person: their share of it, or what they paid. */
export interface PersonItem {
  id: string
  amount: number
  /** the whole expense */
  total: number
  /** who paid it (for shares) or how many it was for (for payments) */
  payers: string[]
  sharers: number
  custom: boolean
}

/** Why a member's balance is what it is: their shares, their payments, paybacks. */
export interface PersonBreakdown {
  share: number
  paid: number
  sent: number
  received: number
  net: number
  owes: PersonItem[]
  paidFor: PersonItem[]
  /** "bagi nanti" expenses this person is on, left out of the numbers */
  pending: number
}

export function personBreakdown(trip: Trip, id: string): PersonBreakdown {
  const owes: PersonItem[] = []
  const paidFor: PersonItem[] = []
  let pending = 0
  for (const l of splitLines(trip)) {
    const mine = l.owes.find((o) => o.id === id)
    const paid = l.payers.find((p) => p.id === id)
    if (l.pending) {
      if (paid || l.sharers.includes(id)) pending++
      continue
    }
    const base = { id: l.id, total: l.amount, payers: l.payers.map((p) => p.id), sharers: l.sharers.length, custom: l.owes.some((o) => o.amount !== l.owes[0]!.amount) }
    if (mine && mine.amount > 0) owes.push({ ...base, amount: mine.amount })
    if (paid && paid.amount > 0) paidFor.push({ ...base, amount: paid.amount })
  }
  let sent = 0
  let received = 0
  const ids = new Set(trip.members.map((m) => m.id))
  for (const s of trip.settlements || []) {
    // same rule as balances(): paybacks with someone who left don't count
    if (!ids.has(s.from) || !ids.has(s.to)) continue
    if (s.from === id) sent += s.amount
    if (s.to === id) received += s.amount
  }
  const share = owes.reduce((n, x) => n + x.amount, 0)
  const paid = paidFor.reduce((n, x) => n + x.amount, 0)
  return { share, paid, sent, received, net: Math.round(paid - share + sent - received), owes, paidFor, pending }
}

/** Fewest-ish transfers that zero every balance: the biggest debtor pays the biggest creditor, repeatedly. */
export function suggestTransfers(list: Balance[]): Transfer[] {
  const debt = list.filter((b) => b.net < 0).map((b) => ({ id: b.member.id, left: -b.net }))
  const cred = list.filter((b) => b.net > 0).map((b) => ({ id: b.member.id, left: b.net }))
  const out: Transfer[] = []
  debt.sort((a, b) => b.left - a.left)
  cred.sort((a, b) => b.left - a.left)
  let i = 0
  let j = 0
  while (i < debt.length && j < cred.length) {
    const d = debt[i]!
    const c = cred[j]!
    const amount = Math.min(d.left, c.left)
    // rounding can leave a rupiah or two; not worth a transfer
    if (amount >= 1) out.push({ from: d.id, to: c.id, amount })
    d.left -= amount
    c.left -= amount
    if (d.left < 1) i++
    if (c.left < 1) j++
  }
  return out
}

/* ---- someone joins after expenses were recorded ----
 * An expense for "everyone" (no participants) would silently pull a newcomer
 * into costs from before they joined. So on join those expenses are pinned to
 * the people who were there, and the trip asks once whether to share them with
 * the newcomer too. Pure and mutating, so the store and the server's join
 * endpoint run the same rule. */

type Splittable = ShareSource & { id: string }

/** Recorded expenses (paid activities + manual entries), as mutable references. */
function recorded(trip: Pick<Trip, 'days' | 'manual'>): Splittable[] {
  const out: Splittable[] = []
  for (const d of trip.days || []) for (const a of d.acts || []) if (a.cost > 0 && a.paid) out.push(a)
  for (const m of trip.manual || []) out.push(m)
  return out
}

/** Call right after `newIds` were added to trip.members. */
export function freezeForJoin(trip: Pick<Trip, 'days' | 'manual' | 'members' | 'joinReview'>, newIds: string[]): void {
  const before = trip.members.map((m) => m.id).filter((id) => !newIds.includes(id))
  if (!before.length || !newIds.length) return
  const frozen: string[] = []
  for (const x of recorded(trip)) {
    // custom amounts and "bagi nanti" already name their people (or will)
    if (x.participants || x.shares?.some((s) => s.amount > 0) || x.splitLater) continue
    x.participants = [...before]
    frozen.push(x.id)
  }
  const open = trip.joinReview
  if (!frozen.length && !open) return
  // one open question at a time: later joiners are added to it
  trip.joinReview = {
    members: [...new Set([...(open?.members || []), ...newIds])],
    expenses: [...new Set([...(open?.expenses || []), ...frozen])],
    at: open?.at || new Date().toISOString(),
  }
}

/** Answer the question: `include` are the expense ids to share with the newcomers. */
export function resolveJoinReview(trip: Pick<Trip, 'days' | 'manual' | 'members' | 'joinReview'>, include: string[]): void {
  const r = trip.joinReview
  if (!r) return
  const all = trip.members.map((m) => m.id)
  const joiners = r.members.filter((id) => all.includes(id))
  const take = new Set(include.filter((id) => r.expenses.includes(id)))
  for (const x of recorded(trip)) {
    // edited into a custom split meanwhile: that choice wins
    if (!take.has(x.id) || x.shares?.some((s) => s.amount > 0)) continue
    const set = new Set([...(x.participants || all), ...joiners])
    x.participants = all.every((id) => set.has(id)) ? undefined : all.filter((id) => set.has(id))
  }
  trip.joinReview = undefined
}

/** Drop a member who left from the open question; close it when nobody is left. */
export function pruneJoinReview(trip: Pick<Trip, 'members' | 'joinReview'>): void {
  const r = trip.joinReview
  if (!r) return
  const members = r.members.filter((id) => trip.members.some((m) => m.id === id))
  trip.joinReview = members.length ? { ...r, members } : undefined
}

/** The open question as the UI shows it: who joined, which expenses still exist. */
export function joinReviewOf(trip: Trip): { members: Member[]; lines: SplitLine[]; total: number } | null {
  const r = trip.joinReview
  if (!r) return null
  const members = trip.members.filter((m) => r.members.includes(m.id))
  const ids = new Set(r.expenses)
  const lines = splitLines(trip).filter((l) => ids.has(l.id))
  if (!members.length || !lines.length) return null
  return { members, lines, total: lines.reduce((n, l) => n + l.amount, 0) }
}

export function newSettlement(t: Transfer): Omit<Settlement, 'id'> {
  return { from: t.from, to: t.to, amount: t.amount, at: new Date().toISOString() }
}
