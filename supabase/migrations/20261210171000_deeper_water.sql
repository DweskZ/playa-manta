-- Tunas leap in deeper water, on either side of the boat, so the reach grows to 7 units.
create or replace function public.spawn_tuna()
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
  select -16.5, (case when random() < 0.5 then -8 + random() * 4 else 8 + random() * 4 end)::real
  where not exists (
    select 1 from public.tunas t
    where t.caught_by is null and t.expires_at > now()
  );
end;
$$;

create or replace function public.catch_tuna(tuna_id uuid)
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

  if sqrt(power((v_px - v_tx)::double precision, 2) + power((v_pz - v_tz)::double precision, 2)) > 7 then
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
