-- Promo and referral codes (design: docs/promo-referral.md).
-- A referrer is a person or partner who brings people in; each can have several
-- codes. A code without a referrer is a plain promo. Kelana applies the discount
-- before the payment is created, so DOKU / Midtrans simply charge the lower amount.
-- Price, checks and limits live only here (promo_check); the server and the
-- plans-page preview both call it. RLS deny-all; only the service role uses these.

-- ---------------------------------------------------------------- tables

create table if not exists public.referrers (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 1 and 80),
  email       text check (email is null or (email = lower(email) and email like '%_@_%')),
  phone       text check (phone is null or char_length(phone) <= 30),
  socials     jsonb not null default '{}'::jsonb,   -- { instagram, tiktok, x, threads, youtube }, no '@'
  note        text check (note is null or char_length(note) <= 500),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
alter table public.referrers enable row level security;

create table if not exists public.promo_codes (
  id                 uuid primary key default gen_random_uuid(),
  code               text not null unique check (code ~ '^[A-Z0-9]{4,24}$'),
  name               text not null check (char_length(name) between 1 and 80),
  referrer_id        uuid references public.referrers (id) on delete restrict,
  discount_type      text not null check (discount_type in ('percent', 'amount')),
  discount_value     int not null check (discount_value > 0),
  max_discount       int check (max_discount is null or max_discount > 0),
  plans              text[] check (plans is null or (cardinality(plans) > 0 and plans <@ array['lite', 'plus', 'premium'])),
  periods            text[] check (periods is null or (cardinality(periods) > 0 and periods <@ array['1m', '3m', '12m'])),
  starts_at          timestamptz,   -- inclusive; 00:00 WIB of the first day
  ends_at            timestamptz,   -- exclusive; 00:00 WIB of the day after the last day
  max_uses           int check (max_uses is null or max_uses > 0),
  max_uses_per_user  int default 1 check (max_uses_per_user is null or max_uses_per_user > 0),
  new_users_only     boolean not null default false,  -- only people who never had a plan or a paid order
  active             boolean not null default true,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  check (discount_type <> 'percent' or discount_value <= 100),
  check (discount_type <> 'amount' or discount_value >= 1000),
  check (discount_type = 'percent' or max_discount is null),
  check (not (discount_type = 'percent' and discount_value = 100) or max_uses_per_user is not null),
  check (ends_at is null or starts_at is null or ends_at > starts_at)
);
create index if not exists promo_codes_referrer_idx on public.promo_codes (referrer_id);
alter table public.promo_codes enable row level security;

-- First referral code a person brings (a link after sign-in, or their first
-- checkout with a code, paid or not). Information only.
create table if not exists public.referral_signups (
  user_id        uuid primary key references auth.users (id) on delete cascade,
  promo_code_id  uuid not null references public.promo_codes (id) on delete restrict,
  new_account    boolean not null,   -- account created <= 24 h before
  created_at     timestamptz not null default now()
);
create index if not exists referral_signups_code_idx on public.referral_signups (promo_code_id);
alter table public.referral_signups enable row level security;

-- `amount` stays what is charged; list_amount = amount + discount_amount.
alter table public.billing_orders add column if not exists promo_code_id uuid references public.promo_codes (id) on delete restrict;
alter table public.billing_orders add column if not exists list_amount int;
alter table public.billing_orders add column if not exists discount_amount int not null default 0;
alter table public.billing_orders add column if not exists redirect_url text;
alter table public.billing_orders add column if not exists credit_value int not null default 0;  -- switch credit given on activation (rupiah)
do $$ begin
  alter table public.billing_orders add constraint billing_orders_discount_ok check (
    discount_amount >= 0 and credit_value >= 0
    and (list_amount is null or list_amount = amount + discount_amount)
    and (promo_code_id is null or list_amount is not null)
  );
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.billing_orders add constraint billing_orders_free_id check ((amount = 0) = (id like 'KLNP%'));
exception when duplicate_object then null; end $$;

-- Plan-switch credit is pro-rata of what was actually paid (docs §4):
--   credit now = credit_pool × time left / (expires_at − credit_from)
-- credit_pool = rupiah paid for the current term (plus credit carried in), credit_from = when
-- that term's value started. Every purchase rebases both. null pool = nothing paid (grace,
-- admin grants, free codes) → no credit.
-- Backfill: the latest paid order's amount, from when it was paid.
alter table public.subscriptions add column if not exists credit_pool int check (credit_pool is null or credit_pool >= 0);
alter table public.subscriptions add column if not exists credit_from timestamptz;
update public.subscriptions s set credit_pool = o.amount, credit_from = coalesce(o.paid_at, o.created_at)
from (
  select distinct on (user_id) user_id, amount, paid_at, created_at from public.billing_orders
  where status = 'paid' order by user_id, coalesce(paid_at, created_at) desc
) o
where o.user_id = s.user_id and s.credit_pool is null and s.expires_at > now();

