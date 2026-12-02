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

  /** Email + password, for accounts the team creates (e.g. a payment reviewer).
   *  There is no sign-up form: new users join with Google. */
  async function signInPassword(email: string, password: string): Promise<Result> {
    if (!client) return { ok: false, error: 'Auth belum siap' }
    const { error } = await client.auth.signInWithPassword({ email: email.trim(), password })
    if (!error) return { ok: true } // onAuthStateChange takes it from here
    if (/invalid login credentials/i.test(error.message)) return { ok: false, error: 'invalid' }
    if (/email not confirmed/i.test(error.message)) return { ok: false, error: 'unconfirmed' }
    return { ok: false, error: error.message }
  }

  return { signInGoogle, signInPassword, signOut }
}
