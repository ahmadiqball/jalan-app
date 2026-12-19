/**
 * Promo links (`?kode=RINA10` on any page): keep the code on this device, tidy the
 * address, and after sign-in tell the server which referral code brought this person
 * (docs/promo-referral.md §6.2–6.3). localStorage is the only place the code lives,
 * so it survives sign-in and any redirect.
 */
export default defineNuxtPlugin(() => {
  const client = useSupabaseClient()
  const { apiFetch } = useApi()

  /** Save a code from the address bar and drop it from the address, without a navigation. */
  function pickUp() {
    const url = new URL(window.location.href)
    const kode = url.searchParams.get('kode')
    if (!kode) return
    storeCode(kode)
    url.searchParams.delete('kode')
    history.replaceState(history.state, '', url.pathname + url.search + url.hash)
  }
  // before any page guard can send a signed-out visitor to sign in
  pickUp()
  // links inside the app that carry a code
  useRouter().afterEach((to) => {
    if (typeof to.query.kode === 'string') setTimeout(pickUp, 0)
  })

  const attach = () => {
    const code = readStoredCode()
    if (code) apiFetch('/api/billing/promo/attach', { method: 'POST', body: { code } }).catch(() => {})
  }
  client?.auth.onAuthStateChange((event) => {
    // after Supabase finishes its own callback work
    if (event === 'SIGNED_IN') setTimeout(attach, 0)
  })
})
