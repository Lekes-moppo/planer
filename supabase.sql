-- Zielplaner: Tabelle + Sicherheitsregeln
-- In Supabase: SQL Editor → New query → alles einfügen → Run

create table if not exists public.plans (
  user_id    uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  data       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- Row Level Security: jeder sieht und ändert NUR seine eigene Zeile
alter table public.plans enable row level security;

drop policy if exists "eigene Daten lesen"   on public.plans;
drop policy if exists "eigene Daten anlegen" on public.plans;
drop policy if exists "eigene Daten ändern"  on public.plans;

create policy "eigene Daten lesen" on public.plans
  for select to authenticated using ((select auth.uid()) = user_id);

create policy "eigene Daten anlegen" on public.plans
  for insert to authenticated with check ((select auth.uid()) = user_id);

create policy "eigene Daten ändern" on public.plans
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Rechte: nur angemeldete Nutzer, nicht-angemeldete gar nicht
revoke all on public.plans from anon;
grant select, insert, update on public.plans to authenticated;

-- Schutz gegen Missbrauch: ein Zielplan darf höchstens 2 MB groß sein
-- (normal sind ein paar KB – Platz für Jahrzehnte an Zielen)
alter table public.plans drop constraint if exists plans_size_limit;
alter table public.plans add constraint plans_size_limit check (pg_column_size(data) < 2000000);
