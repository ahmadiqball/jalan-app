import { defineStore } from 'pinia'
import type { Activity, Budget, ManualExpense, Member, PackItem, Ride, Settlement, Trip, Vehicle } from '~/types/domain'
import { moveDayIn, removeDayIn } from '~/utils/day-order'
import { applyAnswer, pinOnPaid, type Answer, type AnswerEffect } from '#shared/utils/presence'
import { CATEGORIES } from '~/types/domain'
import { buildDays } from '~/utils/derive'
import { addDays, shortDate, longDate, rangeLabel } from '~/utils/format'
import { clonePlain } from '~/utils/clone-plain'
import { clientPersist } from '~/utils/persist'
import { freezeForJoin, pruneJoinReview, resolveJoinReview } from '#shared/utils/split'
import { groupRecs, toggleBuy, togglePacked } from '~/utils/packing'
import type { PackRecItem } from '~/types/content'

/**
 * Domain store. Every trip edit goes through `patchTrip(id, fn)` which
 * deep-clones the trip, applies `fn`, and replaces it — immutable updates.
 * Persisted to localStorage.
 */
export const useTripsStore = defineStore(
  'trips',
  () => {
    const trips = ref<Trip[]>([])
    const seq = ref(100)

    const byId = (id: string) => trips.value.find((t) => t.id === id)
    const liveTrip = computed(() => trips.value.find((t) => t.status === 'live'))
    /** real user trips (templates are edited in-store but never shown/synced as trips) */
    const userTrips = computed(() => trips.value.filter((t) => t.status !== 'template'))
    const templateTrips = computed(() => trips.value.filter((t) => t.status === 'template'))

    /** A new id for a trip or anything inside one. Random, not a counter: the
     *  old per-browser counter started at 100 on every device, so a new user's
     *  first trip came out as "t101" and collided with someone else's trip
     *  (the save was refused, or overwrote a trip they could edit), and two
     *  members adding expenses at once got the same "m…" id. */
    function nextId(prefix = ''): string {
      seq.value += 1 // kept for persisted state; no longer part of the id
      const bytes = new Uint8Array(8)
      crypto.getRandomValues(bytes)
      return prefix + Array.from(bytes, (b) => (b % 36).toString(36)).join('') + seq.value.toString(36).slice(-2)
    }

    /** immutable single-trip mutation. The result is unwrapped too, so an edit
     *  built from store objects can't leave a proxy that breaks the next clone. */
    function patchTrip(id: string, fn: (t: Trip) => Trip): void {
      trips.value = trips.value.map((t) =>
        t.id === id ? clonePlain(fn(clonePlain(t))) : t,
      )
    }

    /* ---- activity ---- */
    function setActivityField<K extends keyof Activity>(tripId: string, actId: string, field: K, value: Activity[K]) {
      patchTrip(tripId, (t) => {
        t.days.forEach((d, i) => d.acts.forEach((a) => {
          if (a.id !== actId) return
          // paid: its split stops following who's coming that day
          if (field === 'paid' && value && !a.paid) pinOnPaid(t, i, actId)
          a[field] = value
        }))
        return t
      })
    }
    function addActivity(tripId: string, dayIdx: number, a: Omit<Activity, 'id'>): string {
      const id = 'a' + nextId()
      patchTrip(tripId, (t) => {
        t.days[dayIdx]?.acts.push({ ...a, id })
        return t
      })
      return id
    }
    function deleteActivity(tripId: string, actId: string) {
      patchTrip(tripId, (t) => {
        t.days.forEach((d) => (d.acts = d.acts.filter((a) => a.id !== actId)))
        return t
      })
    }
    function setDayTitle(tripId: string, dayIdx: number, title: string) {
      patchTrip(tripId, (t) => { const d = t.days[dayIdx]; if (d) d.title = title; return t })
    }
    /** Rute Kelana: the day's story paragraph */
    function setDayStory(tripId: string, dayIdx: number, story: string) {
      patchTrip(tripId, (t) => { const d = t.days[dayIdx]; if (d) d.story = story; return t })
    }
    /** Re-derive every day's date label from the start date (or "Hari N"
     *  without one) and the trip's date range, so they match the day count. */
    function relabelDays(t: Trip) {
      t.days.forEach((d, i) => {
        if (t.startIso) {
          const iso = addDays(t.startIso, i)
          d.date = shortDate(iso)
          d.long = longDate(iso)
        } else if (!d.date || /^Hari \d+$/.test(d.date)) {
          d.date = 'Hari ' + (i + 1)
          d.long = 'Hari ' + (i + 1)
        }
      })
      if (t.startIso) t.dates = rangeLabel(t.startIso, t.days.length)
    }
    /** Append a blank day after the last one; returns its index. */
    function addDay(tripId: string): number {
      let idx = 0
      patchTrip(tripId, (t) => {
        t.days.push({ date: '', long: '', title: '', outfit: '', acts: [] })
        relabelDays(t)
        idx = t.days.length - 1
        return t
      })
      return idx
    }
    /** Remove a day (and its activities), keeping at least one; outfit sets and
     *  manual expenses that point at later days follow them (utils/day-order). */
    function removeDay(tripId: string, dayIdx: number) {
      patchTrip(tripId, (t) => {
        removeDayIn(t, dayIdx)
        relabelDays(t)
        return t
      })
    }
    /** Move a day's plan to another date; the days in between shift by one. */
    function moveDay(tripId: string, from: number, to: number) {
      patchTrip(tripId, (t) => {
        moveDayIn(t, from, to)
        relabelDays(t)
        return t
      })
    }

    /* ---- budget ---- */
    // The category table shows the 5 default categories when a budget has no
    // allocations yet (phantom rows). The moment the user allocates or adds a
    // category those phantoms would vanish — so materialize them first, keeping
    // every visible category on the list.
    function ensureCats(b: Budget) {
      if (Object.keys(b.alloc).length === 0) for (const c of CATEGORIES) b.alloc[c] = 0
    }
    /** Switch the active budget version; a live trip keeps the one it left with. */
    function setActiveBudget(tripId: string, budgetId: string) {
      patchTrip(tripId, (t) => { if (t.status !== 'live') t.activeBudget = budgetId; return t })
    }
    function setAlloc(tripId: string, cat: string, amount: number) {
      patchTrip(tripId, (t) => {
        const b = t.budgets.find((x) => x.id === t.activeBudget) || t.budgets[0]
        if (b) { ensureCats(b); b.alloc[cat] = amount }
        return t
      })
    }
    /** Add a category to the active version. Refuses an empty name or one the
     *  version already has (case-insensitive), so an existing allocation is never
     *  overwritten by accident. */
    function addCategory(tripId: string, name: string, amount: number, icon?: string): 'ok' | 'empty' | 'exists' {
      const clean = name.trim()
      if (!clean) return 'empty'
      const trip = trips.value.find((x) => x.id === tripId)
      const cur = trip && (trip.budgets.find((x) => x.id === trip.activeBudget) || trip.budgets[0])
      const taken = Object.keys(cur?.alloc || {}).length ? Object.keys(cur!.alloc) : [...CATEGORIES]
      if (taken.some((c) => c.toLowerCase() === clean.toLowerCase())) return 'exists'
      patchTrip(tripId, (t) => {
        const b = t.budgets.find((x) => x.id === t.activeBudget) || t.budgets[0]
        if (b) { ensureCats(b); b.alloc[clean] = amount }
        if (icon) { (t.catIcons ||= {})[clean] = icon }
        return t
      })
      return 'ok'
    }
    function setCatIcon(tripId: string, name: string, icon: string) {
      patchTrip(tripId, (t) => { (t.catIcons ||= {})[name] = icon; return t })
    }
    function deleteCategory(tripId: string, name: string) {
      patchTrip(tripId, (t) => {
        const b = t.budgets.find((x) => x.id === t.activeBudget) || t.budgets[0]
        if (b) delete b.alloc[name]
        // the icon is shared by every version, so it goes only with the last one using it
        if (t.catIcons && !t.budgets.some((x) => name in (x.alloc || {}))) delete t.catIcons[name]
        return t
      })
    }
    function addBudgetVersion(tripId: string): string {
      const id = 'b' + nextId()
      patchTrip(tripId, (t) => {
        const cur = t.budgets.find((x) => x.id === t.activeBudget) || t.budgets[0]
        // "Rencana awal (salinan)", then "(salinan 2)"…, never "(salinan) (salinan)"
        const base = (cur?.name || 'Versi').replace(/ \(salinan(?: \d+)?\)$/, '')
        const names = new Set(t.budgets.map((x) => x.name))
        let name = base + ' (salinan)'
        for (let n = 2; names.has(name); n++) name = base + ' (salinan ' + n + ')'
        t.budgets.push({ id, name, note: cur?.note || '', alloc: { ...(cur?.alloc || {}) } })
        t.activeBudget = id
        return t
      })
      return id
    }

    /* ---- manual expenses ---- */
    function addManual(tripId: string, m: Omit<ManualExpense, 'id'>): string {
      const id = 'm' + nextId()
      patchTrip(tripId, (t) => { t.manual.push({ ...m, id }); return t })
      return id
    }
    function deleteManual(tripId: string, id: string) {
      patchTrip(tripId, (t) => { t.manual = t.manual.filter((m) => m.id !== id); return t })
    }
    function updateManual(tripId: string, id: string, patch: Partial<ManualExpense>) {
      patchTrip(tripId, (t) => {
        const m = t.manual.find((x) => x.id === id)
        if (m) Object.assign(m, patch)
        return t
      })
    }

    /* ---- split bill paybacks ---- */
    function addSettlement(tripId: string, s: Omit<Settlement, 'id'>): string {
      const id = 's' + nextId()
      patchTrip(tripId, (t) => { (t.settlements ||= []).push({ ...s, id }); return t })
      return id
    }
    function deleteSettlement(tripId: string, id: string) {
      patchTrip(tripId, (t) => { t.settlements = (t.settlements || []).filter((x) => x.id !== id); return t })
    }

    /* ---- packing ---- */
    /** run `fn` on one packing item, in one write */
    function patchPackItem(tripId: string, itemId: string, fn: (i: PackItem, t: Trip) => void) {
      patchTrip(tripId, (t) => {
        t.packing.forEach((g) => g.items.forEach((i) => { if (i.id === itemId) fn(i, t) }))
        return t
      })
    }
    /** `me` ticks their own copy of a personal item; shared items have one tick */
    function togglePackItem(tripId: string, itemId: string, me = '') {
      patchPackItem(tripId, itemId, (i, t) => togglePacked(i, me, t.members.map((m) => m.id)))
    }
    function toggleBuyItem(tripId: string, itemId: string, me: string) {
      patchPackItem(tripId, itemId, (i) => toggleBuy(i, me))
    }
    function setPackBringer(tripId: string, itemId: string, memberId: string | undefined) {
      patchPackItem(tripId, itemId, (i) => { i.bringer = memberId })
    }
    function removePackItem(tripId: string, itemId: string) {
      patchTrip(tripId, (t) => {
        t.packing = t.packing.map((g) => ({ ...g, items: g.items.filter((i) => i.id !== itemId) })).filter((g) => g.items.length)
        return t
      })
    }
    /** start (or top up) the list from the Kelana catalog; skips names already on it */
    function addPackFromRecs(tripId: string, recs: PackRecItem[]) {
      patchTrip(tripId, (t) => {
        const have = new Set(t.packing.flatMap((g) => g.items.map((i) => i.label.trim().toLowerCase())))
        for (const g of groupRecs(recs.filter((r) => !have.has(r.label.trim().toLowerCase())), () => 'p' + nextId())) {
          const into = t.packing.find((x) => x.name === g.name)
          if (into) into.items.push(...g.items)
          else t.packing.push(g)
        }
        return t
      })
    }
    function addPackItem(tripId: string, group: string, item: Omit<PackItem, 'id'>) {
      const id = 'p' + nextId()
      patchTrip(tripId, (t) => {
        let g = t.packing.find((x) => x.name === group)
        if (!g) { g = { name: group, items: [] }; t.packing.push(g) }
        g.items.push({ ...item, id })
        return t
      })
    }

    /* ---- outfit ---- */
    // Target sets by id, not scope: with per-person outfits several sets can
    // share one scope (e.g. two "day:0" for different people), so a scope match
    // could edit the wrong card.
    function setOutfitSlot(tripId: string, setId: string, slot: 'top' | 'bottom' | 'shoes' | 'other', value: string) {
      patchTrip(tripId, (t) => {
        const set = t.outfitSets.find((x) => x.id === setId)
        if (set) set[slot] = value
        return t
      })
    }
    function setOutfitScope(tripId: string, setId: string, scope: string) {
      patchTrip(tripId, (t) => {
        const set = t.outfitSets.find((x) => x.id === setId)
        if (set) set.scope = scope
        return t
      })
    }
    function addOutfitSet(tripId: string, scope: string, base?: { top?: string; bottom?: string; shoes?: string; other?: string }, person?: string): string {
      const id = 'o' + nextId()
      patchTrip(tripId, (t) => {
        t.outfitSets.push({ id, scope, person, top: base?.top || '', bottom: base?.bottom || '', shoes: base?.shoes || '', other: base?.other || '' })
        return t
      })
      return id
    }
    function setOutfitPerson(tripId: string, setId: string, person: string | undefined) {
      patchTrip(tripId, (t) => {
        const set = t.outfitSets.find((x) => x.id === setId)
        if (set) set.person = person
        return t
      })
    }
    function removeOutfitScope(tripId: string, scope: string) {
      patchTrip(tripId, (t) => { t.outfitSets = t.outfitSets.filter((x) => x.scope !== scope); return t })
    }
    function removeOutfit(tripId: string, setId: string) {
      patchTrip(tripId, (t) => { t.outfitSets = t.outfitSets.filter((x) => x.id !== setId); return t })
    }

    /* ---- members ---- */
    function addMember(tripId: string, m: Omit<Member, 'id'>): string {
      const id = 'u' + nextId()
      patchTrip(tripId, (t) => {
        t.members.push({ ...m, id })
        t.people = Math.max(1, t.members.length)
        // past "everyone" expenses stay with the people already there until someone decides
        freezeForJoin(t, [id])
        return t
      })
      return id
    }
    function removeMember(tripId: string, id: string) {
      patchTrip(tripId, (t) => {
        t.members = t.members.filter((m) => m.id !== id)
        t.people = Math.max(1, t.members.length)
        pruneJoinReview(t)
        // and out of every day's presence and every ride
        t.days = t.days.map((d) => ({
          ...d,
          going: d.going?.filter((x) => x !== id),
          maybe: d.maybe?.filter((x) => x !== id),
          acts: d.acts.map((a) => (a.rides ? { ...a, rides: a.rides.map((r) => ({ ...r, people: r.people.filter((x) => x !== id) })) } : a)),
        }))
        return t
      })
    }
    /** answer "share older expenses with the newcomers?": `include` = expense ids to share */
    function answerJoinReview(tripId: string, include: string[]) {
      patchTrip(tripId, (t) => { resolveJoinReview(t, include); return t })
    }
    function setInviteRole(tripId: string, role: Member['role']) {
      patchTrip(tripId, (t) => { t.inviteRole = role; return t })
    }
    function setMemberRole(tripId: string, id: string, role: Member['role']) {
      patchTrip(tripId, (t) => {
        const m = t.members.find((x) => x.id === id)
        if (m) m.role = role
        return t
      })
    }

    /** invite someone added by name: their email gives them access; they show
     *  as "menunggu" until they first open the trip */
    function setMemberEmail(tripId: string, id: string, email: string) {
      patchTrip(tripId, (t) => {
        const m = t.members.find((x) => x.id === id)
        if (m) { m.email = email.trim().toLowerCase(); m.status = 'menunggu' }
        return t
      })
    }

    function setMemberNote(tripId: string, id: string, note: string) {
      patchTrip(tripId, (t) => {
        const m = t.members.find((x) => x.id === id)
        if (m) m.note = note.trim() ? note : undefined
        return t
      })
    }

    /* ---- who's coming, which days (rules in shared/utils/presence) ---- */
    function setAnswer(tripId: string, memberId: string, answer: Answer | undefined, days: number[], note?: string): AnswerEffect {
      let effect: AnswerEffect = { acts: [], seats: 0 }
      patchTrip(tripId, (t) => { effect = applyAnswer(t, memberId, answer, days, note); return t })
      return effect
    }

    /* ---- transport ---- */
    function addVehicle(tripId: string, v: Omit<Vehicle, 'id'>): string {
      const id = 'v' + nextId()
      patchTrip(tripId, (t) => { t.vehicles = [...(t.vehicles || []), { ...v, id }]; return t })
      return id
    }
    function updateVehicle(tripId: string, id: string, patch: Partial<Omit<Vehicle, 'id'>>) {
      patchTrip(tripId, (t) => {
        t.vehicles = (t.vehicles || []).map((v) => (v.id === id ? { ...v, ...patch } : v))
        return t
      })
    }
    /** drop a vehicle and take it off every trip it was used on */
    function removeVehicle(tripId: string, id: string) {
      patchTrip(tripId, (t) => {
        t.vehicles = (t.vehicles || []).filter((v) => v.id !== id)
        t.days.forEach((d) => d.acts.forEach((a) => {
          if (a.rides) a.rides = a.rides.filter((r) => r.vehicleId !== id)
        }))
        return t
      })
    }
    function patchRides(tripId: string, actId: string, fn: (rides: Ride[]) => Ride[]) {
      patchTrip(tripId, (t) => {
        t.days.forEach((d) => d.acts.forEach((a) => {
          if (a.id !== actId) return
          const next = fn(a.rides || [])
          a.rides = next.length ? next : undefined
          if (next.length) a.noRides = undefined
        }))
        return t
      })
    }
    /** a new ride on a trip; the people in it leave any other ride on that trip */
    function addRide(tripId: string, actId: string, ride: Omit<Ride, 'id'>): string {
      const id = 'r' + nextId()
      patchRides(tripId, actId, (rides) => [
        ...rides.map((r) => ({ ...r, people: r.people.filter((p) => !ride.people.includes(p)) })),
        { ...ride, id },
      ])
      return id
    }
    /** seat members in a ride (taking them out of the others on the same trip) */
    function seatInRide(tripId: string, actId: string, rideId: string, people: string[]) {
      patchRides(tripId, actId, (rides) => rides.map((r) =>
        r.id === rideId
          ? { ...r, people: [...r.people, ...people.filter((p) => !r.people.includes(p))] }
          : { ...r, people: r.people.filter((p) => !people.includes(p)) },
      ))
    }
    function unseat(tripId: string, actId: string, rideId: string, memberId: string) {
      patchRides(tripId, actId, (rides) => rides.map((r) => (r.id === rideId ? { ...r, people: r.people.filter((p) => p !== memberId) } : r)))
    }
    function updateRide(tripId: string, actId: string, rideId: string, patch: Partial<Omit<Ride, 'id'>>) {
      patchRides(tripId, actId, (rides) => rides.map((r) => (r.id === rideId ? { ...r, ...patch } : r)))
    }
    function removeRide(tripId: string, actId: string, rideId: string) {
      patchRides(tripId, actId, (rides) => rides.filter((r) => r.id !== rideId))
    }
    /** copy another trip's rides (same vehicles and seats) onto this one */
    function copyRides(tripId: string, actId: string, from: Ride[]) {
      patchRides(tripId, actId, () => from.map((r) => ({ ...structuredClone(toRaw(r)), id: 'r' + nextId() })))
    }

    /* ---- trip lifecycle ---- */
    function createTrip(
      input: Partial<Trip> & {
        name: string
        startIso?: string
        len?: number
        owner?: { name: string; email: string }
        /** starter budget allocation (e.g. from a template's anggaran) */
        alloc?: Record<string, number>
        /** starter packing list (e.g. from a template's barang) */
        packingSeed?: { label: string; group: string; req?: boolean }[]
      },
    ): string {
      const id = 't' + nextId()
      const len = input.len ?? (input.days?.length || 1)
      // group the packing seed by group name
      const packing: Trip['packing'] = []
      let pseq = 0
      for (const it of input.packingSeed || []) {
        let g = packing.find((x) => x.name === it.group)
        if (!g) { g = { name: it.group, items: [] }; packing.push(g) }
        g.items.push({ id: 'p' + id + ++pseq, label: it.label, req: !!it.req, done: false })
      }
      const alloc = input.alloc || {}
      const allocTotal = Object.values(alloc).reduce((n, v) => n + v, 0)
      const trip: Trip = {
        id,
        name: input.name,
        place: input.place || 'Belum ada destinasi',
        placeId: input.placeId,
        mat: input.mat || 'pantai',
        cover: input.cover || '',
        dates: input.dates || '',
        status: input.status ?? 'draft',
        ...(input.published !== undefined ? { published: input.published } : {}),
        people: input.people ?? 2,
        plan: input.plan ?? allocTotal,
        startIso: input.startIso,
        days: input.days ?? buildDays(input.startIso || '', len),
        activeBudget: id + '-awal',
        budgets: input.budgets ?? [{ id: id + '-awal', name: 'Rencana awal', note: '', alloc }],
        outfitSets: [],
        manual: [],
        packing: input.packing ?? packing,
        members:
          input.members ??
          (input.status === 'template'
            ? []
            : [
                input.owner
                  ? { id: 'u1', name: input.owner.name, email: input.owner.email, role: 'Pemilik', status: 'aktif' }
                  : { id: 'u1', name: 'Rina Kartika', email: 'rina@kelana.id', role: 'Pemilik', status: 'aktif' },
              ]),
      }
      trips.value = [...trips.value, trip]
      return id
    }

    /* ---- templates (admin-authored trip documents) ---- */
    /** blank template trip, edited via the normal trip tabs */
    function addTemplate(): string {
      return createTrip({ name: 'Rute baru', place: '', status: 'template', len: 3, members: [], published: false })
    }
    function deleteTemplate(id: string) {
      trips.value = trips.value.filter((t) => t.id !== id)
    }
    /** load admin content templates into the store (once), as editable template trips */
    function loadTemplates(list: Trip[]) {
      const others = trips.value.filter((t) => t.status !== 'template')
      const tpls = list.map((t) => ({ ...structuredClone(toRaw(t)), status: 'template' as const }))
      trips.value = [...others, ...tpls]
    }
    /** deep-copy a template (or any trip) into a fresh user trip */
    function cloneTrip(source: Trip, opts?: { owner?: { name: string; email: string } }): string {
      const id = 't' + nextId()
      const src = structuredClone(toRaw(source))
      const budgets = src.budgets.map((b, i) => ({ ...b, id: i === 0 ? id + '-awal' : id + '-b' + i }))
      const activeBudget = budgets[0]?.id || id + '-awal'
      const days = src.days.map((d) => ({
        ...d,
        acts: d.acts.map((a) => ({ ...a, paid: false, actual: undefined, payers: undefined })), // costs become plans again
      }))
      const packing = src.packing.map((g) => ({ ...g, items: g.items.map((it) => ({ ...it, done: false })) }))
      const trip: Trip = {
        ...src,
        id,
        status: 'draft',
        published: undefined, // route-only fields, not part of a user trip
        story: undefined,
        // the English overlay is route-only: the trip is copied in the language the visitor read
        en: undefined,
        dates: '',
        startIso: undefined,
        settlements: [],
        inviteRole: undefined,
        outfitSets: [],
        manual: [],
        days,
        budgets,
        activeBudget,
        packing,
        members: [
          opts?.owner
            ? { id: 'u1', name: opts.owner.name, email: opts.owner.email, role: 'Pemilik', status: 'aktif' }
            : { id: 'u1', name: 'Rina Kartika', email: 'rina@kelana.id', role: 'Pemilik', status: 'aktif' },
        ],
      }
      trips.value = [...trips.value, trip]
      return id
    }
    function updateTrip(id: string, patch: Partial<Trip>) {
      patchTrip(id, (t) => Object.assign(t, patch))
    }
    /** Delete a trip locally. The sync plugin observes the removal
     *  and issues the server DELETE. */
    function deleteTrip(id: string) {
      trips.value = trips.value.filter((t) => t.id !== id)
    }

    /** Replace all trips (used by cloud sync on pull). Strips server meta,
     *  preserves in-store templates (they live in global content, not user trips). */
    function replaceAll(list: Trip[]) {
      const templates = trips.value.filter((t) => t.status === 'template')
      const incoming = list.map((t) => {
        const { _v, _shareId, ...rest } = t as Trip & { _v?: number; _shareId?: string }
        return rest as Trip
      })
      trips.value = [...templates, ...incoming]
    }

    return {
      trips, seq, byId, liveTrip, userTrips, templateTrips, patchTrip, nextId,
      setActivityField, addActivity, deleteActivity, setDayTitle, setDayStory, addDay, removeDay, moveDay,
      setActiveBudget, setAlloc, addCategory, deleteCategory, setCatIcon, addBudgetVersion,
      addManual, deleteManual, updateManual, addSettlement, deleteSettlement,
      togglePackItem, addPackItem, toggleBuyItem, setPackBringer, removePackItem, addPackFromRecs,
      setOutfitSlot, setOutfitScope, addOutfitSet, removeOutfitScope, removeOutfit, setOutfitPerson,
      addMember, removeMember, setMemberRole, setMemberEmail, setInviteRole, answerJoinReview, setMemberNote,
      setAnswer, addVehicle, updateVehicle, removeVehicle, addRide, seatInRide, unseat, updateRide, removeRide, copyRides,
      createTrip, updateTrip, deleteTrip, replaceAll,
      addTemplate, deleteTemplate, loadTemplates, cloneTrip,
    }
  },
  { persist: { storage: clientPersist } },
)
