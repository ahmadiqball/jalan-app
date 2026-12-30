-- Brevo unsubscribe hook (docs/email-setup.md): Brevo reports unsubscribes by
-- email address only, so the server needs the account that owns that email.
-- Server-only (service_role); not reachable from the browser.
create or replace function public.user_id_by_email(p_email text) returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select id from auth.users where lower(email) = lower(trim(p_email)) limit 1;
$$;

revoke all on function public.user_id_by_email(text) from public, anon, authenticated;
grant execute on function public.user_id_by_email(text) to service_role;

-- One-off emails already sent (welcome email, docs/email-setup.md). The primary
-- key makes "send once" safe when several requests race: only the request whose
-- insert lands sends. Server-only: RLS on, no policies.
create table if not exists public.sent_emails (
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null,
  sent_at timestamptz not null default now(),
  primary key (user_id, kind)
);
alter table public.sent_emails enable row level security;