create index if not exists billing_orders_promo_idx on public.billing_orders (promo_code_id, status, created_at);
create index if not exists billing_orders_user_promo_idx on public.billing_orders (user_id, promo_code_id);

-- ---------------------------------------------------------------- rules

-- Can someone still pay this order? Free orders always (they activate on the next
-- visit); paid ones while their payment page lives; anything for 2 min while it's
-- being created. An order whose payment page was never made holds nothing.
create or replace function public.promo_holds(o public.billing_orders) returns boolean
language sql stable set search_path = '' as $$
  select o.status = 'pending' and (
    o.id like 'KLNP%'
    or (o.redirect_url is not null and o.created_at > now() - interval '25 hours')
    or o.created_at > now() - interval '2 minutes'
  )
$$;

create or replace function public.promo_normalize(p text) returns text
language sql immutable set search_path = '' as $$ select upper(regexp_replace(coalesce(p, ''), '[\s-]', '', 'g')) $$;

-- Locked fields can't change once an order or attribution uses the code.
create or replace function public.promo_codes_lock() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (new.code, new.discount_type, new.discount_value, new.max_discount, new.referrer_id)
     is distinct from (old.code, old.discount_type, old.discount_value, old.max_discount, old.referrer_id)
     and (exists (select 1 from public.billing_orders where promo_code_id = old.id)
          or exists (select 1 from public.referral_signups where promo_code_id = old.id)) then
    raise exception 'promo_locked' using errcode = 'P0001';
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists promo_codes_lock on public.promo_codes;
create trigger promo_codes_lock before update on public.promo_codes for each row execute function public.promo_codes_lock();

create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$ begin new.updated_at := now(); return new; end $$;
drop trigger if exists referrers_touch on public.referrers;
create trigger referrers_touch before update on public.referrers for each row execute function public.touch_updated_at();

-- Price and checks for one buyer, plan and period (docs §4, §5). No writes.
-- { result: ok, code_id, referrer_id, amount, discount } | { result: resume, order_id, redirect_url, amount, discount }
-- | { result: busy } | { result: refused, reason, ... }
create or replace function public.promo_check(
  p_code text, p_user uuid, p_plan text, p_period text, p_list int, p_min_charge int default 10000
) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  c public.promo_codes%rowtype;
  o public.billing_orders%rowtype;
  buyer_email text;
  ref_email text;
  own_taken int;
  all_taken int;
  v_discount int;
  v_amount int;
  per_user int;
