type ApiOpts = { method?: string; body?: unknown; headers?: Record<string, string> }

/** $fetch wrapper that attaches the Supabase bearer token. */
export function useApi() {
  const client = useSupabaseClient()

  async function authHeader(): Promise<Record<string, string>> {
    if (!client) return {}
    const { data } = await client.auth.getSession()
    const token = data.session?.access_token
    return token ? { Authorization: `Bearer ${token}` } : {}
  }

  async function apiFetch<T>(path: string, opts: ApiOpts = {}): Promise<T> {
    const headers = { ...(opts.headers || {}), ...(await authHeader()) }
    // plain fetcher: Nitro's typed-route inference on a dynamic path blows the type checker's stack
    const fetcher = $fetch as unknown as (url: string, o: object) => Promise<T>
    return fetcher(path, { ...opts, headers })
  }

  return { apiFetch }
}
