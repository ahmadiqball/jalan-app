-- Email choices: newsletter and promos, each opted in on its own (docs/legal-consent.md).
-- Both start off. Every change is logged with where it came from and the policy
-- version it was given under, as proof of consent (UU PDP). Rows go with the account.
-- Written only through the service role; RLS deny-all like the other tables.

create table if not exists public.email_preferences (
  user_id     uuid primary key references auth.users (id) on delete cascade,
  newsletter  boolean not null default false,
  promos      boolean not null default false,
  updated_at  timestamptz not null default now()
);

create table if not exists public.email_consent_log (
  id              bigserial primary key,
  user_id         uuid not null references auth.users (id) on delete cascade,
  topic           text not null check (topic in ('newsletter', 'promos')),
  granted         boolean not null,
  source          text not null,
  policy_version  text not null,
  created_at      timestamptz not null default now()
);

create index if not exists email_consent_log_user on public.email_consent_log (user_id, created_at desc);
-- who to send a campaign to, read at send time
create index if not exists email_preferences_newsletter on public.email_preferences (user_id) where newsletter;
create index if not exists email_preferences_promos on public.email_preferences (user_id) where promos;

alter table public.email_preferences enable row level security;
alter table public.email_consent_log enable row level security;

-- Change one or both topics (null = leave as is); logs only real changes. Returns the result.
create or replace function public.set_email_prefs(
  p_user uuid, p_newsletter boolean, p_promos boolean, p_source text, p_version text
) returns jsonb
language plpgsql
as $$
declare
  cur public.email_preferences;
  nl boolean;
  pr boolean;
begin
  insert into public.email_preferences (user_id) values (p_user) on conflict (user_id) do nothing;
  select * into cur from public.email_preferences where user_id = p_user for update;
  nl := coalesce(p_newsletter, cur.newsletter);
  pr := coalesce(p_promos, cur.promos);

  if nl is distinct from cur.newsletter then
    insert into public.email_consent_log (user_id, topic, granted, source, policy_version) values (p_user, 'newsletter', nl, p_source, p_version);
  end if;
  if pr is distinct from cur.promos then
    insert into public.email_consent_log (user_id, topic, granted, source, policy_version) values (p_user, 'promos', pr, p_source, p_version);
  end if;
  if nl is distinct from cur.newsletter or pr is distinct from cur.promos then
    update public.email_preferences set newsletter = nl, promos = pr, updated_at = now() where user_id = p_user;
  end if;

  return jsonb_build_object('newsletter', nl, 'promos', pr);
end;
$$;

revoke all on public.email_preferences from anon, authenticated;
revoke all on public.email_consent_log from anon, authenticated;
revoke all on function public.set_email_prefs(uuid, boolean, boolean, text, text) from public, anon, authenticated;
grant select, insert, update, delete on public.email_preferences to service_role;
grant select, insert, delete on public.email_consent_log to service_role;
grant usage, select on sequence public.email_consent_log_id_seq to service_role;
grant execute on function public.set_email_prefs(uuid, boolean, boolean, text, text) to service_role;