begin
  select * into c from public.promo_codes where code = public.promo_normalize(p_code);
  if not found then return jsonb_build_object('result', 'refused', 'reason', 'not_found'); end if;

  -- 2: finish an order already opened for this plan + period, whatever happened to the code since
  select * into o from public.billing_orders b
   where b.user_id = p_user and b.promo_code_id = c.id and b.plan = p_plan and b.period = p_period and public.promo_holds(b)
   order by b.created_at desc limit 1;
  if found then
    if o.redirect_url is null then return jsonb_build_object('result', 'busy'); end if;
    return jsonb_build_object('result', 'resume', 'order_id', o.id, 'redirect_url', o.redirect_url, 'amount', o.amount, 'discount', o.discount_amount);
  end if;

  if c.referrer_id is not null then
    select lower(email) into buyer_email from auth.users where id = p_user;
    select email into ref_email from public.referrers where id = c.referrer_id;
    if ref_email is not null and ref_email = buyer_email then return jsonb_build_object('result', 'refused', 'reason', 'own_code'); end if;
  end if;
  if not c.active then return jsonb_build_object('result', 'refused', 'reason', 'inactive'); end if;
  if c.starts_at is not null and now() < c.starts_at then return jsonb_build_object('result', 'refused', 'reason', 'not_started', 'starts_at', c.starts_at); end if;
  if c.ends_at is not null and now() >= c.ends_at then return jsonb_build_object('result', 'refused', 'reason', 'ended'); end if;
  if (c.plans is not null and not p_plan = any (c.plans)) or (c.periods is not null and not p_period = any (c.periods)) then
    return jsonb_build_object('result', 'refused', 'reason', 'not_eligible', 'plans', c.plans, 'periods', c.periods);
  end if;
  if c.new_users_only and (
    exists (select 1 from public.billing_orders b where b.user_id = p_user and b.status = 'paid')
    or exists (select 1 from public.subscriptions su where su.user_id = p_user)
  ) then return jsonb_build_object('result', 'refused', 'reason', 'not_new'); end if;

  v_discount := case when c.discount_type = 'percent' then floor(p_list::numeric * c.discount_value / 100)::int else c.discount_value end;
  v_discount := least(v_discount, coalesce(c.max_discount, v_discount), p_list);
  v_amount := p_list - v_discount;
  if v_amount > 0 and v_amount < p_min_charge then v_amount := least(p_min_charge, p_list); v_discount := p_list - v_amount; end if;
  -- a free order is one per person unless the admin set a limit
  per_user := coalesce(c.max_uses_per_user, case when v_amount = 0 then 1 end);

  select count(*) into own_taken from public.billing_orders b
   where b.user_id = p_user and b.promo_code_id = c.id and (b.status = 'paid' or public.promo_holds(b));
  if per_user is not null and own_taken >= per_user then
    -- one still being created (no payment page yet): ask to wait, not "already used"
    if exists (select 1 from public.billing_orders b where b.user_id = p_user and b.promo_code_id = c.id
               and public.promo_holds(b) and b.redirect_url is null) then
      return jsonb_build_object('result', 'busy');
    end if;
    select * into o from public.billing_orders b
     where b.user_id = p_user and b.promo_code_id = c.id and public.promo_holds(b) and b.redirect_url is not null
     order by b.created_at desc limit 1;
    if found then
      return jsonb_build_object('result', 'refused', 'reason', 'open_elsewhere', 'order_id', o.id, 'plan', o.plan, 'period', o.period, 'redirect_url', o.redirect_url);
    end if;
    return jsonb_build_object('result', 'refused', 'reason', 'used');
  end if;
  select count(*) into all_taken from public.billing_orders b
   where b.promo_code_id = c.id and (b.status = 'paid' or public.promo_holds(b));
  if c.max_uses is not null and all_taken >= c.max_uses then return jsonb_build_object('result', 'refused', 'reason', 'used_up'); end if;

  return jsonb_build_object('result', 'ok', 'code_id', c.id, 'referrer_id', c.referrer_id, 'amount', v_amount, 'discount', v_discount);
end $$;

-- The plans-page preview: promo_check for every plan x period. p_prices = { "lite": { "1m": 20000, ... }, ... }
create or replace function public.promo_quote(p_code text, p_user uuid, p_prices jsonb, p_min_charge int default 10000) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  pl text; pe text; out jsonb := '{}'::jsonb;
begin
  for pl in select jsonb_object_keys(p_prices) loop
    for pe in select jsonb_object_keys(p_prices -> pl) loop
      out := jsonb_set(out, array[pl], coalesce(out -> pl, '{}'::jsonb) || jsonb_build_object(pe,
        public.promo_check(p_code, p_user, pl, pe, (p_prices -> pl ->> pe)::int, p_min_charge)));
    end loop;
  end loop;
  return out;
end $$;

-- Checkout with a code: lock the code row, run promo_check, insert the order (and
-- the attribution), all in this one transaction, so limits can't be oversold.
-- Under READ COMMITTED each statement after the lock sees the previous holder's commit:
-- `chk := promo_check(...)` takes a fresh snapshot after the lock is granted, and the
-- stable promo_check runs all its counts on that snapshot. Keep this function volatile
-- and keep the lock here (not inside promo_check), or limits can be oversold.
create or replace function public.create_promo_order(
  p_code text, p_user uuid, p_plan text, p_period text, p_list int,
  p_order_id text, p_free_order_id text, p_min_charge int default 10000
) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  chk jsonb;
  v_id text;
  v_amount int;
  v_new boolean;
begin
  perform 1 from public.promo_codes where code = public.promo_normalize(p_code) for no key update;
  chk := public.promo_check(p_code, p_user, p_plan, p_period, p_list, p_min_charge);
  if chk ->> 'result' <> 'ok' then return chk; end if;

  v_amount := (chk ->> 'amount')::int;
  v_id := case when v_amount = 0 then p_free_order_id else p_order_id end;
  insert into public.billing_orders (id, user_id, plan, period, amount, list_amount, discount_amount, promo_code_id, redirect_url)
  values (v_id, p_user, p_plan, p_period, v_amount, p_list, (chk ->> 'discount')::int, (chk ->> 'code_id')::uuid,
          case when v_amount = 0 then '/langganan/saya?order_id=' || v_id end);

  if chk ->> 'referrer_id' is not null then
    select created_at > now() - interval '24 hours' into v_new from auth.users where id = p_user;
    insert into public.referral_signups (user_id, promo_code_id, new_account)
    values (p_user, (chk ->> 'code_id')::uuid, coalesce(v_new, false))
    on conflict (user_id) do nothing;
  end if;

  return jsonb_build_object('result', 'created', 'order_id', v_id, 'amount', v_amount, 'discount', (chk ->> 'discount')::int);
