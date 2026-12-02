-- New accounts are made with Google. Email + password is only a second way
-- into an existing account (set on /akun), so Supabase's public email sign-up
-- endpoint is closed here. Accounts the team creates on purpose (e.g. a payment
-- reviewer) are allowed by setting app_metadata.team_account = true, which only
-- the service role can set; user-supplied metadata can't.
--
-- Google sign-ups (provider "google") and password changes on existing
-- accounts are not affected: this only runs when a new user row is inserted.

create or replace function public.kelana_google_only_signup()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(new.raw_app_meta_data ->> 'provider', '') = 'email'
     and coalesce(new.raw_app_meta_data ->> 'team_account', '') <> 'true' then
    raise exception 'New Kelana accounts are created with Google'
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists kelana_google_only_signup on auth.users;
create trigger kelana_google_only_signup
  before insert on auth.users
  for each row execute function public.kelana_google_only_signup();
