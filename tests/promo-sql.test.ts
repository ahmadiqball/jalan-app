import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { beforeAll, describe, expect, it } from 'vitest'

/**
 * The promo rules live in SQL (0013): price, checks in order, limits, holds, locks.
 * Runs the real migrations in an in-memory Postgres 17 with a stub auth schema.
 * PGlite has one connection, so the row lock against concurrent checkouts isn't
 * exercised here; the overselling guard is covered by the order of checks only.
 */
const MIG = (f: string) => readFileSync(new URL(`../supabase/migrations/${f}`, import.meta.url), 'utf8')
let db: PGlite
let n = 0
const uid = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`

async function user(opts: { email?: string; ageHours?: number } = {}) {
  const id = uid()
  await db.query(`insert into auth.users (id, email, created_at) values ($1, $2, now() - make_interval(hours => $3))`, [id, opts.email ?? `${id}@x.test`, opts.ageHours ?? 0])
  return id
}
async function code(sql: Record<string, unknown>) {
  const cols = Object.keys(sql)
  const r = await db.query<{ id: string }>(`insert into public.promo_codes (${cols.join(',')}) values (${cols.map((_, i) => `$${i + 1}`).join(',')}) returning id`, Object.values(sql))
  return r.rows[0]!.id
}
const check = async (c: string, u: string, plan = 'lite', period = '1m', list = 20000) =>
  (await db.query<{ r: Record<string, unknown> }>(`select public.promo_check($1, $2, $3, $4, $5) r`, [c, u, plan, period, list])).rows[0]!.r
const order = async (c: string, u: string, plan = 'lite', period = '1m', list = 20000) => {
  const id = `KLND${++n}`
  return (await db.query<{ r: Record<string, unknown> }>(`select public.create_promo_order($1, $2, $3, $4, $5, $6, $7) r`, [c, u, plan, period, list, id, `KLNP${n}`])).rows[0]!.r
}
const exec = (s: string, p: unknown[] = []) => db.query(s, p)

beforeAll(async () => {
  db = new PGlite()
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create schema auth; create table auth.users (id uuid primary key, email text, created_at timestamptz default now(), raw_app_meta_data jsonb);
    create table public.destinations (id int); create table public.trips (owner_id uuid);`)
  for (const f of ['0007_subscriptions.sql', '0008_subscription_details.sql', '0013_promo_codes.sql']) await db.exec(MIG(f))
  // safe to run again
  await db.exec(MIG('0013_promo_codes.sql'))
}, 30_000)

describe('price', () => {
  it('percent, cap, minimum charge and free', async () => {
    const u = await user()
    await code({ code: 'TENOFF', name: 't', discount_type: 'percent', discount_value: 10 })
    await code({ code: 'CAPPED', name: 't', discount_type: 'percent', discount_value: 20, max_discount: 10000 })
    await code({ code: 'BIGCUT', name: 't', discount_type: 'amount', discount_value: 50000 })
    await code({ code: 'ALLFREE', name: 't', discount_type: 'percent', discount_value: 100, max_uses_per_user: 1 })
    expect(await check('tenoff', u)).toMatchObject({ result: 'ok', amount: 18000, discount: 2000 })
    expect(await check('CAPPED', u, 'plus', '3m', 89000)).toMatchObject({ amount: 79000, discount: 10000 })
    expect(await check('BIG-CUT', u, 'premium', '1m', 59000)).toMatchObject({ amount: 10000, discount: 49000 })
    expect(await check(' allfree ', u)).toMatchObject({ amount: 0, discount: 20000 })
  })
})