end $$;

-- Attribution from a shared link (always succeeds quietly; first code wins).
create or replace function public.promo_attach(p_code text, p_user uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare
  c public.promo_codes%rowtype;
  buyer_email text; ref_email text; v_new boolean;
begin
  select * into c from public.promo_codes where code = public.promo_normalize(p_code);
  if not found or c.referrer_id is null or not c.active
     or (c.starts_at is not null and now() < c.starts_at) or (c.ends_at is not null and now() >= c.ends_at) then return; end if;
  select lower(email), created_at > now() - interval '24 hours' into buyer_email, v_new from auth.users where id = p_user;
  select email into ref_email from public.referrers where id = c.referrer_id;
  if ref_email is not null and ref_email = buyer_email then return; end if;
  insert into public.referral_signups (user_id, promo_code_id, new_account)
  values (p_user, c.id, coalesce(v_new, false)) on conflict (user_id) do nothing;
end $$;

-- ---------------------------------------------------------------- stats

create or replace view public.promo_code_stats with (security_invoker = true) as
select
  c.id as promo_code_id,
  count(o.id) filter (where o.status = 'paid')                          as paid_uses,
  count(distinct o.user_id) filter (where o.status = 'paid')            as buyers,
  count(o.id) filter (where public.promo_holds(o))                      as holding,
  coalesce(sum(o.amount) filter (where o.status = 'paid'), 0)           as revenue,
  coalesce(sum(o.discount_amount) filter (where o.status = 'paid'), 0)  as discount_given,
  (select count(*) from public.referral_signups s where s.promo_code_id = c.id)                    as signups,
  (select count(*) from public.referral_signups s where s.promo_code_id = c.id and s.new_account)  as new_accounts,
  count(o.id) > 0 or exists (select 1 from public.referral_signups s where s.promo_code_id = c.id) as locked
from public.promo_codes c
left join public.billing_orders o on o.promo_code_id = c.id
group by c.id;

create or replace view public.promo_referrer_stats with (security_invoker = true) as
select
  r.id as referrer_id,
  (select count(*) from public.promo_codes c where c.referrer_id = r.id)                         as codes,
  count(o.id) filter (where o.status = 'paid')                                                   as paid_uses,
  count(distinct o.user_id) filter (where o.status = 'paid')                                     as buyers,
  coalesce(sum(o.amount) filter (where o.status = 'paid'), 0)                                    as revenue,
  coalesce(sum(o.discount_amount) filter (where o.status = 'paid'), 0)                           as discount_given,
  count(o.id) filter (where public.promo_holds(o))                                               as holding,
  (select count(*) from public.referral_signups s join public.promo_codes c on c.id = s.promo_code_id where c.referrer_id = r.id) as signups,
  (select count(*) from public.referral_signups s join public.promo_codes c on c.id = s.promo_code_id where c.referrer_id = r.id and s.new_account) as new_accounts
from public.referrers r
left join public.promo_codes pc on pc.referrer_id = r.id
left join public.billing_orders o on o.promo_code_id = pc.id
group by r.id;

-- ---------------------------------------------------------------- access

revoke all on function public.promo_holds(public.billing_orders), public.promo_normalize(text), public.promo_codes_lock(), public.touch_updated_at() from public, anon, authenticated;
revoke all on public.promo_code_stats, public.promo_referrer_stats from anon, authenticated;
revoke all on function public.promo_check(text, uuid, text, text, int, int) from public, anon, authenticated;
revoke all on function public.promo_quote(text, uuid, jsonb, int) from public, anon, authenticated;
revoke all on function public.create_promo_order(text, uuid, text, text, int, text, text, int) from public, anon, authenticated;
revoke all on function public.promo_attach(text, uuid) from public, anon, authenticated;
grant execute on function public.promo_check(text, uuid, text, text, int, int) to service_role;
grant execute on function public.promo_quote(text, uuid, jsonb, int) to service_role;
grant execute on function public.create_promo_order(text, uuid, text, text, int, text, text, int) to service_role;
grant execute on function public.promo_attach(text, uuid) to service_role;
grant select on public.promo_code_stats, public.promo_referrer_stats to service_role;
