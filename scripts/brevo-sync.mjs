// Copy everyone's newsletter/promo choices to Brevo's lists (docs/email-setup.md).
// For the first setup, and to catch up after a failed sync. Reads Supabase
// (never writes it); writes only to Brevo, and only with --write.
//   node --env-file=.env scripts/brevo-sync.mjs           # dry run: counts only
//   node --env-file=.env scripts/brevo-sync.mjs --write   # send to Brevo
import { createClient } from '@supabase/supabase-js'

const write = process.argv.includes('--write')
const env = process.env
const key = env.NUXT_BREVO_API_KEY
const lists = { newsletter: Number(env.NUXT_BREVO_LIST_NEWSLETTER) || 0, promos: Number(env.NUXT_BREVO_LIST_PROMOS) || 0 }
if (!env.NUXT_SUPABASE_URL || !env.NUXT_SUPABASE_SERVICE_KEY) throw new Error('Supabase env missing')
if (write && (!key || !lists.newsletter || !lists.promos)) throw new Error('Set NUXT_BREVO_API_KEY, NUXT_BREVO_LIST_NEWSLETTER and NUXT_BREVO_LIST_PROMOS first')

const sb = createClient(env.NUXT_SUPABASE_URL, env.NUXT_SUPABASE_SERVICE_KEY, { auth: { persistSession: false } })
const { data: rows, error } = await sb.from('email_preferences').select('user_id,newsletter,promos')
if (error) throw error

const headers = { 'api-key': key || '', 'content-type': 'application/json', accept: 'application/json' }
const counts = { optedIn: 0, updated: 0, created: 0, skipped: 0, failed: 0 }
for (const r of rows) {
  const on = ['newsletter', 'promos'].filter((t) => r[t]).map((t) => lists[t]).filter(Boolean)
  const off = ['newsletter', 'promos'].filter((t) => !r[t]).map((t) => lists[t]).filter(Boolean)
  if (r.newsletter || r.promos) counts.optedIn++
  if (!write) continue
  const { data: u } = await sb.auth.admin.getUserById(r.user_id)
  const email = u?.user?.email
  if (!email) { counts.skipped++; continue }
  const body = { listIds: on, unlinkListIds: off, ext_id: r.user_id, ...(on.length ? { emailBlacklisted: false } : {}) }
  const put = await fetch(`https://api.brevo.com/v3/contacts/${encodeURIComponent(email)}?identifierType=email_id`, { method: 'PUT', headers, body: JSON.stringify(body) })
  if (put.ok) { counts.updated++; continue }
  if (put.status === 404 && on.length) {
    const post = await fetch('https://api.brevo.com/v3/contacts', { method: 'POST', headers, body: JSON.stringify({ email, ext_id: r.user_id, listIds: on, updateEnabled: true }) })
    if (post.ok) counts.created++; else { counts.failed++; console.error('create failed', post.status) }
  } else if (put.status === 404) counts.skipped++
  else { counts.failed++; console.error('update failed', put.status) }
}
console.log(write ? 'sent to Brevo' : 'dry run (add --write to send)', { people: rows.length, ...counts })
