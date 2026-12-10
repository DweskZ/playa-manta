-- Playa Manta: schema, security, RPCs, realtime and cron.
-- Keep SAND / TUNA_SPAWN / CATCH_DISTANCE / BOAT_GOAL in sync with src/contracts.ts.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table public.profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  name       text not null check (char_length(btrim(name)) between 1 and 16),
  shirt      text not null check (shirt  ~ '^#[0-9a-f]{6}$'),
  shorts     text not null check (shorts ~ '^#[0-9a-f]{6}$'),
  tunas      int  not null default 0 check (tunas >= 0),
  created_at timestamptz not null default now()
);

create table public.positions (
  user_id    uuid primary key references public.profiles (id) on delete cascade,
  x          real not null,
  z          real not null,
  updated_at timestamptz not null default now()
);

create table public.tunas (
  id         uuid primary key default gen_random_uuid(),
  x          real not null,
  z          real not null,
  spawned_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '14 seconds',
  caught_by  uuid references public.profiles (id) on delete set null,
  caught_at  timestamptz
);

create index tunas_open_idx      on public.tunas (expires_at) where caught_by is null;
create index tunas_caught_at_idx on public.tunas (caught_at)  where caught_at is not null;
create index tunas_caught_by_idx on public.tunas (caught_by)  where caught_by is not null;
create index tunas_spawned_idx   on public.tunas (spawned_at);

create table public.boat (
  id         boolean primary key default true check (id),
  count      int  not null default 0 check (count >= 0),
  goal       int  not null default 12 check (goal > 0),
  parties    int  not null default 0 check (parties >= 0),
  updated_at timestamptz not null default now()
);

insert into public.boat (id, count, goal, parties) values (true, 0, 12, 0)
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- Security: RLS + strict column-level grants
-- ---------------------------------------------------------------------------
alter table public.profiles  enable row level security;
alter table public.positions enable row level security;
alter table public.tunas     enable row level security;
alter table public.boat      enable row level security;

revoke all on public.profiles, public.positions, public.tunas, public.boat from anon, authenticated;

grant select on public.profiles, public.positions, public.tunas, public.boat to anon, authenticated;

-- Only these columns are writable by clients; tunas count is never client-writable.
grant insert (id, name, shirt, shorts) on public.profiles to authenticated;
grant update (name, shirt, shorts)     on public.profiles to authenticated;

create policy profiles_read  on public.profiles  for select to anon, authenticated using (true);
create policy positions_read on public.positions for select to anon, authenticated using (true);
create policy tunas_read     on public.tunas     for select to anon, authenticated using (true);
create policy boat_read      on public.boat      for select to anon, authenticated using (true);

create policy profiles_insert_own on public.profiles
  for insert to authenticated
  with check ((select auth.uid()) = id);

create policy profiles_update_own on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- ---------------------------------------------------------------------------
-- Functions
-- ---------------------------------------------------------------------------

-- move(x, z): clamp to the sand and upsert the caller's position.
create function public.move(x real, z real)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_x   real;
  v_z   real;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  if move.x is null or move.z is null
     or move.x = 'NaN'::real or move.z = 'NaN'::real
     or abs(move.x) = 'Infinity'::real or abs(move.z) = 'Infinity'::real then
    raise exception 'invalid coordinates' using errcode = '22023';
  end if;

  v_x := greatest(-12::real, least(16::real, move.x));
  v_z := greatest(-10::real, least(14::real, move.z));

  insert into public.positions (user_id, x, z, updated_at)
  values (v_uid, v_x, v_z, now())
  on conflict (user_id) do update
    set x = excluded.x, z = excluded.z, updated_at = excluded.updated_at;
end;
$$;

-- spawn_tuna(): called by pg_cron only.
create function public.spawn_tuna()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today_start timestamptz :=
    date_trunc('day', now() at time zone 'America/Guayaquil') at time zone 'America/Guayaquil';
begin
  perform pg_advisory_xact_lock(hashtext('playa.spawn_tuna'));

  -- Housekeeping: old rows that do not count for today's leaderboard.
  delete from public.tunas t
  where t.spawned_at < now() - interval '1 day'
    and (t.caught_by is null or t.caught_at is null or t.caught_at < v_today_start);

  insert into public.tunas (x, z)
  select -13.5, (-8 + random() * 20)::real
  where not exists (
    select 1 from public.tunas t
    where t.caught_by is null and t.expires_at > now()
  );
