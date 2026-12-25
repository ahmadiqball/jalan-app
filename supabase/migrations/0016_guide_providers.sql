-- Rental and open trip providers per destination (tab "Rental & open trip" in Kurasi).
-- One row per provider. Its pictures (a rental's pricelists, an open trip's posters)
-- are a jsonb list: [{ "id", "name", "image", "until": "YYYY-MM-DD" | null }].
-- Written only through the service role; RLS deny-all like the other tables.

create table if not exists public.guide_providers (
  id              text primary key,
  destination_id  text not null references public.destinations(id) on delete cascade,
  kind            text not null check (kind in ('rental', 'open_trip')),
  name            text not null,
  photo           text,                              -- round profile photo; null = initials
  whatsapp        text not null,                     -- digits with country code: 6281234567890
  items           jsonb not null default '[]'::jsonb check (jsonb_typeof(items) = 'array'),
  published       boolean not null default false,
  uploaded_at     timestamptz not null default now(), -- last time a picture was added or replaced
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index if not exists guide_providers_destination_idx on public.guide_providers (destination_id);

alter table public.guide_providers enable row level security;
