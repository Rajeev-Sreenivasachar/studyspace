begin;

create table public.songillion_daily (
  day date primary key,
  questions jsonb not null check (jsonb_array_length(questions) = 10)
);
create table public.songillion_games (
  id uuid primary key,
  player uuid not null,
  day date references public.songillion_daily(day),
  version integer not null default 0,
  state jsonb not null,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (player, day)
);
create index songillion_game_history_idx on public.songillion_games (player, completed_at desc) where completed_at is not null;

create table public.songillion_reports (
  id bigint generated always as identity primary key,
  player uuid not null,
  context jsonb not null,
  message text not null check (char_length(message) between 5 and 600),
  created_at timestamptz not null default now()
);

create table public.songillion_limits (
  bucket text primary key,
  hits integer not null,
  expires_at timestamptz not null
);

alter table public.songillion_daily enable row level security;
alter table public.songillion_games enable row level security;
alter table public.songillion_reports enable row level security;
alter table public.songillion_limits enable row level security;

revoke all on public.songillion_daily, public.songillion_games, public.songillion_reports,
  public.songillion_limits from public, anon, authenticated;
grant select, insert on public.songillion_daily to service_role;
grant select, insert, update, delete on public.songillion_games to service_role;
grant select, insert, delete on public.songillion_reports to service_role;
grant usage, select on sequence public.songillion_reports_id_seq to service_role;
grant select, insert, update, delete on public.songillion_limits to service_role;

create function public.songillion_take_limit(p_bucket text, p_limit integer, p_seconds integer)
returns boolean language plpgsql set search_path = '' as $$
declare
  result integer;
  current_time_point timestamptz := statement_timestamp();
begin
  insert into public.songillion_limits as existing (bucket, hits, expires_at)
  values (p_bucket, 1, current_time_point + make_interval(secs => p_seconds))
  on conflict (bucket) do update set
    hits = case when existing.expires_at <= current_time_point then 1 else least(existing.hits + 1, p_limit + 1) end,
    expires_at = case when existing.expires_at <= current_time_point then excluded.expires_at else existing.expires_at end
  returning hits into result;
  return result <= p_limit;
end;
$$;
revoke all on function public.songillion_take_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.songillion_take_limit(text, integer, integer) to service_role;

create function public.songillion_daily_frequencies()
returns table (question_id text, answer_id text, players bigint)
language sql stable set search_path = '' as $$
  with recent as (
    select player, state
    from public.songillion_games
    where day is not null and completed_at >= now() - interval '90 days'
    order by completed_at desc
    limit 10000
  )
  select result.item #>> '{question,id}', result.item #>> '{answer,id}', count(distinct recent.player)
  from recent cross join lateral jsonb_array_elements(recent.state->'grades') as result(item)
  where (result.item->>'points')::integer > 0
  group by 1, 2
  having count(distinct recent.player) >= 2
  order by count(distinct recent.player) desc, 1, 2
  limit 1000;
$$;
revoke all on function public.songillion_daily_frequencies() from public, anon, authenticated;
grant execute on function public.songillion_daily_frequencies() to service_role;

create function public.songillion_delete_data(p_player uuid)
returns void language sql set search_path = '' as $$
  delete from public.songillion_reports where player = p_player;
  delete from public.songillion_games where player = p_player;
$$;
revoke all on function public.songillion_delete_data(uuid) from public, anon, authenticated;
grant execute on function public.songillion_delete_data(uuid) to service_role;

commit;
