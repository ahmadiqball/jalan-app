-- 0011 let team-made email accounts through when app_metadata.team_account was
-- set, but Supabase writes custom app_metadata after inserting the user row, so
-- the trigger never sees it and every team account was refused too.
--
-- Team accounts are now listed by email in a table only the service role can
-- write (RLS on, no policies). To create one: insert its email here, then
-- create the user with the service key. Google sign-ups are unaffected (their
-- provider is "google"), and so are existing users and password changes.

create table if not exists public.team_emails (
  email      text primary key,
  note       text,
  created_at timestamptz not null default now()
);
alter table public.team_emails enable row level security;

-- the Midtrans payment reviewer, created before this table existed
insert into public.team_emails (email, note)
values ('midtrans.review@example.com', 'Midtrans payment review')
on conflict (email) do nothing;

create or replace function public.kelana_google_only_signup()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(new.raw_app_meta_data ->> 'provider', '') = 'email'
     and not exists (select 1 from public.team_emails t where t.email = lower(new.email)) then
    raise exception 'New Kelana accounts are created with Google'
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;
