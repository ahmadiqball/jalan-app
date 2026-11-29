import type { SupabaseClient } from '@supabase/supabase-js'
import type { Place, PlaceRepository } from '../types'


/** The `en` column comes with migration 0010. Before it runs, a row without
 *  English still saves; a row with English fails loudly instead of silently
 *  dropping the copy. */
const hasEn = (en: unknown) => !!en && typeof en === 'object' && Object.keys(en as object).length > 0
function enColumnMissing(error: { code?: string; message?: string }): boolean {
  return error.code === 'PGRST204' || error.code === '42703' || /\ben\b.*column|column.*\ben\b/i.test(error.message || '')
}
const EN_MIGRATION_HINT = 'Kolom English belum ada di database. Jalankan migrasi supabase/migrations/0010_guides_en.sql, lalu simpan lagi.'

const TABLE = 'places'

function mapRow(r: Record<string, unknown>): Place {
  return {
    id: r.id as string,
    destinationId: r.destination_id as string,
    name: r.name as string,
    type: (r.type as string) ?? 'aktivitas',
    area: (r.area as string) ?? undefined,
    priceText: (r.price_text as string) ?? undefined,
    tags: (r.tags as string[]) ?? [],
    shortDesc: (r.short_desc as string) ?? undefined,
    longDesc: (r.long_desc as string) ?? undefined,
    gallery: (r.gallery as string[]) ?? [],
    goodToKnow: (r.good_to_know as string[]) ?? [],
    tips: (r.tips as string[]) ?? [],
    gmapsPlaceId: (r.gmaps_place_id as string) ?? undefined,
    lat: (r.lat as number) ?? undefined,
    lng: (r.lng as number) ?? undefined,
    openHours: (r.open_hours as string) ?? undefined,
    url: (r.url as string) ?? undefined,
    badge: (r.badge as string) ?? undefined,
    featured: !!r.featured,
    sort: (r.sort as number) ?? 0,
    en: (r.en as Record<string, unknown>) ?? undefined,
  }
}
function toRow(p: Place): Record<string, unknown> {
  return {
    id: p.id,
    destination_id: p.destinationId,
    name: p.name,
    type: p.type,
    area: p.area ?? null,
    price_text: p.priceText ?? null,
    tags: p.tags ?? [],
    short_desc: p.shortDesc ?? null,
    long_desc: p.longDesc ?? null,
    gallery: p.gallery ?? [],
    good_to_know: p.goodToKnow ?? [],
    tips: p.tips ?? [],
    gmaps_place_id: p.gmapsPlaceId ?? null,
    lat: p.lat ?? null,
    lng: p.lng ?? null,
    open_hours: p.openHours ?? null,
    url: p.url ?? null,
    badge: p.badge ?? null,
    featured: !!p.featured,
    sort: p.sort ?? 0,
    updated_at: new Date().toISOString(),
    ...(p.en !== undefined ? { en: hasEn(p.en) ? p.en : null } : {}),
  }
}

/** Supabase places store (service-role; admin-gated in routes). */
export class SupabasePlaceRepository implements PlaceRepository {
  constructor(private readonly sb: SupabaseClient) {}

  async listByDestination(destinationId: string): Promise<Place[]> {
    const { data, error } = await this.sb
      .from(TABLE)
      .select('*')
      .eq('destination_id', destinationId)
      .order('sort', { ascending: true })
      .order('name', { ascending: true })
    if (error) throw error
    return (data ?? []).map(mapRow)
  }
  async getById(id: string): Promise<Place | null> {
    const { data, error } = await this.sb.from(TABLE).select('*').eq('id', id).maybeSingle()
    if (error) throw error
    return data ? mapRow(data) : null
  }
  async upsert(place: Place): Promise<Place> {
    const row = toRow(place)
    let { data, error } = await this.sb.from(TABLE).upsert(row).select('*').single()
    if (error && 'en' in row && enColumnMissing(error)) {
      // before migration 0010: English can't be stored, so say so; without English just save the rest
      if (hasEn(place.en)) throw createError({ statusCode: 409, statusMessage: EN_MIGRATION_HINT })
      const { en: _en, ...rest } = row
      ;({ data, error } = await this.sb.from(TABLE).upsert(rest).select('*').single())
    }
    if (error) throw error
    return mapRow(data)
  }
  async remove(id: string): Promise<boolean> {
    const { error, count } = await this.sb.from(TABLE).delete({ count: 'exact' }).eq('id', id)
    if (error) throw error
    return (count ?? 0) > 0
  }
}
