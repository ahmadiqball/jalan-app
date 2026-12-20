import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { beforeAll, describe, expect, it } from 'vitest'
import { parsePrefsPatch } from '../shared/utils/legal'

/** Email choices (0015): saved and logged in one SQL call, both off until changed. */
const MIG = readFileSync(new URL('../supabase/migrations/0015_email_consent.sql', import.meta.url), 'utf8')
let db: PGlite
let n = 0
async function user() {
  const id = `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`
  await db.query('insert into auth.users (id) values ($1)', [id])
  return id
}
const set = async (u: string, nl: boolean | null, pr: boolean | null) =>
  (await db.query<{ r: Record<string, boolean> }>(`select public.set_email_prefs($1, $2, $3, 'akun', 'v1') r`, [u, nl, pr])).rows[0]!.r
const log = async (u: string) =>
  (await db.query<{ topic: string; granted: boolean; source: string; policy_version: string }>('select topic, granted, source, policy_version from public.email_consent_log where user_id = $1 order by id', [u])).rows

beforeAll(async () => {
  db = new PGlite()
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create schema auth; create table auth.users (id uuid primary key);`)
  await db.exec(MIG)
})

describe('set_email_prefs', () => {
  it('starts off and logs only real changes, each topic on its own', async () => {
    const u = await user()
    expect(await set(u, null, null)).toEqual({ newsletter: false, promos: false })
    expect(await log(u)).toEqual([])

    expect(await set(u, true, null)).toEqual({ newsletter: true, promos: false })
    expect(await set(u, true, null)).toEqual({ newsletter: true, promos: false }) // same again: no new row
    expect(await set(u, null, true)).toEqual({ newsletter: true, promos: true })
    expect(await set(u, false, null)).toEqual({ newsletter: false, promos: true })
    expect(await log(u)).toEqual([
      { topic: 'newsletter', granted: true, source: 'akun', policy_version: 'v1' },
      { topic: 'promos', granted: true, source: 'akun', policy_version: 'v1' },
      { topic: 'newsletter', granted: false, source: 'akun', policy_version: 'v1' },
    ])
  })

  it('goes away with the account', async () => {
    const u = await user()
    await set(u, true, true)
    await db.query('delete from auth.users where id = $1', [u])
    const left = await db.query('select 1 from public.email_preferences where user_id = $1 union all select 1 from public.email_consent_log where user_id = $1', [u])
    expect(left.rows).toEqual([])
  })
})

describe('parsePrefsPatch', () => {
  it('takes known topics with true or false only', () => {
    expect(parsePrefsPatch({ newsletter: true })).toEqual({ newsletter: true })
    expect(parsePrefsPatch({ newsletter: false, promos: true })).toEqual({ newsletter: false, promos: true })
    for (const bad of [null, [], 'x', {}, { newsletter: 'yes' }, { newsletter: 1 }, { spam: true }, { promos: true, other: false }]) expect(parsePrefsPatch(bad)).toBeNull()
  })
})