describe('checks in order', () => {
  it('not found, own code, off, dates, plans, new users', async () => {
    const owner = await user({ email: 'rina@x.test' })
    const u = await user()
    const ref = (await db.query<{ id: string }>(`insert into public.referrers (name, email) values ('Rina', 'rina@x.test') returning id`)).rows[0]!.id
    await code({ code: 'RINA10', name: 't', discount_type: 'percent', discount_value: 10, referrer_id: ref })
    await code({ code: 'OFFNOW', name: 't', discount_type: 'percent', discount_value: 10, active: false })
    await code({ code: 'LATER', name: 't', discount_type: 'percent', discount_value: 10, starts_at: new Date(Date.now() + 86400_000).toISOString() })
    await code({ code: 'GONE', name: 't', discount_type: 'percent', discount_value: 10, starts_at: '2020-01-01', ends_at: '2020-02-01' })
    await code({ code: 'PREMONLY', name: 't', discount_type: 'percent', discount_value: 10, plans: ['premium'], periods: ['1m'] })
    await code({ code: 'NEWBIE', name: 't', discount_type: 'percent', discount_value: 10, new_users_only: true })
    expect(await check('NOPE', u)).toMatchObject({ result: 'refused', reason: 'not_found' })
    expect(await check('RINA10', owner)).toMatchObject({ reason: 'own_code' })
    expect(await check('RINA10', u)).toMatchObject({ result: 'ok' })
    expect(await check('OFFNOW', u)).toMatchObject({ reason: 'inactive' })
    expect(await check('LATER', u)).toMatchObject({ reason: 'not_started' })
    expect(await check('GONE', u)).toMatchObject({ reason: 'ended' })
    expect(await check('PREMONLY', u)).toMatchObject({ reason: 'not_eligible', plans: ['premium'] })
    expect(await check('PREMONLY', u, 'premium', '1m', 59000)).toMatchObject({ result: 'ok' })
    expect(await check('NEWBIE', u)).toMatchObject({ result: 'ok' })
    await exec(`insert into public.subscriptions (user_id, plan, expires_at) values ($1, 'lite', now() + interval '1 day')`, [u])
    expect(await check('NEWBIE', u)).toMatchObject({ reason: 'not_new' })
  })
})

describe('limits and holds', () => {
  it('per person: resume the same plan, open elsewhere, used; busy while being created', async () => {
    const u = await user()
    await code({ code: 'ONCE', name: 't', discount_type: 'percent', discount_value: 10 })
    const first = await order('ONCE', u)
    expect(first).toMatchObject({ result: 'created', amount: 18000 })
    // no payment page yet: being created
    expect(await check('ONCE', u)).toMatchObject({ result: 'busy' })
    await exec(`update public.billing_orders set redirect_url = 'https://pay/1' where id = $1`, [first.order_id])
    expect(await check('ONCE', u)).toMatchObject({ result: 'resume', redirect_url: 'https://pay/1' })
    expect(await check('ONCE', u, 'plus', '1m', 34000)).toMatchObject({ reason: 'open_elsewhere', plan: 'lite', period: '1m' })
    await exec(`update public.billing_orders set status = 'paid' where id = $1`, [first.order_id])
    expect(await check('ONCE', u)).toMatchObject({ reason: 'used' })
  })

  it('an order whose payment page never opened stops holding after 2 minutes; a stale one after 25 hours', async () => {
    const u = await user()
    await code({ code: 'STALE', name: 't', discount_type: 'percent', discount_value: 10 })
    const o = await order('STALE', u)
    await exec(`update public.billing_orders set created_at = now() - interval '3 minutes' where id = $1`, [o.order_id])
    expect(await check('STALE', u)).toMatchObject({ result: 'ok' })
    const o2 = await order('STALE', u)
    await exec(`update public.billing_orders set redirect_url = 'x', created_at = now() - interval '26 hours' where id = $1`, [o2.order_id])
    expect(await check('STALE', u)).toMatchObject({ result: 'ok' })
  })

  it('total limit counts paid and holding orders across people', async () => {
    await code({ code: 'TWOMAX', name: 't', discount_type: 'percent', discount_value: 10, max_uses: 2 })
    const [a, b, c] = [await user(), await user(), await user()]
    const oa = await order('TWOMAX', a)
    await exec(`update public.billing_orders set status = 'paid' where id = $1`, [oa.order_id])
    expect(await order('TWOMAX', b)).toMatchObject({ result: 'created' })
    expect(await order('TWOMAX', c)).toMatchObject({ reason: 'used_up' })
  })

  it('a free order is once per person unless a limit is set, and its id is KLNP', async () => {
    const u = await user()
    await code({ code: 'FREEAMT', name: 't', discount_type: 'amount', discount_value: 500000, max_uses_per_user: null })
    const o = await order('FREEAMT', u)
    expect(o).toMatchObject({ result: 'created', amount: 0 })
    expect(String(o.order_id)).toMatch(/^KLNP/)
    const row = (await db.query<{ redirect_url: string }>(`select redirect_url from public.billing_orders where id = $1`, [o.order_id])).rows[0]!
    expect(row.redirect_url).toBe(`/langganan/saya?order_id=${o.order_id}`)
    // still holding (free orders always do until activated): the same plan resumes
    expect(await check('FREEAMT', u)).toMatchObject({ result: 'resume' })
    await exec(`update public.billing_orders set status = 'paid' where id = $1`, [o.order_id])
    expect(await check('FREEAMT', u)).toMatchObject({ reason: 'used' })
    // a 50% code with no per-person limit repeats
    await code({ code: 'HALFOFF', name: 't', discount_type: 'percent', discount_value: 50, max_uses_per_user: null })
    for (let i = 0; i < 2; i++) {
      const h = await order('HALFOFF', u, 'plus', '1m', 34000)
      expect(h).toMatchObject({ result: 'created', amount: 17000 })
      await exec(`update public.billing_orders set status = 'paid' where id = $1`, [h.order_id])
    }
  })
})

