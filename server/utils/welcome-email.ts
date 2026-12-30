import type { H3Event } from 'h3'
import type { Actor } from './auth'
import { sendTransactional, type MailContent } from './brevo'
import { useSupabase } from './supabase'

/**
 * Welcome email (docs/email-setup.md): sent once, right after someone creates
 * an account. It's an account email, not marketing, so it doesn't depend on
 * the newsletter/promo switches. Off unless NUXT_WELCOME_EMAILS=on and a Brevo
 * key is set.
 *
 * Sent once: the `sent_emails` primary key (migration 0016) decides. Several
 * /api/me requests arrive together after sign-in; only the one whose insert
 * lands sends. Accounts older than WELCOME_WINDOW_MS never get it, so turning
 * the switch on doesn't email everyone who already signed up.
 */
export const WELCOME_WINDOW_MS = 24 * 60 * 60_000

export function isNewAccount(createdAt: string | undefined, now = Date.now()): boolean {
  const t = createdAt ? Date.parse(createdAt) : Number.NaN
  return Number.isFinite(t) && now - t >= 0 && now - t < WELCOME_WINDOW_MS
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

export function firstName(name: string | undefined, email: string): string {
  const n = (name || '').trim().split(/\s+/)[0]
  return (n || email.split('@')[0] || 'kamu').slice(0, 40)
}

const TOOLS: Array<[string, string]> = [
  ['Hari', 'Susun rencana per hari, dari jam berangkat sampai tempat makan.'],
  ['Pengeluaran', 'Catat siapa bayar apa; Kelana hitung siapa transfer ke siapa.'],
  ['Barang', 'Bagi barang bawaan supaya tidak ada yang dobel atau ketinggalan.'],
]

/** Subject, HTML and plain text of the welcome email (Indonesian; the app's default). */
export function welcomeMessage(c: { name: string; email: string; origin: string }): MailContent {
  const home = `${c.origin}/beranda`
  const guide = `${c.origin}/panduan`
  const subject = `Selamat datang di Kelana, ${c.name}`
  const footer = `Email ini dikirim sekali karena kamu baru membuat akun Kelana dengan ${c.email}. Ada pertanyaan atau ide? Balas saja email ini.`
  const text = [
    `Halo ${c.name},`,
    '',
    'Akun Kelana-mu sudah siap. Kelana membantu kamu dan teman-teman menyusun trip bareng: rencana, biaya, dan barang bawaan di satu tempat.',
    '',
    ...TOOLS.map(([t, d]) => `- ${t}: ${d}`),
    '',
    `Buat trip pertamamu: ${home}`,
    `Baca panduan singkatnya: ${guide}`,
    '',
    footer,
    '',
    'Kelana · bersamakelana.com',
  ].join('\n')
  const rows = TOOLS.map(([t, d]) => `<tr><td style="padding:0 0 12px;vertical-align:top;width:14px"><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:#0E6E76;margin-top:7px"></span></td><td style="padding:0 0 12px 8px;font-size:15px;line-height:1.5"><b>${t}</b> · ${esc(d)}</td></tr>`).join('')
  const html = `<!doctype html><html lang="id"><body style="margin:0;background:#F4F0E6;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#10262B">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F4F0E6;padding:32px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border-radius:14px;overflow:hidden">
<tr><td style="background:#0E6E76;padding:18px 28px;color:#ffffff;font-size:20px;font-weight:800;letter-spacing:.2px">Kelana</td></tr>
<tr><td style="padding:28px 28px 8px">
<p style="margin:0 0 6px;font-size:13px;color:#5B6B6E;text-transform:uppercase;letter-spacing:.6px;font-weight:700">Selamat datang</p>
<h1 style="margin:0 0 12px;font-size:24px;line-height:1.25">Halo ${esc(c.name)}, akunmu sudah siap</h1>
<p style="margin:0 0 20px;font-size:15px;line-height:1.55">Kelana membantu kamu dan teman-teman menyusun trip bareng: rencana, biaya, dan barang bawaan di satu tempat.</p>
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 14px">${rows}</table>
<a href="${esc(home)}" style="display:inline-block;background:#B8521F;color:#ffffff;text-decoration:none;font-weight:700;font-size:15px;padding:13px 22px;border-radius:999px">Buat trip pertamamu</a>
<p style="margin:18px 0 0;font-size:14px;line-height:1.5">Baru pertama kali? <a href="${esc(guide)}" style="color:#0E6E76;font-weight:700">Baca panduan singkatnya</a>.</p>
</td></tr>
<tr><td style="padding:22px 28px 26px"><p style="margin:0;font-size:12px;line-height:1.5;color:#7A878A;border-top:1px solid #EEE7D8;padding-top:16px">${esc(footer)}<br>Kelana · bersamakelana.com</p></td></tr>
</table></td></tr></table></body></html>`
  return { subject, html, text }
}

/** Claim the one welcome for this account. True only for the request whose insert landed. */
async function claim(event: H3Event, userId: string): Promise<boolean> {
  const { data, error } = await useSupabase(event)
    .from('sent_emails')
    .upsert({ user_id: userId, kind: 'welcome' }, { onConflict: 'user_id,kind', ignoreDuplicates: true })
    .select('user_id')
  if (error) {
    console.error('[welcome-email] claim failed', error.message)
    return false
  }
  return (data?.length ?? 0) > 0
}

/** Called from /api/me. Cheap for everyone but brand-new accounts; never throws. */
export async function welcomeIfNew(event: H3Event, actor: Actor): Promise<boolean> {
  const c = useRuntimeConfig()
  const key = String(c.brevoApiKey || '')
  if (String(c.welcomeEmails || '') !== 'on' || !key || !actor.email || !isNewAccount(actor.createdAt)) return false
  try {
    if (!(await claim(event, actor.id))) return false
    const name = firstName(actor.name, actor.email)
    const from = { email: String(c.mailFrom || 'halo@bersamakelana.com'), name: 'Kelana' }
    await sendTransactional(key, from, { email: actor.email, name }, welcomeMessage({ name, email: actor.email, origin: getRequestURL(event).origin }), 'welcome')
    return true
  } catch (e) {
    console.error('[welcome-email] send failed', (e as Error).message)
    return false
  }
}
