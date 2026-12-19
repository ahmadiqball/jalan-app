# Promo & referral codes — module design

Status: **built** (2026-12-17). Schema in `supabase/migrations/0013_promo_codes.sql` — the owner runs it
in the Supabase SQL Editor **before** deploying; the app expects it.
Revision 4 (after review rounds 1–3 — see §13), plus the owner's decisions in §12.

Where the build differs from the plan:
- The lost-extension race (§7) is fixed with a compare-and-set on the subscription row
  (`saveSubscription(user, next, prev)`, retried up to 5 times) instead of an SQL `apply_paid_order`, so the
  date maths stays in one place (`nextSubscription` in `shared/utils/plans.ts`).
- `/api/me` returns `creditPool` and `creditFrom` inside `subscription`.
- The link plugin saves `?kode=` straight from the address bar before any page guard runs, and tidies
  the address with `history.replaceState` (no extra navigation).
- Admin can switch a code on/off with `PATCH /api/admin/promo/codes/:id { active }`.

## 1. What it is for

Kelana sells prepaid plans (Lite / Plus / Premium × 1, 3 or 12 months) through DOKU or Midtrans.
This module lets the team:

- run **promo codes**: an early-access price, a launch discount, a community giveaway;
- run **referral codes**: give a person or partner (a creator, a travel community, a friend) one or
  more codes, then see how many people came and paid through them, so they can be thanked or paid a
  commission (payouts happen outside Kelana).

Discounts are applied **by Kelana before the payment is created**. DOKU / Midtrans simply charge the
lower amount, so every payment method works and switching provider changes nothing. DOKU's own Promo
Engine is not used (cards and DOKU e-Wallet only, no per-partner codes, unclear reported amount).

Rules everything else depends on:

1. **The database decides.** Price, refusal reasons and limits live in one place: SQL functions in
   0013. The preview on the plans page and the checkout call the same function, so the card never shows
   a price the checkout won't charge.
2. **Paid ⇒ plan.** Once an order exists its price is fixed. Payment never re-checks the code, so a
   buyer who paid always gets the plan, even if the code was switched off, expired or ran out meanwhile.
3. **Only payable orders hold a slot.** An order counts towards limits only while someone could still
   pay it (§2 "Holding").

## 2. Concepts

