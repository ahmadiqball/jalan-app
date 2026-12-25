import type { Destination, GuideDetail, Place } from '~/types/guide'
import type { Provider } from '#shared/utils/providers'

/** Admin CRUD for the Guides catalog (token-attached via apiFetch). */
export function useGuidesAdmin() {
  const { apiFetch } = useApi()
  return {
    listDestinations: () => apiFetch<Destination[]>('/api/admin/destinations'),
    getDestination: (id: string) => apiFetch<GuideDetail>(`/api/admin/destinations/${id}`),
    saveDestination: (d: Destination) => apiFetch<Destination>(`/api/admin/destinations/${d.id}`, { method: 'PUT', body: d }),
    deleteDestination: (id: string) => apiFetch(`/api/admin/destinations/${id}`, { method: 'DELETE' }),
    savePlace: (p: Place) => apiFetch<Place>(`/api/admin/places/${p.id}`, { method: 'PUT', body: p }),
    saveProvider: (p: Provider) => apiFetch<Provider>(`/api/admin/providers/${p.id}`, { method: 'PUT', body: p }),
    deleteProvider: (id: string) => apiFetch(`/api/admin/providers/${id}`, { method: 'DELETE' }),
    deletePlace: (id: string) => apiFetch(`/api/admin/places/${id}`, { method: 'DELETE' }),
  }
}
