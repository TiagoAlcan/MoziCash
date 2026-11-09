-- =====================================================================
-- MoziCash — esquema do banco de dados (Supabase / PostgreSQL)
--
-- Como usar: Supabase → SQL Editor → New query → cole este arquivo
-- inteiro → Run. Pode ser executado mais de uma vez sem perder dados.
--
-- Segurança: todas as tabelas têm Row Level Security (RLS). Cada
-- usuário logado só enxerga e altera as próprias linhas.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Funções auxiliares de trigger
-- ---------------------------------------------------------------------
create or replace function public.mozicash_touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.mozicash_set_ref_month()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- Primeiro dia do mês do lançamento. Usado para garantir que um item
  -- recorrente seja lançado no máximo uma vez por mês.
  new.ref_month := date_trunc('month', new.date)::date;
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- Itens recorrentes (modelos de receitas e gastos fixos mensais)
-- ---------------------------------------------------------------------
create table if not exists public.recurring_items (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  type         text not null check (type in ('income', 'fixed')),
  title        text not null check (char_length(btrim(title)) between 1 and 80),
  description  text not null check (char_length(btrim(description)) between 1 and 500),
  amount       numeric(12, 2) not null check (amount > 0),
  category     text not null check (char_length(category) between 1 and 60),
  day_of_month smallint not null check (day_of_month between 1 and 31),
  active       boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index if not exists recurring_items_user_idx on public.recurring_items (user_id);

drop trigger if exists recurring_items_touch on public.recurring_items;
create trigger recurring_items_touch
  before update on public.recurring_items
  for each row execute function public.mozicash_touch_updated_at();

-- ---------------------------------------------------------------------
-- Lançamentos (receitas, gastos fixos e gastos variáveis)
-- ---------------------------------------------------------------------
create table if not exists public.transactions (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  type         text not null check (type in ('income', 'fixed', 'variable')),
  title        text not null check (char_length(btrim(title)) between 1 and 80),
  date         date not null,
  ref_month    date not null default date_trunc('month', now())::date,
  description  text not null check (char_length(btrim(description)) between 1 and 500),
  amount       numeric(12, 2) not null check (amount > 0),
  category     text not null check (char_length(category) between 1 and 60),
  paid         boolean not null default false,
  recurring_id uuid references public.recurring_items (id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index if not exists transactions_user_date_idx on public.transactions (user_id, date desc);

-- Um item recorrente gera no máximo um lançamento por mês.
create unique index if not exists transactions_recurring_month_uniq
  on public.transactions (recurring_id, ref_month)
  where recurring_id is not null;

drop trigger if exists transactions_ref_month on public.transactions;
create trigger transactions_ref_month
  before insert or update on public.transactions
  for each row execute function public.mozicash_set_ref_month();

-- Um lançamento só pode apontar para um item recorrente do PRÓPRIO usuário.
-- Chaves estrangeiras não passam pelo RLS; esta verificação roda com os
-- privilégios de quem grava, então só "enxerga" os itens dele.
create or replace function public.mozicash_check_recurring_owner()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.recurring_id is not null and not exists (
    select 1 from public.recurring_items r
    where r.id = new.recurring_id and r.user_id = new.user_id
  ) then
    raise exception 'Item recorrente inválido para este usuário.' using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists transactions_recurring_owner on public.transactions;
create trigger transactions_recurring_owner
  before insert or update of recurring_id, user_id on public.transactions
  for each row execute function public.mozicash_check_recurring_owner();

-- ---------------------------------------------------------------------
-- Limites de orçamento (por categoria; '__total__' = teto global)
-- ---------------------------------------------------------------------
create table if not exists public.budgets (
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  category     text not null check (char_length(category) between 1 and 60),
  limit_amount numeric(12, 2) not null check (limit_amount > 0),
  updated_at   timestamptz not null default now(),
  primary key (user_id, category)
);

drop trigger if exists budgets_touch on public.budgets;
create trigger budgets_touch
  before update on public.budgets
  for each row execute function public.mozicash_touch_updated_at();

-- ---------------------------------------------------------------------
-- Preferências do usuário
-- ---------------------------------------------------------------------
create table if not exists public.user_settings (
  user_id    uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  currency   text not null default 'BRL' check (currency in ('BRL', 'USD', 'EUR', 'GBP')),
  lang       text not null default 'pt' check (lang in ('pt', 'en')),
  theme      text not null default 'dark' check (theme in ('dark', 'light')),
  updated_at timestamptz not null default now()
);

drop trigger if exists user_settings_touch on public.user_settings;
create trigger user_settings_touch
  before update on public.user_settings
  for each row execute function public.mozicash_touch_updated_at();

-- ---------------------------------------------------------------------
-- Permissões + Row Level Security
-- ---------------------------------------------------------------------
revoke all on public.recurring_items, public.transactions, public.budgets, public.user_settings from anon;
-- Menor privilégio: o padrão do Supabase dá ALL ao papel "authenticated".
-- TRUNCATE ignora o RLS; REFERENCES e TRIGGER não são usados pelo app.
revoke truncate, references, trigger
  on public.recurring_items, public.transactions, public.budgets, public.user_settings
  from authenticated;
grant select, insert, update, delete
  on public.recurring_items, public.transactions, public.budgets, public.user_settings
  to authenticated;

alter table public.recurring_items enable row level security;
alter table public.transactions    enable row level security;
alter table public.budgets         enable row level security;
alter table public.user_settings   enable row level security;

do $$
declare
  t text;
begin
  foreach t in array array['recurring_items', 'transactions', 'budgets', 'user_settings']
  loop
    execute format('drop policy if exists "own_select" on public.%I', t);
    execute format('drop policy if exists "own_insert" on public.%I', t);
    execute format('drop policy if exists "own_update" on public.%I', t);
    execute format('drop policy if exists "own_delete" on public.%I', t);

    execute format('create policy "own_select" on public.%I for select to authenticated using ((select auth.uid()) = user_id)', t);
    execute format('create policy "own_insert" on public.%I for insert to authenticated with check ((select auth.uid()) = user_id)', t);
    execute format('create policy "own_update" on public.%I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
    execute format('create policy "own_delete" on public.%I for delete to authenticated using ((select auth.uid()) = user_id)', t);
  end loop;
end
$$;
