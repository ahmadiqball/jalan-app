/**
 * Terms, privacy and email consent (docs/legal-consent.md).
 * Bump POLICY_VERSION when the Terms or Privacy Policy change in substance:
 * the pages show it as their date, and new email consents record it.
 */
export const POLICY_VERSION = '2026-12-20'
export const CONTACT_EMAIL = 'berkelanabersamakelana@gmail.com'

/** Marketing emails people can opt in to, each on its own. Service emails need no opt-in. */
export const EMAIL_TOPICS = ['newsletter', 'promos'] as const
export type EmailTopic = (typeof EMAIL_TOPICS)[number]
export type EmailPrefs = Record<EmailTopic, boolean>

export const NO_EMAIL: EmailPrefs = { newsletter: false, promos: false }

/** Where a change came from, kept in the consent log: the Akun page, or an
 *  unsubscribe link in an email (reported by Brevo). */
export const CONSENT_SOURCES = ['akun', 'brevo'] as const
export type ConsentSource = (typeof CONSENT_SOURCES)[number]

/** A partial update from the client: only known topics, only booleans. Null when invalid or empty. */
export function parsePrefsPatch(body: unknown): Partial<EmailPrefs> | null {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null
  const out: Partial<EmailPrefs> = {}
  for (const [k, v] of Object.entries(body as Record<string, unknown>)) {
    if (!(EMAIL_TOPICS as readonly string[]).includes(k) || typeof v !== 'boolean') return null
    out[k as EmailTopic] = v
  }
  return Object.keys(out).length ? out : null
}

