-- Promo & referral: every count per month (WIB), commission per partner, and the
-- transfers paid out to them. Run after 0013. Safe to run more than once.
--
-- Commission: a partner has a commission percent. Each order with one of their codes
-- remembers the percent at the time it was placed (billing_orders.commission_percent),
-- so a later change doesn't rewrite past months. Orders placed before the partner had
-- a percent use the partner's current one. Commission per paid order =
-- floor(amount paid × percent / 100); free orders earn nothing.
-- A month is the calendar month in WIB of when the order was paid (sign-ups: when they
-- came; transfers: the month the admin says the transfer is for).

alter table public.referrers add column if not exists commission_percent numeric(5,2)
  check (commission_percent is null or (commission_percent >= 0 and commission_percent <= 100));
alter table public.billing_orders add column if not exists commission_percent numeric(5,2)
  check (commission_percent is null or (commission_percent >= 0 and commission_percent <= 100));

create table if not exists public.referral_payouts (
  id           uuid primary key default gen_random_uuid(),
  referrer_id  uuid not null references public.referrers (id) on delete restrict,
  month        date not null check (extract(day from month) = 1),   -- the month it pays for
  amount       int not null check (amount > 0),
  paid_on      date not null,                                        -- when the money was sent
  method       text check (method is null or char_length(method) <= 60),        -- e.g. BCA, GoPay
  reference    text check (reference is null or char_length(reference) <= 120), -- transfer number
  note         text check (note is null or char_length(note) <= 300),
  created_by   text,
  created_at   timestamptz not null default now()
);
create index if not exists referral_payouts_referrer_idx on public.referral_payouts (referrer_id, month);
alter table public.referral_payouts enable row level security;

create or replace function public.wib_month(ts timestamptz) returns date
language sql immutable set search_path = '' as $$ select date_trunc('month', ts at time zone 'Asia/Jakarta')::date $$;

-- Checkout with a code (same as 0013) plus the commission percent snapshot.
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
  v_pct numeric(5,2);
begin
  perform 1 from public.promo_codes where code = public.promo_normalize(p_code) for no key update;
  chk := public.promo_check(p_code, p_user, p_plan, p_period, p_list, p_min_charge);
  if chk ->> 'result' <> 'ok' then return chk; end if;

  v_amount := (chk ->> 'amount')::int;
  v_id := case when v_amount = 0 then p_free_order_id else p_order_id end;
  if chk ->> 'referrer_id' is not null then
    select commission_percent into v_pct from public.referrers where id = (chk ->> 'referrer_id')::uuid;
  end if;
  insert into public.billing_orders (id, user_id, plan, period, amount, list_amount, discount_amount, promo_code_id, redirect_url, commission_percent)
  values (v_id, p_user, p_plan, p_period, v_amount, p_list, (chk ->> 'discount')::int, (chk ->> 'code_id')::uuid,
          case when v_amount = 0 then '/langganan/saya?order_id=' || v_id end, v_pct);

  if chk ->> 'referrer_id' is not null then
    select created_at > now() - interval '24 hours' into v_new from auth.users where id = p_user;
    insert into public.referral_signups (user_id, promo_code_id, new_account)
    values (p_user, (chk ->> 'code_id')::uuid, coalesce(v_new, false))
    on conflict (user_id) do nothing;
  end if;

  return jsonb_build_object('result', 'created', 'order_id', v_id, 'amount', v_amount, 'discount', (chk ->> 'discount')::int);
end $$;

-- Paid orders with their WIB month, partner and commission. One definition for every report.
create or replace view public.paid_orders_monthly with (security_invoker = true) as
select
  o.id, o.user_id, o.plan, o.amount, o.discount_amount, o.promo_code_id, c.referrer_id,
  public.wib_month(coalesce(o.paid_at, o.created_at)) as month,
  case when c.referrer_id is null then 0
       else floor(o.amount * coalesce(o.commission_percent, r.commission_percent, 0) / 100)::int end as commission
from public.billing_orders o
left join public.promo_codes c on c.id = o.promo_code_id
left join public.referrers r on r.id = c.referrer_id
where o.status = 'paid';

