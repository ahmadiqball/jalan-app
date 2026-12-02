/** Auth facade over Supabase Auth, so the UI doesn't touch the client directly. */
export function useAuth() {
  const session = useSessionStore()
  const client = useSupabaseClient()

  type Result = { ok: boolean; error?: string }

  async function signOut() {
    await client?.auth.signOut()
    session.signOut()
  }

  /** `next` survives the OAuth round trip, which always lands on /beranda. */
  async function signInGoogle(next?: string): Promise<Result> {
    if (!client) return { ok: false, error: 'Auth belum siap' }
    if (next) sessionStorage.setItem('post-login-next', next)
    const redirectTo = `${window.location.origin}/beranda`
    const { error } = await client.auth.signInWithOAuth({ provider: 'google', options: { redirectTo } })
    if (error) return { ok: false, error: error.message }
    return { ok: true } // browser redirects to Google; session resolves on return
  }

  /** Email + password: a second way into an account made with Google (after
   *  the user set a password on /akun), or an account the team created.
   *  Accounts are only created with Google, so there's no sign-up here. */
  async function signInPassword(email: string, password: string): Promise<Result> {
    if (!client) return { ok: false, error: 'Auth belum siap' }
    const { error } = await client.auth.signInWithPassword({ email: email.trim(), password })
    if (!error) return { ok: true } // onAuthStateChange takes it from here
    if (/invalid login credentials/i.test(error.message)) return { ok: false, error: 'invalid' }
    if (/email not confirmed/i.test(error.message)) return { ok: false, error: 'unconfirmed' }
    return { ok: false, error: error.message }
  }

  /** How the signed-in user can sign in: Google and/or a password. */
  async function signInMethods(): Promise<{ google: boolean; password: boolean; email: string }> {
    if (!client) return { google: false, password: false, email: '' }
    const { data } = await client.auth.getUser()
    const u = data.user
    const providers = new Set([...(u?.identities || []).map((i) => i.provider), ...((u?.app_metadata?.providers as string[]) || [])])
    // Supabase doesn't expose whether an OAuth account has a password, so /akun records it
    const password = providers.has('email') || u?.user_metadata?.has_password === true
    return { google: providers.has('google'), password, email: u?.email || '' }
  }

  /** Add or change the password. Errors come back as short codes the page explains. */
  async function setPassword(password: string): Promise<Result> {
    if (!client) return { ok: false, error: 'Auth belum siap' }
    const { error } = await client.auth.updateUser({ password, data: { has_password: true } })
    if (!error) return { ok: true }
    const m = error.message.toLowerCase()
    if (m.includes('reauthenticat') || m.includes('recent') || (error as { code?: string }).code === 'reauthentication_needed') return { ok: false, error: 'reauth' }
    if (m.includes('different from the old')) return { ok: false, error: 'same' }
    if (m.includes('weak') || m.includes('at least')) return { ok: false, error: 'weak' }
    return { ok: false, error: error.message }
  }

  return { signInGoogle, signInPassword, signInMethods, setPassword, signOut }
}
