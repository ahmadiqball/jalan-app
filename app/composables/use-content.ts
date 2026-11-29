import type { ContentDoc } from '~/types/content'

/** App content (packing recs), fetched from the server (SSR-friendly). */
export function useContent() {
  const { data, refresh } = useFetch<ContentDoc>('/api/content', {
    key: 'app-content',
    default: () => ({ recs: [] }),
  })
  const recs = computed(() => data.value?.recs ?? [])
  // A component that mounts while the page is still hydrating gets the empty
  // default and no request (nothing for it was in the SSR payload), so the
  // starter list and buy links silently vanished on some direct loads. Fetch
  // once the app is ready if the catalog still isn't there.
  if (import.meta.client) onNuxtReady(() => { if (!data.value?.recs?.length) refresh() })

  async function save(doc: ContentDoc): Promise<void> {
    const { apiFetch } = useApi()
    const res = await apiFetch<ContentDoc>('/api/content', { method: 'PUT', body: doc })
    data.value = res
  }

  return { recs, content: data, refresh, save }
}
