# Production launch checklist

Everything to go from today's site to a real launch, in order. Detailed steps
live in the linked guides; this page is the master list.

**Today:** www.bersamakelana.com runs on Vercel from the `main` branch, with
Supabase as the database and **DOKU sandbox** keys (no real money moves). No
email is sent yet.

---

## 1. Ship the code that's waiting

Done by Claude on request ("deploy"): fast-forward `main` to
`design/journey-landing` and push; Vercel deploys `main`.

- [ ] Run **migration 0016** first (step 2). The code is safe without it, but
      the unsubscribe webhook and welcome email need it.
- [ ] Before every deploy: typecheck, unit tests, production build, full e2e on
      the build.

Waiting today: invite email, welcome email, Brevo sync + unsubscribe webhook,
login-link fix, editors reusing the trip link. All email stays off until its
switch and keys are set.

## 2. Database (Supabase SQL Editor)

Migrations run by hand, in order, in **Supabase → SQL Editor**.

- [x] `0001` … `0015` (already run)
- [ ] `0016_email_lookup.sql`: email → account lookup and the `sent_emails` table
- [ ] **Clear sandbox purchases** right before real payments go live (step 4).

Also check:
- [ ] Your Supabase plan's backups (Settings → Database → Backups). Free projects
      also **pause after a week with no traffic**; once real users depend on it,
      consider the paid plan.

## 3. Environment variables (Vercel → Settings → Environment Variables → Production)

Read at runtime: after changing one, **redeploy** (Deployments → ⋯ → Redeploy).

| Variable | Now | For launch |
|---|---|---|
| `NUXT_SUPABASE_URL`, `NUXT_SUPABASE_SERVICE_KEY` (secret) | set | keep |
| `NUXT_PUBLIC_SUPABASE_URL`, `NUXT_PUBLIC_SUPABASE_ANON_KEY` | set | keep |
| `NUXT_ADMIN_EMAILS` | set | add anyone else who runs `/admin` |
| `NUXT_PUBLIC_ENV` | unset (= production) | **leave unset** in Production; `development`/`staging` only elsewhere (it unlocks account deletion) |
| `NUXT_PUBLIC_GOOGLE_MAPS_KEY` | optional | if set, restrict to `https://www.bersamakelana.com/*` |
| `NUXT_DOKU_CLIENT_ID`, `NUXT_DOKU_SECRET_KEY` (secret) | sandbox keys | **production** keys (step 4) |
| `NUXT_DOKU_PRODUCTION` | `false`/unset | `true` (step 4) |
| `NUXT_MIDTRANS_SERVER_KEY`, `NUXT_MIDTRANS_PRODUCTION` | sandbox | unused while DOKU keys are set; remove the sandbox key so a missing DOKU key can't fall back to sandbox |
| `NUXT_BREVO_API_KEY` (secret), `NUXT_BREVO_LIST_NEWSLETTER`, `NUXT_BREVO_LIST_PROMOS`, `NUXT_BREVO_WEBHOOK_SECRET` (secret) | unset | from Brevo (step 5) |
| `NUXT_MAIL_FROM` | default `halo@bersamakelana.com` | keep |
| `NUXT_WELCOME_EMAILS` | unset | `on` when email works |
| `NUXT_INVITE_EMAILS` | unset | `on` when email works (decision 9.2) |

## 4. Payments: DOKU production

1. [ ] **DOKU dashboard → apply for production** (business verification:
       documents, bank account, website check). This is the slow part; start first.
2. [ ] Check the business name customers see on the DOKU page and their bank
       statements.