| Thing | Meaning |
|---|---|
| **Referrer** | A person or partner who brings people in. Has contact details. Owns 0..n codes. |
| **Code** | What a buyer types or gets in a link (`KELANAAWAL`, `RINA10`). Belongs to at most one referrer. A code with no referrer is a plain promo. |
| **Use** | A **paid** order that used the code. |
| **Holding order** | A **pending** order with the code that can still be paid, defined once in SQL (`promo_holds(order)`): a free order (`KLNP…`, always — it activates on the next visit); or a paid order whose payment page was handed to the buyer (`redirect_url` set) and is younger than **25 h**; or one younger than **2 min** (still being created). An order whose payment page was never created holds nothing. |
| **Taken** | uses + holding orders. All limits compare against *taken*. |
| **Attribution** | "This person came through this code." One per person, first referral code wins: from a link after sign-in, or from their first checkout with a code (even if they then don't pay). **Information only** — commission is based on paid uses. |

25 h = one hour more than the longest time an order can be paid: DOKU payment page 24 h; Midtrans Snap
gets `expiry: 1440 minutes` (today it has none — shipped first, §11).

## 3. Data

### referrers
| field | rule |
|---|---|
| name | required, 1–80 chars |
| email | optional, valid, lowercased. Best-effort self-use check (rule 3). |
| phone | optional, WhatsApp / contact, ≤ 30 chars |
| socials | optional handles without `@`: instagram, tiktok, x, threads, youtube (owner asked) |
| note | optional, ≤ 500 (e.g. "komisi 20%, dibayar bulanan") |

### promo_codes
| field | rule |
|---|---|
| code | 4–24 chars, `A–Z 0–9`, stored uppercase, unique. Normalised everywhere (TS and SQL): trim, uppercase, spaces and dashes removed. **Generate** makes 8 chars from `ABCDEFGHJKMNPQRSTUVWXYZ23456789`. |
| name | required, 1–80, internal label |
| referrer | optional |
| discount type / value | `percent` 1–100, or `amount` ≥ Rp 1.000 |
| max discount | optional cap in rupiah, percent codes only |
| plans / periods | `null` = all; otherwise a non-empty valid subset |
| starts_at | optional; admin picks a date → that date **00:00 WIB**, inclusive. Converted on the server from `YYYY-MM-DD` with `+07:00`. |
| ends_at | optional; admin picks the last valid date → **next day 00:00 WIB**, exclusive. Shown as "berlaku s.d. 31 Des 2026". |
| max uses | optional total limit |
| max uses per user | default **1**; blank = unlimited, **not allowed for 100% codes** (DB check). Whatever the setting, an order that would be **free** is one per person unless a limit is set explicitly (in `promo_check`), so an amount code ≥ the price can't hand out endless free months. |
| new users only | switch, default off (**owner: in v1 as an option**). On: only people who have never had a plan (no `subscriptions` row, so grace and team accounts aren't "new") and no paid order. Can be turned on or off any time; not a locked field. Someone who deletes their account and signs up again with the same Google email counts as new (accepted). |
| active | switch, default on |

Locked fields — `code`, `discount_type`, `discount_value`, `max_discount`, `referrer_id` — can't change
once any order or attribution references the code. Enforced by a **DB trigger** (no race with a
checkout happening while the admin edits).

### referral_signups
`user_id` (PK) → `promo_code_id`, `new_account` (account created ≤ 24 h before, read from
`auth.users.created_at` inside SQL), `created_at`. Referrer reached through the code.

### billing_orders (new columns)
| column | meaning |
|---|---|
| promo_code_id | the code used, if any |
| list_amount | price before the code (`= amount + discount_amount`, DB-checked) |
| discount_amount | rupiah taken off |
| redirect_url | payment page (or `/langganan/saya?order_id=…` for free orders); set **before** the URL is returned to the buyer |
| credit_value | rupiah value of plan-switch credit given when this order activated (audit only) |

A DB check ties free orders to their id: `amount = 0` ⇔ id starts with `KLNP`.

### subscriptions (new column)
`credit_pool`, `credit_from` — rupiah paid for the current term (plus credit carried in) and when that
value started; plan-switch credit is the pro-rata unused part (§4). `null` pool = nothing paid (grace
subscriptions from 0007, admin grants, free codes) → no credit. Backfilled from the latest paid order.

`amount` stays **what is charged**, so `applyPayment`'s amount check is unchanged.

### Stats views
- `promo_code_stats`: per code — paid uses, buyers, holding now, revenue (paid `amount`), discount given,
  sign-ups (and new accounts among them).
- `promo_referrer_stats`: per referrer — the same, computed over all their codes (buyers counted once
  even if they used two of the referrer's codes).

## 4. Price and plan-switch credit

### Price (SQL `promo_check`, mirrored nowhere)
```
list     = PLANS[plan].prices[period]       (passed in by the server)
discount = percent ? floor(list * value / 100) : value
discount = min(discount, max_discount (if set), list)
amount   = list - discount
if 0 < amount < MIN_CHARGE (Rp 10.000):  amount = min(MIN_CHARGE, list); discount = list - amount
```
`amount = 0` → **free order** (§6.5).

### Plan-switch credit (decided: pro-rata of what was paid)
Today `switchCredit` values the unused days at the **list 1-month** price, whatever was paid. A free
year of Lite would become ~4 months of Premium, and a 12-month buyer is over-credited (Lite 12m:
Rp 149k paid, ~Rp 240k credited for a full unused year).

New rule: the unused part of what was **actually paid**, by time.

```
value now  = credit_pool × timeLeft / (expires_at − credit_from)      (null pool → 0)
switch up: credit_rp = value now
           extraDays = ceil(credit_rp × 30 / to.prices['1m'])
any purchase rebases:  credit_pool = value now (if any) + amount,  credit_from = now
```

Example: Lite 12m for Rp 149.000, 30 days used, 335 left →
credit = 149.000 × 335 / 365 ≈ Rp 136.800 → upgrade to Premium 1m (Rp 59.000 / 30 days) adds
⌈136.800 × 30 / 59.000⌉ = 70 days. (Today it would add 114.)

Free orders and admin grants pay 0, so they carry no credit. Same-plan extensions and late lower-plan
payments rebase the same way, so the pool always equals "money behind the days that remain". The
order stores `credit_rp` in `credit_value` for audit. `GET /api/me` returns `creditPool` and
`creditFrom` with the subscription, and the client's `switchCredit` uses the same formula, so the
confirmation dialog shows the real number.

Backfill: each active subscription gets its latest paid order's amount, from its paid time. Only
sandbox orders exist today, so nobody real is affected.

### Late payment for a lower plan
An old order for a lower plan paid while a higher plan is active (possible with 25 h holds): instead
of switching down, `applyPayment` adds its value as days of the **current** plan:
`ceil(value × 30 / current.prices['1m'])` with `value = amount`, or `list_amount` for a free order
(so a free order that activates late still gives what the code promised), and logs it.

## 5. Checks, in order

`promo_check(code, user, plan, period, list)` (no insert) and `create_promo_order(...)` (same checks
under a lock, then insert). Results in `message` of a 400 (the app shows `data.message`).

| # | Check | Result |
|---|---|---|
| 1 | Code not found | `not_found` — "Kode tidak ditemukan" |
| 2 | Buyer has a **holding order with this code for the same plan + period** | `resume` → its `redirect_url` (checked *before* 3–8, so a code switched off meanwhile still lets them finish) |
| 2b | …but it has no `redirect_url` yet (being created) | `busy` — "Pembayaran sedang disiapkan, coba lagi sebentar" |
| 3 | Buyer email = referrer email (best effort) | `own_code` — "Kode referral tidak bisa dipakai sendiri" |
| 4 | Switched off | `inactive` — "Kode ini sudah tidak berlaku" |
| 5 | `now < starts_at` | `not_started` — "Kode ini berlaku mulai {tanggal}" |
| 6 | `now >= ends_at` | `ended` — "Kode ini sudah berakhir" |
| 7 | Plan / period not covered | `not_eligible` — "Kode ini hanya untuk {paket/periode}" |
| 7b | New users only, and the buyer has had a plan or a paid order | `not_new` — "Kode ini khusus pengguna baru" |
| 8 | Buyer's taken ≥ per-user limit (for a free order: 1 unless set) | `busy` if one of theirs is still being created; else `open_elsewhere` + that order's plan, period and link — "Selesaikan pembayaran {paket} yang sudah dibuka", or `used` — "Kamu sudah memakai kode ini" |
| 9 | Everyone's taken ≥ total limit | `used_up` — "Kuota kode ini sudah habis" |

## 6. Flows

### 6.1 Admin — `/admin/promo`
New admin section (menu in `admin-home`), two tabs, table + right drawer like Admin Kurasi.

- **Kode**: code, name, referrer, discount, validity, taken / limit, status — **Aktif**, **Nonaktif**,
  **Terjadwal**, **Berakhir**, **Habis** (derived). Switch per row with confirmation:
  - off: "Nonaktifkan RINA10? Pembeli tidak bisa memakainya lagi. Pembayaran yang sudah dibuka tetap
    dapat harga promo."
  - on while ended / used up: the confirmation says it stays unusable until the end date or limit is
    changed.
  Copy-link button (`/langganan?kode=RINA10`).
- **Referral**: name, contacts, codes, sign-ups in **two columns, "Akun baru" and "Akun lama"**, buyers, paid uses, revenue, discount given. Drawer:
  details, their codes, "+ Kode baru" pre-filled.
- Locked fields show a lock and "Sudah dipakai — buat kode baru untuk penawaran lain". Server maps the
  trigger's error to that text.
- Delete: a code only with no orders and no sign-ups; a referrer only with no codes (FKs restrict).
- Policy hint for deep codes (≥ 50% or free): generated code, total limit, preferably `1m` only.

### 6.2 Link — `?kode=RINA10`
On any page a client plugin stores `{ code, savedAt }` in localStorage `kelana-promo` (30 days, newer
replaces older) and strips the parameter. **localStorage is the only source** of the buyer's code
(nothing in `next` URLs), so it survives sign-in and any redirect.

### 6.3 Attribution — `POST /api/billing/promo/attach { code }`
Called once on each `SIGNED_IN` when a stored code exists. Idempotent (`on conflict do nothing`), always
204. Records only if the code exists, is active, inside its dates, has a referrer, isn't the buyer's own.
Throwaway accounts can inflate it — information only.

### 6.4 Plans page — `/langganan`
- "Punya kode promo?" opens an inline field, prefilled from the stored code and checked at once.
- `POST /api/billing/promo/quote { code }` (signed in) → `promo_quote` SQL: `promo_check` for all 9
  plan × period combinations. The route reduces each cell to `{ amount, discount } | { reason }` —
code and referrer ids never reach the browser.
- Signed out: "Masuk untuk memakai kode"; the code stays stored.
- Cards: old price struck through, new price, chip "RINA10 · hemat Rp 6.800"; plans the code doesn't
  cover show "kode tidak berlaku untuk paket ini".
- Remove (×): normal prices, stored code cleared.
- Resume after sign-in: the page quotes first; if the code is refused now it shows the reason and does
  **not** open a full-price payment.

### 6.5 Checkout — `POST /api/billing/checkout { plan, period, code? }`
1. Normal checks (plan valid, no downgrade while active).
2. With a code: `create_promo_order` via `sb.rpc`, which locks the code row (`for no key update`),
   runs §5, inserts the order and the attribution (if the code has a referrer and the buyer has none),
   commits. Results: `created`, `resume` (return its URL), `busy`, or a refusal.
3. Without a code: insert as today.
4. `amount > 0`: create the DOKU / Midtrans payment → **save `redirect_url` on the order → return it**.
   If the provider answers with a definite error (4xx/5xx response, not a timeout) the order is marked
   `failed` (no page exists, nobody can pay it). If saving `redirect_url` fails, return an error, not the
   URL (an order without `redirect_url` stops holding after 2 min).
5. `amount = 0` (**free order**): id `KLNP…` (letters + digits, ≤ 30). The function sets
   `redirect_url = /langganan/saya?order_id=…`. The server immediately calls
   `applyPayment(repo, order, { orderId, amount: 0, state: 'paid', method: 'promo' })`. If that throws,
   the order stays pending and keeps holding (no time limit); the next visit to the returned URL calls
   `syncOrder`, which for `KLNP` ids repeats the same call (checked **before** `isDokuOrder`; never asks a
   provider). A second free order meanwhile is refused by rule 8 with the link.

### 6.6 Payment
Unchanged except §4: webhook / status check → `applyPayment` (amount check against the order's
`amount`). A `KLNP` id reaching the public Midtrans notify route only triggers `syncOrder` for a free
order — harmless.

### 6.7 Order history — `/langganan/saya`
Orders with a code show "Kode RINA10 · hemat Rp 6.800"; free orders "Gratis dengan kode RINA10".
Pending orders with a `redirect_url` show "Lanjutkan pembayaran".

## 7. Edge cases and decisions

| Case | Decision |
|---|---|
| Two buyers take the last slot at once | Row lock → exactly one wins. |
| Double click / two tabs | Second call: `busy` (first still being created) or `resume`. |
| Provider fails to create the page | Definite error: order marked failed, buyer can retry at once. Timeout / save failure: "sedang disiapkan" for up to 2 min, then free to retry. |
| Buyer abandons a payment page | Rule 2 resumes it (same plan + period); otherwise rule 8 shows its link; frees after 25 h. Never cancelled locally. |
| Order paid after its hold ended | Honoured (paid ⇒ plan); may overshoot the total limit by that order. |
| Code switched off / expired / used up with an open order | Rule 2 runs before those checks → buyer can still finish. |
| Switched on while ended / used up | Allowed; status stays; confirmation says so. |
| Admin edits a locked field during a checkout | Trigger refuses the update. |
| Free order fails to activate | Keeps holding, activates on the next visit to its URL; no second free order meanwhile. |
| 100% code without per-user limit | Not allowed (DB check). Amount code ≥ price without a limit: free orders still one per person. |
| Discount leaves Rp 1–9.999 | Raised to Rp 10.000 (or the list price if lower). |
| Free / discounted time, then upgrade | Credit is the unused part of what was paid (§4); free time gives none. |
| Higher plan bought, then an old lower-plan order paid | Added as days of the current plan; no downgrade; pool grows, never resets. |
| Two different orders paid at the same moment | **Existing issue, not new:** `applyPayment` reads then writes the subscription, so one extension can be lost. Fix while building: do the subscription change in one SQL function (`apply_paid_order`) that locks the subscription row. |
| Referrer uses own code | Refused when emails match (best effort); commission only on paid uses, reviewed by a human. |
| Signed out | No quote; code kept. |
| Guessing codes | Quote and checkout need sign-in. Deep codes: generated + limited (policy hint). No custom rate limiter (in-memory limits don't work on serverless). |
| Time zone | WIB dates, exclusive end at next-day 00:00 WIB. |
| Account deleted (manual in Supabase) | Orders and attribution cascade; their uses free up. Accepted. |
| Existing account comes via a link | Attribution with `new_account = false`. |

## 8. API

| Method & path | Who | Purpose |
|---|---|---|
| `POST /api/billing/promo/quote` | signed in | 9 prices with a code for this buyer |
| `POST /api/billing/promo/attach` | signed in | attribution (always 204) |
| `POST /api/billing/checkout` | signed in | + optional `code` |
| `GET /api/me` | signed in | + `creditPool`, `creditFrom` with the subscription, for the switch dialog |
| `GET/POST /api/admin/promo/codes`, `PUT/DELETE …/:id` | admin | codes + stats |
| `GET/POST /api/admin/promo/referrers`, `PUT/DELETE …/:id` | admin | referrers + stats |

## 9. Code layout

- `supabase/migrations/0013_promo_codes.sql` — tables, checks, lock trigger, `promo_holds`,
  `promo_check`, `promo_quote`, `create_promo_order`, `promo_attach` (these four `security definer`,
  because they read `auth.users`, which the service role can't), `credit_pool`/`credit_from` + backfill, stats
  views, grants. Later: `apply_paid_order` (§7).
- `shared/utils/promo.ts` — types, `normalizeCode`, `generateCode`, `codeStatus` (for the admin
  table), WIB date helpers. No price maths.
- `shared/utils/plans.ts` — `switchCredit(sub, plan, now, cap?)`.
- `server/utils/billing.ts` — `KLNP` ids, `syncOrder` order of checks, `applyPayment` stores
  `credit_value`, pro-rata credit, no late downgrade.
- `server/utils/midtrans.ts` — Snap `expiry`.
- `server/repositories/supabase/promoRepository.ts` + interface; `billingRepository` maps new columns
  and the code text for history.
- `server/api/billing/promo/*`, `server/api/admin/promo/*`, `checkout.post.ts`,
  `/api/me` (`creditPool`, `creditFrom`).
- `app/plugins/promo-link.client.ts`, `app/composables/use-promo.ts`, `use-checkout.ts`.
- `app/components/admin/admin-promo*.vue`, `app/pages/admin/promo.vue`.
- Plans page, plan cards, order history; i18n id + en.

## 10. Tests

- Unit (TS): normalisation, generator alphabet, WIB conversions and `codeStatus` at boundaries,
  `switchCredit` pro-rata (free → 0; Lite→Plus→Premium carries value; 12m buyer gets paid × left/365),
  `applyPayment` stores `credit_value` and doesn't downgrade, `syncOrder` routes `KLNP` first, checkout
  saves `redirect_url` before returning and marks failed on provider error.
- SQL in PGlite (Postgres 17 in Node, already used to check this draft; becomes `tests/promo-sql.test.ts`
  with stubbed `auth.users` and roles): price formula cases, every check in
  order, resume / busy / open_elsewhere, concurrent calls for the last slot → one order, lock trigger,
  free-order holding without time limit.
- E2E (fake backend): code field with struck prices; resume after sign-in with a refused code doesn't
  open a payment; admin switch asks confirmation.
- Real sandbox after the migration: 50% code through DOKU; 100% code activates; Midtrans Snap expiry
  limits an already-issued VA; on the real project, `set local role service_role` can call the four
  functions (they're `security definer`).

## 11. Rollout

1. Ship the Midtrans Snap `expiry` change on its own first.
2. Owner runs `0013_promo_codes.sql` in the Supabase SQL Editor.
3. Deploy the module (expects the migration; no fallback detection).

## 12. Open questions for the owner

1. ~~Plan-switch credit~~ — decided: pro-rata of what was actually paid (§4). Fixes today's
   over-credit too.
2. ~~`new_users_only`~~ — decided: included as a per-code switch.
3. ~~Sign-up display~~ — decided: two columns, "Akun baru" and "Akun lama".

## 13. Review log

**Round 1** — free orders couldn't activate; per-user limit bypass with several open checkouts;
limits enforced with a row lock in one DB function; 25 h hold + Midtrans expiry; switch credit by
amount paid; code survives sign-in resume without paying full price silently; attribution information
only; schema checks; FKs restrict; locks from first order or sign-up; quote needs sign-in; no rate
limiter; stats view; exclusive WIB end date. Cut: `new_users_only`, `?ref=`, signed-out preview.

**Round 2** — orders whose payment page was never created no longer hold slots (`redirect_url` saved
before returning; 2-minute grace; `busy`; definite provider errors mark failed); free orders get a
resume URL and hold without time limit; switch credit redesigned as a capped run with `credit_value`
(round-1 rule wasn't implementable) and shown from the server; resume checked before active/date
checks; `open_elsewhere` returns the link; one SQL source for price and checks (`promo_check`,
`promo_quote`), no TS price maths; lock trigger; late lower-plan payments become days, not a
downgrade; `security definer` with `search_path = ''`, explicit grants, account age read in SQL;
normalisation in SQL too; `for no key update`; `promo_holds` defined once; referrer stats view (no
double-counted buyers); 100% codes need a per-user limit; localStorage as the only code source.
Cut: missing-table detection, per-device attach bookkeeping.

**Round 3** — the SQL was executed in PGlite (Postgres 17): migration runs twice without errors; price,
checks, resume/busy/open_elsewhere, free orders, lock trigger, checks, grants and stats behave as
written; concurrency reasoning confirmed (fresh snapshot after the lock; keep `create_promo_order`
volatile). Fixed: functions reading `auth.users` are `security definer` (service role can't read it);
free orders one per person by default (amount codes ≥ price could repeat forever); credit cap moved
from the order "run" (reset by late payments, broken for old orders) to `subscriptions.credit_pool`
with a backfill; `creditCap` on `/api/me`; late free orders convert by list price; `busy` instead of
`used` while an order is being created; ids stripped from quote responses; leftover function privileges
revoked; `referrers.updated_at` trigger; referrer stats complete; `amount = 0 ⇔ KLNP` check. Noted the
existing lost-extension race and its fix.