describe('rules on the tables', () => {
  it('locked fields, 100% codes, free ids, attribution', async () => {
    const u = await user()
    const ref = (await db.query<{ id: string }>(`insert into public.referrers (name) values ('Komunitas') returning id`)).rows[0]!.id
    const id = await code({ code: 'LOCKME', name: 't', discount_type: 'percent', discount_value: 10, referrer_id: ref })
    await exec(`update public.promo_codes set discount_value = 15 where id = $1`, [id]) // unused: allowed
    await exec(`select public.promo_attach('lockme', $1)`, [u])
    const s = (await db.query<{ new_account: boolean }>(`select new_account from public.referral_signups where user_id = $1`, [u])).rows[0]!
    expect(s.new_account).toBe(true)
    await expect(exec(`update public.promo_codes set discount_value = 20 where id = $1`, [id])).rejects.toThrow(/promo_locked/)
    await exec(`update public.promo_codes set name = 'renamed', active = false where id = $1`, [id]) // not locked
    await expect(exec(`insert into public.promo_codes (code, name, discount_type, discount_value, max_uses_per_user) values ('FULL100', 't', 'percent', 100, null)`)).rejects.toThrow()
    await expect(exec(`insert into public.billing_orders (id, user_id, plan, period, amount) values ('KLNDBAD', $1, 'lite', '1m', 0)`, [u])).rejects.toThrow(/billing_orders_free_id/)
    // first referral wins
    const other = await code({ code: 'SECOND', name: 't', discount_type: 'percent', discount_value: 10, referrer_id: ref })
    await exec(`select public.promo_attach('SECOND', $1)`, [u])
    const again = (await db.query<{ promo_code_id: string }>(`select promo_code_id from public.referral_signups where user_id = $1`, [u])).rows[0]!
    expect(again.promo_code_id).toBe(id)
    expect(other).not.toBe(id)
  })

  it('stats count paid uses, buyers, revenue and sign-ups per referrer', async () => {
    const ref = (await db.query<{ id: string }>(`insert into public.referrers (name) values ('Stats') returning id`)).rows[0]!.id
    await code({ code: 'STATA', name: 't', discount_type: 'percent', discount_value: 10, referrer_id: ref, max_uses_per_user: null })
    await code({ code: 'STATB', name: 't', discount_type: 'amount', discount_value: 5000, referrer_id: ref })
    const [a, b] = [await user(), await user({ ageHours: 100 })]
    for (const [c, u] of [['STATA', a], ['STATA', a], ['STATB', b]] as const) {
      const o = await order(c, u)
      await exec(`update public.billing_orders set status = 'paid' where id = $1`, [o.order_id])
    }
    const r = (await db.query<Record<string, unknown>>(`select * from public.promo_referrer_stats where referrer_id = $1`, [ref])).rows[0]!
    expect(r).toMatchObject({ codes: 2, paid_uses: 3, buyers: 2, revenue: 18000 * 2 + 15000, discount_given: 2000 * 2 + 5000, signups: 2, new_accounts: 1 })
  })
})
