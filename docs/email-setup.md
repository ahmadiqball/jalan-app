# Email setup: Zoho (mailbox) + Brevo (sending)

Everything here is on free plans. Domain DNS is at **Hostinger** (nameservers `*.dns-parking.com`); today the domain has no mail records at all, so nothing existing breaks.

| Job | Service (free plan) | Limits to know |
|---|---|---|
| Mailbox `halo@bersamakelana.com`: read and reply | **Zoho Mail Forever Free** | up to 5 users, 5 GB each, 1 domain; web + Zoho Mail app only (no IMAP, so it can't be added to the Gmail app) |
| Newsletter + promo campaigns | **Brevo Free** | 300 emails/day shared by everything; up to 100,000 contacts; "Sent with Brevo" badge in campaigns |
| Sign-in system emails (Supabase) | **Brevo SMTP** (same account) | counts toward the same 300/day |

Why one sender (Brevo) for both: one account, one set of DNS records, and 300/day is more than Resend's free 100/day. If campaigns ever need more than ~250/day, move Supabase to Resend's free plan and keep Brevo for campaigns.

## What the app does (built, switched off until the keys exist)

- **Akun switches → Brevo lists.** Turning Newsletter or Promo on/off on the Akun page also adds/removes the person on the matching Brevo list (`server/utils/brevo.ts`). Kelana's database stays the record of consent; Brevo is a copy. If Brevo is down the switch still saves; `scripts/brevo-sync.mjs` catches up.
- **Unsubscribe link → Akun.** When someone clicks "unsubscribe" in a campaign, Brevo calls `POST /api/email/brevo`; both topics turn off on their account and the consent log records source `brevo`. Needs migration **0016** (looks up the account by email) and a shared secret.
- No other email is sent by the app today (sign-in is Google; passwords are set in the app).

## Steps (owner)

### 1. Zoho mailbox
1. Sign up at zoho.com/mail → **Forever Free** → "Sign up with a domain I already own" → `bersamakelana.com`.
2. Create `halo@bersamakelana.com` (and personal ones if wanted; 5 max).
3. Zoho shows DNS records. In Hostinger: **hPanel → Domains → bersamakelana.com → DNS / Nameservers**, add exactly what Zoho shows:
   - TXT `@` `zoho-verification=…` (verify, then it can stay)
   - MX `@` → three Zoho servers with their priorities (values depend on the Zoho region you land in, e.g. `mx.zoho.com` / `mx.zoho.in`; copy Zoho's)
   - TXT `@` SPF (see "One SPF record" below)
   - TXT DKIM (selector Zoho gives, e.g. `zmail._domainkey`)
4. Don't touch the existing A/CNAME records for the website (Vercel).
5. Install the Zoho Mail app on your phone to read/reply.

### 2. Brevo account
1. Sign up at brevo.com (free). Business name: **Kelana** (this is what recipients see).
2. **Senders, domains & dedicated IPs → Domains → Add** `bersamakelana.com` → it shows records (a `brevo-code` TXT and DKIM records). Add them in Hostinger, then click Authenticate.
3. **Senders → Add** `Kelana <halo@bersamakelana.com>`.
4. **Contacts → Lists**: create **Kabar Kelana** (newsletter) and **Promo Kelana**. Note both list IDs (number in the list's URL/details).
5. **SMTP & API → API keys → Generate** → copy the key once.
6. **SMTP & API → SMTP**: note the SMTP server, port, login, and **generate an SMTP key** (separate from the API key).

### 3. One SPF record and DMARC (Hostinger)
- Only **one** TXT record may start with `v=spf1`. Combine: `v=spf1 include:zohomail.com ~all`, and add Brevo's include (e.g. `include:spf.brevo.com`) **only if** Brevo's domain page asks for one.
- DMARC (Brevo and Gmail require one): TXT `_dmarc` → `v=DMARC1; p=none; rua=mailto:halo@bersamakelana.com`

### 4. Keys into Kelana
Generate the webhook secret: `node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"`.
Set in **Vercel → Project → Settings → Environment Variables (Production)** and in local `.env`:

```
NUXT_BREVO_API_KEY=…            # secret
NUXT_BREVO_LIST_NEWSLETTER=…    # id of "Kabar Kelana"
NUXT_BREVO_LIST_PROMOS=…        # id of "Promo Kelana"
NUXT_BREVO_WEBHOOK_SECRET=…     # secret
```

### 5. Database
Run `supabase/migrations/0016_email_lookup.sql` in the Supabase SQL Editor **before** the deploy that turns this on. It adds the email → account lookup (unsubscribe webhook) and the `sent_emails` table (welcome email sent once).

### 6. Unsubscribe webhook (Brevo)
Brevo → Settings → Webhooks (Marketing) → Add: URL `https://www.bersamakelana.com/api/email/brevo` (with `www`; the bare domain redirects), event **Unsubscribed**, custom header `X-Kelana-Webhook: <the secret>`.
If the dashboard has no custom-header field, the same webhook can be created through Brevo's API (`POST /v3/webhooks` with `type: "marketing"`, `events: ["unsubscribed"]`, `headers: [{key, value}]`).

### 7. Supabase sign-in emails through Brevo
Supabase → Authentication → Emails → **SMTP Settings** → enable custom SMTP with the server/port/login/SMTP key from step 2.6, sender `halo@bersamakelana.com`, name `Kelana`. Supabase's built-in sender is only for testing (a few emails per hour).

### 8. Switch on
1. Update the privacy policy (`app/utils/legal/privacy.ts`, "Penyedia layanan" in id + en): name **Brevo** (sending email, only to people who opted in, plus service emails) and **Zoho** (our mailbox), and change `CONTACT_EMAIL` in `shared/utils/legal.ts` to `halo@bersamakelana.com`. Bump `POLICY_VERSION`.
2. Deploy.
3. `node --env-file=.env scripts/brevo-sync.mjs` (dry run), then `--write` to copy anyone who already opted in.
4. Test: turn Newsletter on in Akun → the contact appears in "Kabar Kelana"; send a test campaign to yourself; click its unsubscribe link → Akun shows both switches off.

## Trip-invite email (proof of concept, off by default)
When the owner or an editor adds an email on the Anggota tab, that person gets "Rina mengajakmu ke trip …" with a **Buka trip** button (`/masuk?next=/trip/<id>`: sign in, land in the trip; already signed in, straight in). Code: `server/utils/invite-email.ts`, called after a successful save in `server/api/trips/[id].put.ts`. Turn on with `NUXT_INVITE_EMAILS=on` (needs the Brevo key; sender `NUXT_MAIL_FROM`, default `halo@bersamakelana.com`). Preview: `scratch/email/invite.html`.

Limits today: only emails new to the trip, at most 5 per save, never to the person saving; the owner's plan caps members per trip. Gap: removing and re-adding the same email sends again (removing is owner-only). If that matters, record sent invites in a small table with a daily cap per trip.

## Welcome email (off by default)
Right after someone creates an account, they get "Selamat datang di Kelana, Rina": what Hari, Pengeluaran and Barang do, a **Buat trip pertamamu** button (`/beranda`) and a link to `/panduan`. Replies go to the sender mailbox. It's an account email, so it doesn't depend on the newsletter/promo switches.

- Code: `server/utils/welcome-email.ts`, called from `GET /api/me` (the app asks this right after sign-in).
- Sent once per account: the `sent_emails` row (migration **0016**) decides, so several requests at sign-in can't send twice. If the table is missing, nothing is sent and the error is logged.
- Only accounts created in the last 24 hours, so switching it on doesn't email existing users.
- Turn on with `NUXT_WELCOME_EMAILS=on` (needs the Brevo key and 0016). Preview: `scratch/email/welcome.html`.
