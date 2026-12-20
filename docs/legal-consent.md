# Terms, privacy and email consent

Status: built 2026-12-20 on `design/journey-landing`. Policy version `2026-12-20`.

This note describes what Kelana promises in its Terms (`/syarat`) and Privacy Policy
(`/privasi`), and how the newsletter and promo opt-in works. The legal text is a
working draft written for Indonesian law (UU PDP 27/2022, PP 71/2019, UU 8/1999
consumer protection, PP 80/2019 e-commerce). Have it checked before relying on it.

## Decisions

| Topic | Decision |
|---|---|
| Operator named in the pages | Brand only: "Kelana (bersamakelana.com)". Add the legal entity later. |
| Contact for support and privacy requests | berkelanabersamakelana@gmail.com |
| Refunds | Errors only: double charges, or paid but the plan never turned on. No refund once a plan is active. |
| Where people opt in to marketing email | Akun page only, two separate switches: Newsletter and Promo. Both off by default. |
| Renewal | Plans never renew by themselves; each period is paid once. |
| When a plan ends | Trips stay, read-only. Nothing is deleted. |

## What we collect (source of truth for the Privacy Policy)

- Account: name, email and photo from Google sign-in; an optional password, stored hashed by Supabase Auth.
- Trips: everything people type, including names and emails of friends added as members, expenses, packing, answers.
- Payments: orders, plan, period, amount, promo code used. Card and bank details stay with DOKU or Midtrans; Kelana sends them no customer details.
- Other: saved places and guides, the promo code a person signed up through, clicks on shop links (no user id).
- Email choices: newsletter and promo on or off, plus a log of every change (topic, on/off, where, policy version, time).
- On the device: the sign-in session, offline copies of trips, small settings (language, welcome shown, promo link).
- No analytics or advertising trackers.

Processors: Supabase (database and sign-in), Vercel (hosting), Google (sign-in, map embeds),
OpenFreeMap (map tiles), DOKU and Midtrans (payments). Servers may be outside Indonesia.

## Scenarios

### S1. New person signs in with Google
1. The sign-in page says: by signing in you agree to the Terms and have read the Privacy Policy, with links.
2. The account is created. Email choices start **off**; nothing is recorded until the person changes them.
3. They get service emails only (sign-in, payments). No newsletter, no promos.

### S2. Turning the newsletter or promos on
1. Akun page, section "Email dari Kelana", two switches.
2. Flipping a switch saves at once and writes a log row: topic, on, source `akun`, policy version, time.
3. The two are separate: someone can take the newsletter but not promos.

### S3. Turning it off
1. Same switches; a log row is written with `off`.
2. Later, when a newsletter service is connected (Kit, MailerLite or Brevo), every email
   also has its own unsubscribe link. An unsubscribe there must be synced back here as `off`
   with source `unsubscribe-link` (not built yet).

### S4. Sending a campaign (later)
- Send only to accounts with that topic on, read at send time.
- Service emails (receipts, sign-in) never need the opt-in and must never carry promos.

### S5. Someone added to a trip who has no account
- The trip owner typed their name or email. The Terms make the owner responsible for having
  their permission. That person can ask us to remove their details through the contact email.
- Adding someone to a trip never subscribes them to anything.

### S6. Buying a plan
- The order ticket links to the Terms. Refund rule: errors only (double charge, or paid but
  the plan didn't turn on); we fix or refund within 14 working days of a valid request.
- Requests within 30 days of payment, by email, with the order number.

### S7. Deleting an account
- Production: by email request; we delete within 14 days. Deleting removes the account, its own
  trips (for their members too), plan, orders, saved places, promo sign-up record and email choices with their log.
- Development and staging (`NUXT_PUBLIC_ENV`): the "Hapus akun" button on the Akun page does it at once.
- DOKU and Midtrans keep their own payment records under their obligations.

### S8. Changing the policy
- Bump `POLICY_VERSION` in `shared/utils/legal.ts` and the "Berlaku sejak" date shows the new one.
- Material changes: announce on the site (and by email once we have it) before they take effect.
- New consents record the new version; old log rows keep the version they were given under.

### S9. A data breach
- Notify affected people and the authority in writing within 3 x 24 hours of finding out (UU PDP art. 46).

## Still open
- Legal entity, address and a responsible person once Kelana registers as a business.
- A domain contact address (e.g. halo@bersamakelana.com) to replace the Gmail.
- Unsubscribe-link sync (S3) when a newsletter service is chosen.
- Self-service account deletion in production, and a way to export your own data.
- Keeping payment records after deletion for tax rules (orders currently cascade on account delete).
