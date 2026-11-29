import type { Trip } from '~/types/domain'
import { localizeRoute } from '~/utils/route-i18n'

/**
 * Public Rute Kelana routes, fetched from the templates table (SSR-friendly).
 *
 * No `default` on purpose: during hydration Nuxt treats any non-null data as
 * "already filled from the server payload" and skips the request. With
 * `default: () => []`, a component inside <ClientOnly> (the home page's
 * "Mulai dari Rute Kelana") never fetched on a full reload and stayed empty.
 * `templates` below already falls back to [].
 *
 * Routes come back in the visitor's language: on /en the team's English copy
 * replaces the Indonesian (utils/route-i18n), so every list, card and story
 * page reads one language.
 */
export function useTemplatesList() {
  const { data, refresh } = useFetch<Trip[]>('/api/templates', {
    key: 'templates-list',
    getCachedData: payloadCache,
  })
  const { locale } = useI18n()
  const templates = computed(() => (data.value ?? []).map((t) => localizeRoute(t, locale.value)))
  return { templates, refresh }
}
