import type { Trip } from '~/types/domain'
import { NO_PLAN } from '#shared/utils/plans'
import { merge3 } from '#shared/utils/merge'
import { welcomeOnce } from '~/utils/welcome'
import type { MeResponse } from '~/composables/use-subscription'

const ACCOUNT_LOAD_LIMIT_MS = 10000
/** how often an open, visible tab picks up other members' changes */
const REFRESH_EVERY_MS = 60_000

type ServerTrip = Trip & { _v?: number; _shareId?: string }
/** what the store keeps of a server trip (same fields replaceAll strips) */
function stripMeta(r: ServerTrip): Trip {
  const { _v, _shareId, ...rest } = r
  return rest as Trip
}

/**
 * Cloud sync (client-only):
 *  - restores the Supabase session and pulls the user's trips on sign-in
 *  - mirrors local trip changes to the server (debounced diff: PUT changed,
 *    DELETE removed), with an offline queue flushed on reconnect
 *  - picks up other members' changes when the tab is focused and every minute
 * A snapshot + `applyingRemote` guard prevents pull→watch→push loops.
 *
 * Several members edit the same trip, so saves are versioned: each PUT says
 * which version it was edited from, and the server answers 409 with the newer
 * trip when someone else saved first. The snapshot (last synced copy) is the
 * common base for a three-way merge, so both people's edits survive.
 *
 * Offline: the app opens with the trips this device already has (they persist
 * in localStorage) instead of failing the account load, and edits queue until
 * the connection is back. The snapshot and versions persist per account too,
 * so edits made offline, even across a reload, still merge with what changed
 * on the server meanwhile.
 */
