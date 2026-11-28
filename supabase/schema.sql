-- MoneyMap database bootstrap
-- The live Supabase project already has this schema applied.
-- Amounts are stored as integer kobo to avoid floating-point currency errors.

create extension if not exists pgcrypto;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  currency_code text not null default 'NGN' check (currency_code = 'NGN'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.savings_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  target_amount_kobo bigint not null check (target_amount_kobo > 0),
  current_amount_kobo bigint not null default 0 check (current_amount_kobo >= 0),
  target_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (current_amount_kobo <= target_amount_kobo)
);

create table if not exists public.money_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('income', 'expense', 'saving')),
  amount_kobo bigint not null check (amount_kobo > 0),
  category text not null default 'Other' check (char_length(category) between 1 and 60),
  note text check (note is null or char_length(note) <= 240),
  occurred_on date not null default current_date,
  goal_id uuid references public.savings_goals(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists savings_goals_user_id_idx on public.savings_goals(user_id);
create index if not exists money_transactions_user_date_idx on public.money_transactions(user_id, occurred_on desc);
create index if not exists money_transactions_goal_id_idx on public.money_transactions(goal_id);

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at before update on public.profiles
for each row execute function public.set_updated_at();

drop trigger if exists savings_goals_set_updated_at on public.savings_goals;
create trigger savings_goals_set_updated_at before update on public.savings_goals
for each row execute function public.set_updated_at();

alter table public.profiles enable row level security;
alter table public.savings_goals enable row level security;
alter table public.money_transactions enable row level security;

drop policy if exists "Users can view own profile" on public.profiles;
create policy "Users can view own profile" on public.profiles
for select to authenticated using ((select auth.uid()) = id);

drop policy if exists "Users can insert own profile" on public.profiles;
create policy "Users can insert own profile" on public.profiles
for insert to authenticated with check ((select auth.uid()) = id);

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile" on public.profiles
for update to authenticated using ((select auth.uid()) = id)
with check ((select auth.uid()) = id);

drop policy if exists "Users manage own savings goals" on public.savings_goals;
create policy "Users manage own savings goals" on public.savings_goals
for all to authenticated using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

drop policy if exists "Users manage own transactions" on public.money_transactions;
create policy "Users manage own transactions" on public.money_transactions
for all to authenticated using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

revoke all privileges on table public.profiles, public.savings_goals, public.money_transactions from anon, authenticated;
grant usage on schema public to authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select, insert, update, delete on public.savings_goals to authenticated;
grant select, insert, update, delete on public.money_transactions to authenticated;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name', ''));
  return new;
end;
$$;

revoke all on function public.handle_new_user() from public, anon, authenticated;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute procedure public.handle_new_user();

create or replace function public.record_goal_contribution_on_date(
  p_goal_id uuid, p_amount_kobo bigint, p_note text, p_occurred_on date
)
returns void language plpgsql security invoker set search_path = public as $$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then raise exception 'You must be signed in.'; end if;
  if p_amount_kobo is null or p_amount_kobo <= 0 then raise exception 'Enter an amount greater than zero.'; end if;
  if p_occurred_on is null or p_occurred_on > current_date then raise exception 'Choose a valid transaction date.'; end if;

  update public.savings_goals
  set current_amount_kobo = current_amount_kobo + p_amount_kobo
  where id = p_goal_id and user_id = v_user_id
    and current_amount_kobo + p_amount_kobo <= target_amount_kobo;

  if not found then raise exception 'Goal not found or contribution is above the remaining target.'; end if;

  insert into public.money_transactions
    (user_id, kind, amount_kobo, category, note, occurred_on, goal_id)
  values
    (v_user_id, 'saving', p_amount_kobo, 'Savings goal', nullif(p_note, ''), p_occurred_on, p_goal_id);
end;
$$;

revoke all on function public.record_goal_contribution_on_date(uuid, bigint, text, date) from public, anon;
grant execute on function public.record_goal_contribution_on_date(uuid, bigint, text, date) to authenticated;

create or replace function public.delete_money_transaction(p_transaction_id uuid)
returns void language plpgsql security invoker set search_path = public as $$
declare
  v_user_id uuid := auth.uid();
  v_goal_id uuid;
  v_amount bigint;
begin
  if v_user_id is null then raise exception 'You must be signed in.'; end if;

  select goal_id, amount_kobo into v_goal_id, v_amount
  from public.money_transactions
  where id = p_transaction_id and user_id = v_user_id
  for update;

  if not found then raise exception 'Transaction not found.'; end if;

  if v_goal_id is not null then
    update public.savings_goals
    set current_amount_kobo = greatest(0, current_amount_kobo - v_amount)
    where id = v_goal_id and user_id = v_user_id;
  end if;

  delete from public.money_transactions
  where id = p_transaction_id and user_id = v_user_id;
end;
$$;

revoke all on function public.delete_money_transaction(uuid) from public, anon;
grant execute on function public.delete_money_transaction(uuid) to authenticated;
