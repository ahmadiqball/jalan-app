import { sendTransactional } from './brevo'

/**
 * Trip-invite email (proof of concept, docs/email-setup.md): when the owner or
 * an editor adds someone's email on the Anggota tab, tell that person. Sent
 * through Brevo's transactional API. Off unless NUXT_INVITE_EMAILS=on and a
 * Brevo key is set.
 *
 * Spam limits: only emails that weren't on the trip before this save, at most
 * MAX_PER_SAVE per save, never to the person saving. The member limit of the
 * owner's plan caps the total per trip. (Not covered yet: removing and
 * re-adding the same email sends again; removing is owner-only.)
 */
export const MAX_PER_SAVE = 5

interface MemberLike { id?: string; name?: string; email?: string; role?: string }
export interface InviteTarget { email: string; name: string; role: string }

const norm = (e?: string) => (e || '').trim().toLowerCase()

/** Emails present in `next` that no member had in `prev`. */
export function newInvites(prev: MemberLike[], next: MemberLike[], actorEmail: string): InviteTarget[] {
  const before = new Set(prev.map((m) => norm(m.email)).filter(Boolean))
  const me = norm(actorEmail)
  const out: InviteTarget[] = []
  for (const m of next) {
    const e = norm(m.email)
    if (!e || e === me || before.has(e) || out.some((x) => x.email === e)) continue
    out.push({ email: e, name: (m.name || '').trim() || e.split('@')[0]!, role: m.role || 'Bisa ubah' })
  }
  return out.slice(0, MAX_PER_SAVE)
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

export interface InviteContent { inviter: string; tripName: string; place?: string; dates?: string; role: string; to: InviteTarget; url: string }

/** Subject, HTML and plain text of the invite (Indonesian; the app's default). */
export function inviteMessage(c: InviteContent): { subject: string; html: string; text: string } {
  const subject = `${c.inviter} mengajakmu ke trip "${c.tripName}"`
  const where = [c.place, c.dates].filter(Boolean).join(' · ')
  const can = c.role === 'Hanya lihat' ? 'melihat rencananya' : 'ikut menyusun rencananya'
  const text = [
    `Halo ${c.to.name},`,
    '',
    `${c.inviter} menambahkanmu ke trip "${c.tripName}"${where ? ` (${where})` : ''} di Kelana, jadi kamu bisa ${can}.`,
    '',
    `Buka tripnya: ${c.url}`,
    `Masuk dengan email ini (${c.to.email}) supaya tripnya muncul.`,
    '',
    `Kamu menerima email ini karena ${c.inviter} menambahkan emailmu di trip mereka. Kalau ini keliru, abaikan saja; tanpa masuk ke Kelana, tidak ada yang berubah.`,
    '',
    'Kelana · bersamakelana.com',
  ].join('\n')
  const html = `<!doctype html><html lang="id"><body style="margin:0;background:#F4F0E6;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#10262B">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F4F0E6;padding:32px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border-radius:14px;overflow:hidden">
<tr><td style="background:#0E6E76;padding:18px 28px;color:#ffffff;font-size:20px;font-weight:800;letter-spacing:.2px">Kelana</td></tr>
<tr><td style="padding:28px 28px 8px">
<p style="margin:0 0 6px;font-size:13px;color:#5B6B6E;text-transform:uppercase;letter-spacing:.6px;font-weight:700">Undangan trip</p>
<h1 style="margin:0 0 6px;font-size:24px;line-height:1.25">${esc(c.tripName)}</h1>
${where ? `<p style="margin:0 0 18px;font-size:15px;color:#3A4D51">${esc(where)}</p>` : ''}
<p style="margin:0 0 22px;font-size:15px;line-height:1.55">Halo ${esc(c.to.name)}, <b>${esc(c.inviter)}</b> menambahkanmu ke trip ini, jadi kamu bisa ${can}.</p>
<a href="${esc(c.url)}" style="display:inline-block;background:#B8521F;color:#ffffff;text-decoration:none;font-weight:700;font-size:15px;padding:13px 22px;border-radius:999px">Buka trip</a>
<p style="margin:22px 0 0;font-size:13px;line-height:1.5;color:#5B6B6E">Masuk dengan email ini (${esc(c.to.email)}) supaya tripnya muncul di Berandamu.</p>
</td></tr>
<tr><td style="padding:22px 28px 26px"><p style="margin:0;font-size:12px;line-height:1.5;color:#7A878A;border-top:1px solid #EEE7D8;padding-top:16px">Kamu menerima email ini karena ${esc(c.inviter)} menambahkan emailmu di trip mereka. Kalau ini keliru, abaikan saja; tanpa masuk ke Kelana, tidak ada yang berubah.<br>Kelana · bersamakelana.com</p></td></tr>
</table></td></tr></table></body></html>`
  return { subject, html, text }
}

type Fetch = Parameters<typeof sendTransactional>[5]

/** Send one invite through Brevo's transactional API. */
export async function sendInvite(key: string, from: { email: string; name: string }, to: InviteTarget, msg: { subject: string; html: string; text: string }, fetcher?: Fetch): Promise<void> {
  await sendTransactional(key, from, { email: to.email, name: to.name }, msg, 'trip-invite', fetcher)
}

/** After a trip save: email everyone newly added. Never fails the save. */
export async function notifyNewMembers(event: import('h3').H3Event, actor: { email: string }, tripId: string, prevMembers: MemberLike[], trip: { name?: string; place?: string; dates?: string; members?: MemberLike[] }): Promise<number> {
  const c = useRuntimeConfig()
  const key = String(c.brevoApiKey || '')
  if (String(c.inviteEmails || '') !== 'on' || !key) return 0
  const targets = newInvites(prevMembers, trip.members || [], actor.email)
  if (!targets.length) return 0
  const me = (trip.members || []).find((m) => norm(m.email) === norm(actor.email))
  const inviter = (me?.name || '').trim() || actor.email.split('@')[0]!
  const url = `${getRequestURL(event).origin}/masuk?next=${encodeURIComponent('/trip/' + tripId)}`
  const from = { email: String(c.mailFrom || 'halo@bersamakelana.com'), name: 'Kelana' }
  let sent = 0
  for (const to of targets) {
    try {
      await sendInvite(key, from, to, inviteMessage({ inviter, tripName: trip.name || 'Trip', place: trip.place, dates: trip.dates, role: to.role, to, url }))
      sent++
    } catch (e) {
      console.error('[invite-email] send failed', (e as Error).message)
    }
  }
  return sent
}