3. [ ] Turn on the payment methods you want (VA, QRIS, e-wallets, cards).
4. [ ] Copy the **production** Client ID and Secret Key.
5. [ ] Notification URL in the DOKU production dashboard:
       `https://www.bersamakelana.com/api/billing/doku/notify` (with `www`; the
       bare domain redirects and DOKU won't follow). Kelana also sends this URL
       with every payment, so this is the fallback.
6. [ ] Clear sandbox purchases in the SQL Editor. Check the counts first, then
       delete. Test promo codes and referrers stay; only usage goes.
       ```sql
       select count(*) from public.billing_orders;
       select count(*) from public.subscriptions;
       -- then:
       delete from public.referral_payouts;
       delete from public.referral_signups;
       delete from public.billing_orders;
       delete from public.subscriptions;
       ```
       Also delete or turn off test promo codes at `/admin` → Promo.
7. [ ] Set in Vercel: production DOKU keys, `NUXT_DOKU_PRODUCTION=true`,
       remove the Midtrans sandbox key → redeploy.
8. [ ] **Real test:** buy the cheapest plan yourself with a real method
       (QRIS is quickest) → Akun shows the plan → `/admin` shows the order as paid.
       Keep it as your own plan, or refund it from the DOKU dashboard.

Rollback: put the sandbox keys back and `NUXT_DOKU_PRODUCTION=false`, then
redeploy.

## 5. Email (full steps: [email-setup.md](./email-setup.md))

1. [ ] Zoho Mail Forever Free → mailbox `halo@bersamakelana.com`; Zoho's MX,
       verification, SPF and DKIM records in Hostinger DNS.
2. [ ] Brevo Free → authenticate the domain (records in Hostinger), sender
       `Kelana <halo@bersamakelana.com>`, lists "Kabar Kelana" and "Promo
       Kelana", API key, SMTP key.
3. [ ] One combined SPF record, plus DMARC `v=DMARC1; p=none; rua=mailto:halo@bersamakelana.com`.
4. [ ] Brevo env vars in Vercel (step 3) and migration 0016 (step 2).
5. [ ] Brevo webhook "Unsubscribed" → `https://www.bersamakelana.com/api/email/brevo`
       with header `X-Kelana-Webhook: <secret>`.
6. [ ] Supabase → Authentication → Emails → custom SMTP through Brevo.
7. [ ] Privacy text + contact email (step 7), deploy, then
       `node --env-file=.env scripts/brevo-sync.mjs` (dry run) → `--write`.
8. [ ] `NUXT_WELCOME_EMAILS=on`; `NUXT_INVITE_EMAILS=on` if wanted → redeploy.
9. [ ] Test: new account gets the welcome; adding an email on Anggota sends the
       invite; Akun newsletter switch shows up in Brevo; a campaign's unsubscribe
       link turns Akun's switches off.

Budget: Brevo Free is 300 emails/day for everything (welcome, invites,
campaigns, Supabase sign-in emails).

## 6. Sign-in (Supabase + Google)

- [ ] Supabase → Authentication → URL Configuration: **Site URL**
      `https://www.bersamakelana.com`; redirect allowlist has
      `https://www.bersamakelana.com/**` (plus localhost for dev).
- [ ] Google Cloud → **OAuth consent screen → Publish app** (status "In
      production"). While it says "Testing", only listed test users can sign in.
      Fill in the app name, logo, home page, privacy and terms links
      (`/privasi`, `/syarat`) and the authorized domain `bersamakelana.com`.
- [ ] Google OAuth client: authorized redirect URI is the Supabase callback
      (`https://<project>.supabase.co/auth/v1/callback`).

## 7. Legal pages

- [ ] Privacy (`app/utils/legal/privacy.ts`, id + en), "Penyedia layanan":
      add **Brevo** (sending email) and **Zoho** (mailbox). Supabase, Vercel,
      Google, OpenFreeMap, DOKU and Midtrans are already named; drop Midtrans if
      it's no longer used.
- [ ] `CONTACT_EMAIL` in `shared/utils/legal.ts` → `halo@bersamakelana.com`.
- [ ] Bump `POLICY_VERSION` (people are asked to accept the new version).
- [ ] Operator name: today the brand only. If you register a business (DOKU
      production may ask for one), name it in Terms and Privacy.

## 8. Content and polish

- [ ] **Sample data:** decide whether the seeded sample guides and routes stay
      or get replaced with real ones before launch.
- [ ] **Map pins:** review the coordinates overlay, then
      `node scripts/apply-geo.mjs --write` (only after your review).
- [ ] **Photos:** `scripts/recompress-photos.mjs` for anything uploaded large.
- [ ] **PWA:** after a deploy, an installed app shows the update prompt; check
      once on a phone that it picks up the new version.

## 9. Decisions still open

1. **Public read-only `/share/…` page** uses the same code as the invite link,
   so anyone who learns it can read the trip without signing in. Recommended:
   give it its own separate link, or remove it.
2. **Invite emails** on at launch? (Known gap: removing and re-adding an email
   sends again; only owners can remove.)

## 10. Launch day order

1. Migration 0016 → deploy the waiting code.
2. Email (step 5), privacy text, deploy.
3. Sign-in checks (step 6).
4. Clear sandbox data → DOKU production keys → redeploy → real test purchase.
5. Smoke test on a phone and a laptop:
   - [ ] new Google account → welcome email → lands on Panduan
   - [ ] create a trip, add a day and an expense, reload: still there
   - [ ] add a friend's email on Anggota → they get the invite → open it → trip opens
   - [ ] someone not on the list opens the link → "Belum diundang"
   - [ ] buy a plan → active in Akun
   - [ ] `/admin` loads for you; 403 for a normal account

## 11. After launch

- **Vercel → Logs:** search `[welcome-email]`, `[invite-email]`,
  `[brevo]`, `[doku]`, `[billing]`, `[promo]` for failures.
- **Brevo:** daily sends against the 300 limit; bounces and spam complaints.
- **DOKU dashboard:** paid orders match `/admin`; monthly referral report at
  `/admin` → Promo.
- **Rollback:** Vercel → Deployments → previous deployment → **Instant
  Rollback**. Database migrations don't roll back this way; all of Kelana's
  are additive, so old code runs fine on the newer database.
