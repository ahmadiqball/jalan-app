import type { SupabaseClient } from '@supabase/supabase-js'
import type { Provider, ProviderItem, ProviderKind } from '../../../shared/utils/providers'
import type { ProviderRepository } from '../types'

const TABLE = 'guide_providers'
const MIGRATION_HINT = 'Tabel rental & open trip belum ada di database. Jalankan migrasi supabase/migrations/0016_guide_providers.sql, lalu simpan lagi.'

/** the table comes with migration 0016: until it runs, Kurasi works as before, just without providers */
const tableMissing = (error: { code?: string }) => error.code === 'PGRST205' || error.code === '42P01'

function mapRow(r: Record<string, unknown>): Provider {
  return {
    id: r.id as string,
    destinationId: r.destination_id as string,
    kind: r.kind as ProviderKind,
    name: r.name as string,
    photo: (r.photo as string) ?? undefined,
    whatsapp: r.whatsapp as string,
    items: (r.items as ProviderItem[]) ?? [],
    published: !!r.published,
    uploadedAt: (r.uploaded_at as string) ?? undefined,
  }
}

/** Supabase store for rental and open trip providers (service-role; admin-gated in routes). */
export class SupabaseProviderRepository implements ProviderRepository {
  constructor(private readonly sb: SupabaseClient) {}

  async listByDestination(destinationId: string): Promise<Provider[] | null> {
    const { data, error } = await this.sb
      .from(TABLE)
      .select('*')
      .eq('destination_id', destinationId)
      .order('uploaded_at', { ascending: false })
      .order('name', { ascending: true })
    if (error) {
      if (tableMissing(error)) return null
      throw error
    }
    return (data ?? []).map(mapRow)
  }
  async getById(id: string): Promise<Provider | null> {
    const { data, error } = await this.sb.from(TABLE).select('*').eq('id', id).maybeSingle()
    if (error) throw tableMissing(error) ? createError({ statusCode: 409, statusMessage: MIGRATION_HINT }) : error
    return data ? mapRow(data) : null
  }
  async upsert(p: Provider): Promise<Provider> {
    const { data, error } = await this.sb
      .from(TABLE)
      .upsert({
        id: p.id,
        destination_id: p.destinationId,
        kind: p.kind,
        name: p.name,
        photo: p.photo ?? null,
        whatsapp: p.whatsapp,
        items: p.items,
        published: p.published,
        uploaded_at: p.uploadedAt,
        updated_at: new Date().toISOString(),
      })
      .select('*')
      .single()
    if (error) throw tableMissing(error) ? createError({ statusCode: 409, statusMessage: MIGRATION_HINT }) : error
    return mapRow(data)
  }
  async remove(id: string): Promise<boolean> {
    const { error, count } = await this.sb.from(TABLE).delete({ count: 'exact' }).eq('id', id)
    if (error) throw error
    return (count ?? 0) > 0
  }
}