-- Every count for one month (p_month = first day of a WIB month), or all time (null).
-- { months: [newest first], summary: {...}, codes: { id: {...} }, referrers: { id: {...} } }
create or replace function public.promo_report(p_month date default null) returns jsonb
language sql stable set search_path = '' as $$
  with o as (select * from public.paid_orders_monthly where p_month is null or month = p_month),
  s as (
    select s.user_id, s.promo_code_id, s.new_account, c.referrer_id
    from public.referral_signups s join public.promo_codes c on c.id = s.promo_code_id
    where p_month is null or public.wib_month(s.created_at) = p_month
  ),
  p as (select referrer_id, amount from public.referral_payouts where p_month is null or month = p_month)
  select jsonb_build_object(
    'months', coalesce((
      select jsonb_agg(m order by m desc) from (
        select month as m from public.paid_orders_monthly
        union select public.wib_month(created_at) from public.referral_signups
        union select month from public.referral_payouts
      ) x), '[]'::jsonb),
    'summary', (
      select jsonb_build_object(
        'orders', count(*), 'buyers', count(distinct user_id), 'revenue', coalesce(sum(amount), 0),
        'codeOrders', count(*) filter (where promo_code_id is not null),
        'codeRevenue', coalesce(sum(amount) filter (where promo_code_id is not null), 0),
        'discount', coalesce(sum(discount_amount), 0), 'commission', coalesce(sum(commission), 0),
        'paidOut', (select coalesce(sum(amount), 0) from p),
        'signups', (select count(*) from s), 'newAccounts', (select count(*) from s where new_account))
      from o),
    'codes', coalesce((
      select jsonb_object_agg(c.id, jsonb_build_object(
        'paidUses', (select count(*) from o where o.promo_code_id = c.id),
        'buyers', (select count(distinct user_id) from o where o.promo_code_id = c.id),
        'revenue', (select coalesce(sum(amount), 0) from o where o.promo_code_id = c.id),
        'discountGiven', (select coalesce(sum(discount_amount), 0) from o where o.promo_code_id = c.id),
        'commission', (select coalesce(sum(commission), 0) from o where o.promo_code_id = c.id),
        'signups', (select count(*) from s where s.promo_code_id = c.id),
        'newAccounts', (select count(*) from s where s.promo_code_id = c.id and s.new_account)))
      from public.promo_codes c), '{}'::jsonb),
    'referrers', coalesce((
      select jsonb_object_agg(r.id, jsonb_build_object(
        'paidUses', (select count(*) from o where o.referrer_id = r.id),
        'buyers', (select count(distinct user_id) from o where o.referrer_id = r.id),
        'revenue', (select coalesce(sum(amount), 0) from o where o.referrer_id = r.id),
        'discountGiven', (select coalesce(sum(discount_amount), 0) from o where o.referrer_id = r.id),
        'commission', (select coalesce(sum(commission), 0) from o where o.referrer_id = r.id),
        'paidOut', (select coalesce(sum(amount), 0) from p where p.referrer_id = r.id),
        'signups', (select count(*) from s where s.referrer_id = r.id),
        'newAccounts', (select count(*) from s where s.referrer_id = r.id and s.new_account)))
      from public.referrers r), '{}'::jsonb)
  )
$$;

-- One partner month by month, newest first: uses, revenue, commission, transferred.
create or replace function public.referrer_ledger(p_referrer uuid) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'month', m.month,
    'paidUses', (select count(*) from public.paid_orders_monthly o where o.referrer_id = p_referrer and o.month = m.month),
    'revenue', (select coalesce(sum(amount), 0) from public.paid_orders_monthly o where o.referrer_id = p_referrer and o.month = m.month),
    'commission', (select coalesce(sum(commission), 0) from public.paid_orders_monthly o where o.referrer_id = p_referrer and o.month = m.month),
    'paidOut', (select coalesce(sum(amount), 0) from public.referral_payouts p where p.referrer_id = p_referrer and p.month = m.month)
  ) order by m.month desc), '[]'::jsonb)
  from (
    select month from public.paid_orders_monthly where referrer_id = p_referrer
    union select month from public.referral_payouts where referrer_id = p_referrer
  ) m
$$;

revoke all on public.paid_orders_monthly from anon, authenticated;
revoke all on public.referral_payouts from anon, authenticated;
revoke all on function public.wib_month(timestamptz) from public, anon, authenticated;
revoke all on function public.promo_report(date) from public, anon, authenticated;
revoke all on function public.referrer_ledger(uuid) from public, anon, authenticated;
revoke all on function public.create_promo_order(text, uuid, text, text, int, text, text, int) from public, anon, authenticated;
grant select on public.paid_orders_monthly to service_role;
grant select, insert, delete on public.referral_payouts to service_role;
grant execute on function public.wib_month(timestamptz) to service_role;
grant execute on function public.promo_report(date) to service_role;
grant execute on function public.referrer_ledger(uuid) to service_role;
grant execute on function public.create_promo_order(text, uuid, text, text, int, text, text, int) to service_role;
