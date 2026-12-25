import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { beforeAll, expect, it } from 'vitest'

/** Runs the real migration 0016 on the real 0003 tables in an in-memory Postgres. */
const MIG = (f: string) => readFileSync(new URL(`../supabase/migrations/${f}`, import.meta.url), 'utf8')
let db: PGlite
beforeAll(async () => {
  db = new PGlite()
  await db.exec('create role anon')
  await db.exec(MIG('0003_guides.sql'))
  await db.exec(`insert into public.destinations (id, slug, name) values ('dest-lombok', 'lombok', 'Lombok')`)
  await db.exec(MIG('0016_guide_providers.sql'))
  // safe to run again
  await db.exec(MIG('0016_guide_providers.sql'))
}, 30_000)

const add = (id: string, kind = 'rental', dest = 'dest-lombok', items = '[]') =>
  db.query('insert into public.guide_providers (id, destination_id, kind, name, whatsapp, items) values ($1, $2, $3, $4, $5, $6)', [id, dest, kind, 'Contoh', '6281200000001', items])

it('stores providers, only of known kinds and existing destinations', async () => {
  await add('p1')
  await add('p2', 'open_trip', 'dest-lombok', '[{"id":"a","name":"Gili","image":"/a.webp"}]')
  await expect(add('p3', 'hotel')).rejects.toThrow()
  await expect(add('p4', 'rental', 'dest-x')).rejects.toThrow()
  await expect(add('p5', 'rental', 'dest-lombok', '{}')).rejects.toThrow()
})
it('starts hidden, is closed to the browser key, and goes with its destination', async () => {
  expect((await db.query('select published from public.guide_providers where id = $1', ['p1'])).rows).toEqual([{ published: false }])
  await db.exec('grant usage on schema public to anon; grant select on public.guide_providers to anon; set role anon')
  expect((await db.query('select * from public.guide_providers')).rows).toEqual([])
  await db.exec('reset role')
  await db.exec(`delete from public.destinations where id = 'dest-lombok'`)
  expect((await db.query('select * from public.guide_providers')).rows).toEqual([])
})
