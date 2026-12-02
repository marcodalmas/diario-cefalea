-- Diario della cefalea — tabella su Supabase.
-- Da eseguire una volta in: progetto Supabase → SQL Editor → New query → incolla tutto → Run.
-- Si può usare lo stesso progetto del Bilancio e del Kanban: la tabella ha un nome diverso e non tocca le altre.
--
-- Sul server c'è solo:
--   diario_records  episodi, note di periodo e impostazioni, CIFRATI sul dispositivo (illeggibili qui,
--                   anche per chi gestisce il server). Ogni utente vede solo le proprie righe.

create table if not exists public.diario_records (
  user_id   uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id        text not null,
  updated   bigint not null,
  deleted   boolean not null default false,
  iv        text not null default '',
  ct        text not null,
  server_ts timestamptz not null default now(),
  primary key (user_id, id)
);
create index if not exists diario_records_user_ts on public.diario_records (user_id, server_ts);

alter table public.diario_records enable row level security;
drop policy if exists "dr_select_own" on public.diario_records;
drop policy if exists "dr_insert_own" on public.diario_records;
drop policy if exists "dr_update_own" on public.diario_records;
drop policy if exists "dr_delete_own" on public.diario_records;
create policy "dr_select_own" on public.diario_records for select to authenticated using (auth.uid() = user_id);
create policy "dr_insert_own" on public.diario_records for insert to authenticated with check (auth.uid() = user_id);
create policy "dr_update_own" on public.diario_records for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "dr_delete_own" on public.diario_records for delete to authenticated using (auth.uid() = user_id);
grant select, insert, update, delete on public.diario_records to authenticated;
revoke all on public.diario_records from anon;

create or replace function public.diario_records_touch() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.server_ts := now();
  return new;
end $$;
drop trigger if exists diario_records_touch on public.diario_records;
create trigger diario_records_touch before insert or update on public.diario_records
for each row execute function public.diario_records_touch();
