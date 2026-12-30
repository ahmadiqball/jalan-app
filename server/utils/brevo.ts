import { timingSafeEqual } from 'node:crypto'
import { EMAIL_TOPICS, type EmailPrefs, type EmailTopic } from '../../shared/utils/legal'

/**
 * Brevo (docs/email-setup.md): newsletter and promo choices are mirrored as
 * list membership on a Brevo contact, so campaigns only reach people who opted
 * in. Kelana's database stays the record of consent; Brevo is a copy.
 * With no API key everything here is a no-op.
 */
const API = 'https://api.brevo.com/v3'

export interface BrevoSettings { key: string; lists: Record<EmailTopic, number> }

export function brevoSettings(): BrevoSettings | null {
  const c = useRuntimeConfig()
  const key = String(c.brevoApiKey || '')
  if (!key) return null
  return { key, lists: { newsletter: Number(c.brevoListNewsletter) || 0, promos: Number(c.brevoListPromos) || 0 } }
}

type Fetch = (url: string, init: { method: string; headers: Record<string, string>; body: string }) => Promise<{ status: number; ok: boolean; text(): Promise<string> }>

/**
 * Put the contact on the lists they opted in to and take them off the rest.
 * Updates the contact first (PUT, 204); when Brevo doesn't know them yet (404)
 * and they opted in to something, creates it (POST, 201). Someone who opted
 * out of everything and isn't in Brevo is left out of Brevo.
 */
export async function syncContact(s: BrevoSettings, email: string, userId: string, prefs: EmailPrefs, fetcher: Fetch = fetch as unknown as Fetch): Promise<'updated' | 'created' | 'skipped'> {
  const on = EMAIL_TOPICS.filter((t) => prefs[t] && s.lists[t]).map((t) => s.lists[t])
  const off = EMAIL_TOPICS.filter((t) => !prefs[t] && s.lists[t]).map((t) => s.lists[t])
  const headers = { 'api-key': s.key, 'content-type': 'application/json', accept: 'application/json' }
  const update: Record<string, unknown> = { listIds: on, unlinkListIds: off, ext_id: userId }
  // choosing a topic again on the Akun page is a fresh opt-in, after an unsubscribe link too
  if (on.length) update.emailBlacklisted = false
  const put = await fetcher(`${API}/contacts/${encodeURIComponent(email)}?identifierType=email_id`, { method: 'PUT', headers, body: JSON.stringify(update) })
  if (put.status === 204 || put.ok) return 'updated'
  if (put.status !== 404) throw new Error(`Brevo update ${put.status}: ${(await put.text()).slice(0, 200)}`)
  if (!on.length) return 'skipped'
  const post = await fetcher(`${API}/contacts`, { method: 'POST', headers, body: JSON.stringify({ email, ext_id: userId, listIds: on, updateEnabled: true }) })
  if (!post.ok) throw new Error(`Brevo create ${post.status}: ${(await post.text()).slice(0, 200)}`)
  return 'created'
}

/** Emails Brevo says unsubscribed. Accepts one event or a batch; ignores other events. */
export function unsubscribedEmails(body: unknown): string[] {
  const events = Array.isArray(body) ? body : [body]
  const out = new Set<string>()
  for (const e of events) {
    if (!e || typeof e !== 'object') continue
    const { event, email } = e as { event?: unknown; email?: unknown }
    if (event === 'unsubscribe' && typeof email === 'string' && email.includes('@')) out.add(email.trim().toLowerCase())
  }
  return [...out]
}

/** Constant-time check of the shared secret Brevo sends with each call. */
export function secretMatches(given: string | undefined, expected: string): boolean {
  if (!expected || !given) return false
  const a = Buffer.from(given)
  const b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b)
}

export interface MailAddress { email: string; name: string }
export interface MailContent { subject: string; html: string; text: string }

/** One transactional email through Brevo (POST /v3/smtp/email, 201). Brevo
 *  allows one body type per request, so only the HTML goes; `text` is kept for
 *  previews. Throws on a non-2xx answer. */
export async function sendTransactional(key: string, from: MailAddress, to: MailAddress, msg: MailContent, tag: string, fetcher: Fetch = fetch as unknown as Fetch): Promise<void> {
  const r = await fetcher(`${API}/smtp/email`, {
    method: 'POST',
    headers: { 'api-key': key, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ sender: from, to: [{ email: to.email, name: to.name.slice(0, 70) }], subject: msg.subject, htmlContent: msg.html, tags: [tag] }),
  })
  if (!r.ok) throw new Error(`Brevo send ${r.status}: ${(await r.text()).slice(0, 200)}`)
}
