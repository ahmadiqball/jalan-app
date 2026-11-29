-- Clicks on Barang buy links (/go/:id). One row per click, no user data:
-- just which catalog item and when. Written via Nitro with the service-role
-- key; RLS deny-all like the other tables.

create table if not exists public.affiliate_clicks (
  id          bigserial primary key,
  rec_id      text not null,
  created_at  timestamptz not null default now()
);

create index if not exists affiliate_clicks_rec_time on public.affiliate_clicks (rec_id, created_at desc);

alter table public.affiliate_clicks enable row level security;