end;
$$;

-- catch_tuna(tuna_id): first caller wins.
create function public.catch_tuna(tuna_id uuid)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := auth.uid();
  v_px      real;
  v_pz      real;
  v_tx      real;
  v_tz      real;
  v_won     uuid;
  v_count   int;
  v_goal    int;
  v_party   boolean := false;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;

  select p.x, p.z into v_px, v_pz from public.positions p where p.user_id = v_uid;
  if not found then
    return json_build_object('ok', false, 'reason', 'far', 'party', false);
  end if;

  select t.x, t.z into v_tx, v_tz
  from public.tunas t
  where t.id = catch_tuna.tuna_id and t.caught_by is null and t.expires_at > now();
  if not found then
    return json_build_object('ok', false, 'reason', 'gone', 'party', false);
  end if;

  if sqrt(power((v_px - v_tx)::double precision, 2) + power((v_pz - v_tz)::double precision, 2)) > 4 then
    return json_build_object('ok', false, 'reason', 'far', 'party', false);
  end if;

  update public.tunas t
     set caught_by = v_uid, caught_at = now()
   where t.id = catch_tuna.tuna_id and t.caught_by is null and t.expires_at > now()
  returning t.id into v_won;
  if v_won is null then
    return json_build_object('ok', false, 'reason', 'gone', 'party', false);
  end if;

  update public.profiles p set tunas = p.tunas + 1 where p.id = v_uid;
  if not found then
    raise exception 'profile missing' using errcode = 'P0002'; -- rolls back the catch
  end if;

  -- UPDATE takes the row lock on the single boat row. The API enforces pg_safeupdate, hence WHERE.
  update public.boat b set count = b.count + 1, updated_at = now()
  where b.id
  returning b.count, b.goal into v_count, v_goal;

  if v_count >= v_goal then
    update public.boat b set count = 0, parties = b.parties + 1, updated_at = now() where b.id;
    v_party := true;
  end if;

  return json_build_object('ok', true, 'reason', null, 'party', v_party);
end;
$$;

-- leaderboard(): top 10 by tunas caught today (America/Guayaquil).
create function public.leaderboard()
returns table (id uuid, name text, shirt text, shorts text, tunas int)
language sql
stable
set search_path = ''
as $$
  select p.id, p.name, p.shirt, p.shorts, count(*)::int as tunas
  from public.tunas t
  join public.profiles p on p.id = t.caught_by
  where t.caught_at >=
        date_trunc('day', now() at time zone 'America/Guayaquil') at time zone 'America/Guayaquil'
  group by p.id
  order by count(*) desc, min(t.caught_at) asc
  limit 10;
$$;

-- Function privileges: nothing by default.
revoke all on function public.move(real, real)     from public, anon, authenticated;
revoke all on function public.spawn_tuna()         from public, anon, authenticated;
revoke all on function public.catch_tuna(uuid)     from public, anon, authenticated;
revoke all on function public.leaderboard()        from public, anon, authenticated;

grant execute on function public.move(real, real)  to authenticated;
grant execute on function public.catch_tuna(uuid)  to authenticated;
grant execute on function public.leaderboard()     to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Realtime
-- ---------------------------------------------------------------------------
alter table public.tunas replica identity full;
alter table public.boat  replica identity full;

do $$
begin
  if not exists (select 1 from pg_publication_tables
                 where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'tunas') then
    alter publication supabase_realtime add table public.tunas;
  end if;
  if not exists (select 1 from pg_publication_tables
                 where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'boat') then
    alter publication supabase_realtime add table public.boat;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Cron
-- ---------------------------------------------------------------------------
create extension if not exists pg_cron;

select cron.schedule('spawn-tuna', '5 seconds', 'select public.spawn_tuna()');

select cron.schedule(
  'cron-history-cleanup',
  '*/10 * * * *',
  $$delete from cron.job_run_details where end_time < now() - interval '1 hour'$$
);
