-- English copy for Kurasi Kelana, written by the team (not machine translated).
-- One jsonb per row: { field: { text, src } }, where src is the Indonesian the
-- English was written from (the admin flags it when the Indonesian changes).
-- Rows without English keep working before and after this migration.

alter table public.destinations add column if not exists en jsonb;
alter table public.places add column if not exists en jsonb;
