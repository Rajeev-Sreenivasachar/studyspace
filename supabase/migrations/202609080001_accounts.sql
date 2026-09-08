-- Run as the Supabase database owner. Transactional and safe to rerun.
-- Existing conflicting data aborts the transaction; no students are deleted/renamed.
begin;
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null,
  created_at timestamptz not null default now()
);
alter table public.profiles alter column id drop default;
do $$ begin
  if exists(select 1 from public.profiles p left join auth.users u on u.id=p.id where u.id is null)
    or exists(select 1 from public.profiles where username is null or lower(trim(username)) !~ '^[a-z0-9_]{3,20}$')
    or exists(select lower(trim(username)) from public.profiles group by 1 having count(*)>1)
  then raise exception 'Existing profiles need review: invalid username, duplicate normalization, or orphan user. No changes applied.'; end if;
end $$;
update public.profiles set username=lower(trim(username)) where username<>lower(trim(username));
alter table public.profiles alter column username set not null;
create unique index if not exists studyspace_username_unique on public.profiles(username);
do $$ begin
  if not exists(select 1 from pg_constraint where conname='studyspace_username_format' and conrelid='public.profiles'::regclass) then
    alter table public.profiles add constraint studyspace_username_format check(username ~ '^[a-z0-9_]{3,20}$');
  end if;
  if not exists(select 1 from pg_constraint where conrelid='public.profiles'::regclass and confrelid='auth.users'::regclass and contype='f') then
    alter table public.profiles add constraint studyspace_profile_owner foreign key(id) references auth.users(id) on delete cascade;
  end if;
end $$;
create or replace function public.studyspace_normalize_username() returns trigger
language plpgsql set search_path='' as $$ begin
  new.username=lower(trim(new.username));
  if new.username is null or new.username !~ '^[a-z0-9_]{3,20}$' then raise exception 'Invalid username' using errcode='23514'; end if;
  return new;
end $$;
do $$ begin
  if not exists(select 1 from pg_trigger where tgname='studyspace_normalize_username' and tgrelid='public.profiles'::regclass) then
    create trigger studyspace_normalize_username before insert or update on public.profiles for each row execute function public.studyspace_normalize_username();
  end if;
end $$;
create or replace function public.studyspace_new_user() returns trigger
language plpgsql security definer set search_path='' as $$
declare chosen text := lower(trim(new.raw_user_meta_data->>'username'));
begin
  if chosen is null or chosen !~ '^[a-z0-9_]{3,20}$' then raise exception 'Invalid username' using errcode='23514'; end if;
  insert into public.profiles(id,username) values(new.id,chosen) on conflict(id) do nothing;
  return new;
end $$;
revoke all on function public.studyspace_new_user() from public, anon, authenticated;
do $$ begin
  if not exists(select 1 from pg_trigger where tgname='studyspace_on_auth_user_created' and tgrelid='auth.users'::regclass) then
    create trigger studyspace_on_auth_user_created after insert on auth.users for each row execute function public.studyspace_new_user();
  end if;
end $$;
-- Backfill only users with a supplied valid username; missing/conflicting usernames
-- require owner review. A failed insert rolls back the entire migration.
insert into public.profiles(id,username)
select id,lower(trim(raw_user_meta_data->>'username')) from auth.users
where lower(trim(raw_user_meta_data->>'username')) ~ '^[a-z0-9_]{3,20}$'
on conflict(id) do nothing;
create table if not exists public.studyspace_state (
  user_id uuid primary key references auth.users(id) on delete cascade,
  schema_version integer not null default 5 check(schema_version=5),
  revision bigint not null default 1 check(revision>0),
  document jsonb not null check(jsonb_typeof(document)='object'),
  updated_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
alter table public.studyspace_state enable row level security;
-- Restrictive policies also fence any earlier permissive policies.
drop policy if exists studyspace_profile_fence on public.profiles;
create policy studyspace_profile_fence on public.profiles as restrictive for all to public using((select auth.uid())=id) with check((select auth.uid())=id);
drop policy if exists studyspace_profile_read on public.profiles;
create policy studyspace_profile_read on public.profiles for select to authenticated using((select auth.uid())=id);
drop policy if exists studyspace_profile_update on public.profiles;
create policy studyspace_profile_update on public.profiles for update to authenticated using((select auth.uid())=id) with check((select auth.uid())=id);
drop policy if exists studyspace_state_fence on public.studyspace_state;
create policy studyspace_state_fence on public.studyspace_state as restrictive for all to public using((select auth.uid())=user_id) with check((select auth.uid())=user_id);
drop policy if exists studyspace_state_read on public.studyspace_state;
create policy studyspace_state_read on public.studyspace_state for select to authenticated using((select auth.uid())=user_id);
revoke all on public.profiles from public,anon,authenticated;
grant select on public.profiles to authenticated;
grant update(username) on public.profiles to authenticated;
revoke all on public.studyspace_state from public,anon,authenticated;
grant select on public.studyspace_state to authenticated;
create or replace function public.studyspace_save_state(expected_revision bigint, next_document jsonb)
returns public.studyspace_state language plpgsql security definer set search_path='' as $$
declare uid uuid := auth.uid(); result public.studyspace_state;
begin
  if uid is null then raise exception 'Authentication required' using errcode='42501'; end if;
  if expected_revision is null or expected_revision<0 or jsonb_typeof(next_document)<>'object'
    or next_document->>'schemaVersion' is distinct from '5'
    or jsonb_typeof(next_document->'appState') is distinct from 'object'
    or octet_length(next_document::text)>5000000
  then raise exception 'Invalid study state' using errcode='22023'; end if;
  -- Serialize per owner, including the first insert.
  perform pg_advisory_xact_lock(hashtextextended(uid::text,0));
  select * into result from public.studyspace_state where user_id=uid for update;
  if coalesce(result.revision,0)<>expected_revision then raise exception 'Revision conflict' using errcode='40001'; end if;
  insert into public.studyspace_state(user_id,schema_version,revision,document)
  values(uid,5,1,next_document)
  on conflict(user_id) do update set document=excluded.document,revision=public.studyspace_state.revision+1,updated_at=now()
  returning * into result;
  return result;
end $$;
revoke all on function public.studyspace_save_state(bigint,jsonb) from public,anon;
grant execute on function public.studyspace_save_state(bigint,jsonb) to authenticated;
commit;
