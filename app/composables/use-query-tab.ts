/**
 * The open tab, kept in the URL query (`?tab=english`) so a refresh, Back, or a
 * shared link lands on the same tab. The default tab leaves the query clean, and
 * an unknown value falls back to it. Uses replace, so switching tabs doesn't
 * pile up history entries.
 */
export function useQueryTab<T extends string>(keys: readonly T[], fallback: T, param = 'tab') {
  const route = useRoute()
  const router = useRouter()
  return computed<T>({
    get: () => {
      const v = route.query[param]
      return typeof v === 'string' && (keys as readonly string[]).includes(v) ? (v as T) : fallback
    },
    set: (v) => { router.replace({ query: { ...route.query, [param]: v === fallback ? undefined : v } }) },
  })
}
