import type { SupabaseClient } from '@supabase/supabase-js'
import { NO_EMAIL, type ConsentSource, type EmailPrefs } from '../../../shared/utils/legal'
import type { EmailPrefsRepository } from '../types'

/** Newsletter and promo choices (0015). Service-role; actor-scoped in routes. */
export class SupabaseEmailPrefsRepository implements EmailPrefsRepository {
  constructor(private readonly sb: SupabaseClient) {}

  async get(userId: string): Promise<EmailPrefs> {
    const { data, error } = await this.sb.from('email_preferences').select('newsletter,promos').eq('user_id', userId).maybeSingle()
    if (error) throw error
    return data ? { newsletter: !!data.newsletter, promos: !!data.promos } : { ...NO_EMAIL }
  }

  async set(userId: string, patch: Partial<EmailPrefs>, source: ConsentSource, policyVersion: string): Promise<EmailPrefs> {
    const { data, error } = await this.sb.rpc('set_email_prefs', {
      p_user: userId,
      p_newsletter: patch.newsletter ?? null,
      p_promos: patch.promos ?? null,
      p_source: source,
      p_version: policyVersion,
    })
    if (error) throw error
    const r = data as { newsletter: boolean; promos: boolean }
    return { newsletter: !!r.newsletter, promos: !!r.promos }
  }

  async userIdByEmail(email: string): Promise<string | null> {
    const { data, error } = await this.sb.rpc('user_id_by_email', { p_email: email })
    if (error) throw error
    return (data as string | null) || null
  }
}