export default defineNuxtPlugin(() => {
  const client = useSupabaseClient()
  if (!client) return

  const session = useSessionStore()
  const trips = useTripsStore()
  const { apiFetch } = useApi()
  const subscription = useSubscription()
  const { flash } = useToast()

  const snapshot = new Map<string, string>() // id -> JSON of last-synced trip
  const versions = new Map<string, number>() // id -> server version of that snapshot
  const pushQueue = new Set<string>()
  const delQueue = new Set<string>()
  let applyingRemote = false
  let timer: ReturnType<typeof setTimeout> | undefined
  let loaded = false

  const json = (t: Trip) => JSON.stringify(t)
  /** the server no longer accepts this device's login (expired, or signed out elsewhere) */
  let authRejected = false
  const isAuthError = (e: unknown) => (e as { statusCode?: number })?.statusCode === 401
  function noteAuth(e: unknown) { if (isAuthError(e)) authRejected = true }
  const isOffline = () => typeof navigator !== 'undefined' && navigator.onLine === false

  /* ---- the sync base survives reloads, per account ---- */
  const baseKey = () => 'kelana-sync-base:' + (session.email || '').toLowerCase()
  let baseRestored = false
  function saveBase() {
    if (!session.email) return
    try { localStorage.setItem(baseKey(), JSON.stringify({ snap: [...snapshot], ver: [...versions] })) } catch { /* full or blocked: merge falls back to ours */ }
  }
  function restoreBase() {
    if (baseRestored || !session.email) return
    baseRestored = true
    try {
      const raw = localStorage.getItem(baseKey())
      if (!raw) return
      const b = JSON.parse(raw) as { snap?: [string, string][]; ver?: [string, number][] }
      for (const [id, j] of b.snap || []) if (!snapshot.has(id)) snapshot.set(id, j)
      for (const [id, v] of b.ver || []) if (!versions.has(id)) versions.set(id, v)
    } catch { /* unreadable: start without a base */ }
  }
  function forgetBase() {
    try { if (session.email) localStorage.removeItem(baseKey()) } catch { /* ignore */ }
    baseRestored = false
  }

  // pull/refresh and flush both rewrite snapshots; never let them interleave
  let chain: Promise<unknown> = Promise.resolve()
  function serial<T>(fn: () => Promise<T>): Promise<T> {
    const run = chain.then(fn, fn)
    chain = run.catch(() => {})
    return run
  }

  function remember(r: ServerTrip) {
    snapshot.set(r.id, json(stripMeta(r)))
    if (typeof r._v === 'number') versions.set(r.id, r._v)
  }

  /** our unsynced edits on top of the server's newer copy */
  function mergeLocal(local: Trip, remote: Trip): Trip {
    const base = snapshot.get(local.id)
    return base ? merge3<Trip>(JSON.parse(base), structuredClone(toRaw(local)), remote) : local
  }

  /** First load. With a sync base from an earlier session (edits that never
   *  reached the server, e.g. made offline), merge like refresh does; without
   *  one (or with `replace`), the server copy replaces what this device had. */
  const pull = (replace = false) => serial(async () => {
    try {
      const rows = await apiFetch<ServerTrip[]>('/api/trips')
      if (snapshot.size && !replace) {
        await applyRemote(rows)
      } else {
        applyingRemote = true
        try {
          trips.replaceAll(rows)
          await nextTick()
          snapshot.clear()
          versions.clear()
          // snapshot only real user trips — templates are not synced as trips
          for (const r of rows) remember(r)
        } finally { applyingRemote = false }
      }
      saveBase()
      loaded = true
      schedule()
      return true
    } catch (e) {
      noteAuth(e)
      return false
    }
  })

  /** Take the server's trips, keeping edits not pushed yet (merged by the base). */
  async function applyRemote(rows: ServerTrip[]) {
    const remoteIds = new Set(rows.map((r) => r.id))
    const next: Trip[] = rows.map((r) => {
      const local = trips.byId(r.id)
      const remote = stripMeta(r)
      if (local && snapshot.has(r.id) && json(local) !== snapshot.get(r.id)) return mergeLocal(local, remote)
      return remote
    })
    // keep trips created here and not pushed yet; ones deleted elsewhere go
    for (const t of trips.userTrips) if (!remoteIds.has(t.id) && !snapshot.has(t.id)) next.push(t)
    applyingRemote = true
    try {
      trips.replaceAll(next)
      await nextTick()
      for (const id of [...snapshot.keys()]) if (!remoteIds.has(id)) { snapshot.delete(id); versions.delete(id) }
      for (const r of rows) remember(r)
    } finally {
      applyingRemote = false
    }
  }

  /** Later loads: take other members' changes, keeping edits not pushed yet. */
  const refresh = () => serial(async () => {
    if (!session.authed || !loaded || isOffline()) return
    if (!synced) return void loadAccount() // opened offline: do the first real load now
    let rows: ServerTrip[]
    try { rows = await apiFetch<ServerTrip[]>('/api/trips') } catch (e) { if (isAuthError(e)) void sessionExpired(); return }
    await applyRemote(rows)
    saveBase()
    schedule() // merged trips now differ from the snapshot and get pushed
  })

  /** A trip the server saved for us outside a PUT (a view-only member's
   *  answer to "Kamu ikut?"): take it, keeping edits not pushed yet. */
  const adoptSaved = (r: ServerTrip) => serial(async () => {
    const local = trips.byId(r.id)
    const remote = stripMeta(r)
    const next = local && snapshot.has(r.id) && json(local) !== snapshot.get(r.id) ? mergeLocal(local, remote) : remote
    applyingRemote = true
    try {
      trips.patchTrip(r.id, () => next)
      await nextTick()
      remember(r)
    } finally { applyingRemote = false }
    saveBase()
  })

  const flush = () => serial(flushNow)
  async function flushNow() {
    if (!session.authed || (!pushQueue.size && !delQueue.size)) return
    if (isOffline() || !synced) return

    for (const id of [...pushQueue]) {
      // a conflict merges and retries; a few rounds settle even a busy trip
      for (let attempt = 0; attempt < 3; attempt++) {
        const t = trips.byId(id)
        if (!t) { pushQueue.delete(id); break }
        const sent = json(t)
        try {
          const saved = await apiFetch<ServerTrip>(`/api/trips/${id}`, { method: 'PUT', body: { ...toRaw(t), _v: versions.get(id) } })
          // edits made while the request was in flight stay unsynced (snapshot = what was sent)
          snapshot.set(id, sent)
          if (typeof saved?._v === 'number') versions.set(id, saved._v)
          pushQueue.delete(id)
          break
        } catch (e) {
          const err = e as { statusCode?: number; data?: { message?: string; data?: ServerTrip } }
          if (err.statusCode === 409 && err.data?.data) {
            // someone saved first: fold our edits into their version and try again
            const remote = err.data.data
            const merged = mergeLocal(t, stripMeta(remote))
            applyingRemote = true
            trips.patchTrip(id, () => merged)
            await nextTick()
            applyingRemote = false
            remember(remote)
            continue
          }
          if (err.statusCode === 401) { void sessionExpired(); return }
          // the plan rejected it, so retrying can't help: restore what the server has
          if (err.statusCode === 402) {
            pushQueue.delete(id)
            flash(err.data?.message || 'Perubahan melebihi batas paket')
            refreshMe()
            void pull(true) // queued: runs after this flush; drops the rejected edit
          }
          break // other errors: keep queued for the next flush
        }
      }
    }
    for (const id of [...delQueue]) {
      try {
        await apiFetch(`/api/trips/${id}`, { method: 'DELETE' })
        snapshot.delete(id)
        versions.delete(id)
        delQueue.delete(id)
      } catch { /* keep queued */ }
    }
    saveBase()
  }

  function schedule() {
    if (!session.authed || !loaded) return
    const ids = new Set(trips.userTrips.map((t) => t.id))
    for (const t of trips.userTrips) {
      // templates live in global content, never as user trips; skip them.
      // only push trips this user may edit — a viewer's local edits stay local
      if (snapshot.get(t.id) !== json(t) && tripRole(t, session.email) !== 'viewer' && !subscription.isLocked(t.id)) pushQueue.add(t.id)
    }
    for (const id of snapshot.keys()) {
      if (!ids.has(id)) delQueue.add(id)
    }
    clearTimeout(timer)
    timer = setTimeout(flush, 700)
  }

  watch(
    () => trips.trips,
    () => { if (!applyingRemote) schedule() },
    { deep: true },
  )

  const isAdmin = useState<boolean>('me-admin', () => false)
  const accountReady = useState<boolean>('account-ready', () => false)
  async function refreshMe() {
    try {
      const me = await apiFetch<MeResponse>('/api/me')
      isAdmin.value = me.isAdmin
      subscription.apply(me)
      return true
    } catch (e) {
      noteAuth(e)
      isAdmin.value = false
      return false
    }
  }

  /** First load after sign-in. Online, the app can't be used safely without
   *  this data, so a failure is an error page. Offline, it opens with what this
   *  device has and loads for real once the connection is back. */
  let synced = false // a pull has succeeded this session
  async function loadAccount(retried = false) {
    authRejected = false
    restoreBase()
    if (isOffline()) {
      loaded = true // edits queue up and merge on reconnect
      accountReady.value = true
      return
    }
    const data = Promise.all([pull(), refreshMe()]).then((r) => r.every(Boolean))
    const limit = new Promise<boolean>((r) => setTimeout(() => r(false), ACCOUNT_LOAD_LIMIT_MS))
    if (await Promise.race([data, limit])) {
      synced = true
      accountReady.value = true
      flush()
    }
    // the login is no longer valid: renew it once, otherwise sign out and ask to sign in again
    else if (authRejected) { if (await sessionExpired(retried)) void loadAccount(true) }
    // the connection dropped while loading: same as opening offline
    else if (isOffline()) { loaded = true; accountReady.value = true }
    // a later sign-in event (e.g. returning to the tab) must not break a working page
    else if (!accountReady.value) showError(createError({ statusCode: 500, statusMessage: 'Akun gagal dimuat', fatal: true }))
  }

  const router = useRouter()
  const localePath = useLocalePath()
  // Did this page load carry a sign-in back from Google / an email link? If Supabase
  // rejects our return address it lands people on its default (the landing page),
  // so a fresh sign-in arriving on `/` still goes on to Beranda.
  let arrivedSigningIn = typeof window !== 'undefined' && /[#&?](access_token|code)=/.test(window.location.href)
  // navigating while the app's first navigation is still running gets overridden by it
  // router.push, not navigateTo: this runs in Supabase's callback, outside Nuxt's context
  const forward = (path: string) => router.isReady().then(() => router.push(localePath(path))).catch(() => {})

  /** this device is signed out: drop the account's data from memory */
  function clearAccount() {
    session.signOut()
    accountReady.value = false
    isAdmin.value = false
    subscription.apply({ subscription: NO_PLAN, lockedTripIds: [] })
    applyingRemote = true
    trips.replaceAll([])
    snapshot.clear()
    versions.clear()
    loaded = false
    synced = false
    applyingRemote = false
  }

  /** A 401: try to renew the session once. If that fails, sign this device
   *  out (the same cleanup as signing out) and go to the sign-in page, coming
   *  back here afterwards. Returns true when the session was renewed and
   *  loading can be retried. */
  let expiring: Promise<boolean> | null = null
  function sessionExpired(noRetry = false): Promise<boolean> {
    if (expiring) return expiring
    expiring = (async () => {
      const within = <T,>(p: Promise<T>, ms: number) => Promise.race([p, new Promise<null>((r) => setTimeout(() => r(null), ms))])
      if (!noRetry) {
        try {
          const res = await within(client!.auth.refreshSession(), 6000)
          if (res && !res.error && res.data.session) return true
        } catch { /* fall through to sign out */ }
      }
      const here = router.currentRoute.value.fullPath.replace(/^\/en(?=\/|$)/, '')
      await within(client!.auth.signOut({ scope: 'local' }).catch(() => null), 4000)
      // signing out needs the auth server; if it couldn't be reached, drop this device's login ourselves
      if (session.authed) {
        try { for (const k of Object.keys(localStorage)) if (/^sb-.*-auth-token$/.test(k)) localStorage.removeItem(k) } catch { /* blocked */ }
        clearAccount()
      }
      flash('Sesi kamu sudah berakhir. Silakan masuk lagi.')
      if (!/^\/masuk/.test(here)) await router.push(localePath('/masuk') + '?next=' + encodeURIComponent(here)).catch(() => {})
      return false
    })().finally(() => { expiring = null })
    return expiring
  }

  client.auth.onAuthStateChange((eventName, s) => {
    if (s?.user) {
      session.setUser({
        id: s.user.id,
        email: s.user.email || undefined,
        name: (s.user.user_metadata?.name as string) || s.user.email?.split('@')[0] || 'Kamu',
      })
      if (eventName === 'SIGNED_IN' || eventName === 'INITIAL_SESSION') {
        loadAccount()
      }
      // Auth resolves asynchronously (e.g. after the OAuth redirect lands on a
      // page). If we're still on the login screen once signed in, forward on —
      // the route middleware only runs on navigation, so it can't do this.
      const cur = router.currentRoute.value
      const here = cur.path.replace(/^\/en(?=\/|$)/, '') || '/'
      const pending = sessionStorage.getItem('post-login-next')
      const fresh = arrivedSigningIn
      arrivedSigningIn = false
      // A brand-new account lands on the Panduan once (with a welcome note), not Beranda.
      // Only when nothing else was asked for: an invite link or ?next wins.
      const home = () => (welcomeOnce(s.user.id, s.user.created_at, localStorage) ? '/panduan?welcome=1' : '/beranda')
      if (pending) {
        sessionStorage.removeItem('post-login-next')
        // Google always returns to /beranda; '/beranda' is just the default, not a request
        forward(pending.replace(/^\/en(?=\/|$)/, '') === '/beranda' ? home() : pending)
      } else if (here === '/masuk') {
        const q = typeof cur.query.next === 'string' ? cur.query.next.replace(/^\/en(?=\/|$)/, '') : ''
        forward(q.startsWith('/') && q !== '/beranda' ? q : home())
      } else if (fresh && (here === '/' || here === '/beranda')) {
        forward(home())
      }
    } else if (eventName === 'SIGNED_OUT' || eventName === 'INITIAL_SESSION') {
      // INITIAL_SESSION without a user: a stale persisted `authed` has no real session
      if (eventName === 'SIGNED_OUT') forgetBase()
      clearAccount()
    }
  })

  if (typeof window !== 'undefined') {
    window.addEventListener('online', () => { if (synced) flush(); refresh() })
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refresh() })
    setInterval(() => { if (document.visibilityState === 'visible') refresh() }, REFRESH_EVERY_MS)
  }
  return { provide: { adoptSaved } }
})
