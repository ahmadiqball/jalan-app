import overlay from '../data/geo-overlay.json'

/**
 * Map coordinates found for Rute Kelana stops and Kurasi places (OpenStreetMap
 * geocoding, scripts/geocode-stops.mjs), applied to public reads until they
 * are reviewed and saved into the database (scripts/apply-geo.mjs). Values
 * already in the data always win. Only the public read endpoints use this, so
 * the admin editor never saves these by accident.
 */
const GEO = overlay as unknown as { stops: Record<string, [number, number]>, places: Record<string, [number, number]> }

interface Stop { id: string, lat?: number, lng?: number }
interface WithDays { days?: { acts?: Stop[] }[] }

export function withStopCoords<T extends object>(trip: T): T {
  const t = trip as T & WithDays
  if (!Array.isArray(t.days)) return trip
  return {
    ...t,
    days: t.days.map((d) => ({
      ...d,
      acts: (d.acts || []).map((a) => {
        const at = a.lat == null ? GEO.stops[a.id] : undefined
        return at ? { ...a, lng: at[0], lat: at[1] } : a
      }),
    })),
  }
}

export function withPlaceCoords<T extends { id: string, lat?: number, lng?: number }>(place: T): T {
  const at = place.lat == null ? GEO.places[place.id] : undefined
  return at ? { ...place, lng: at[0], lat: at[1] } : place
}
