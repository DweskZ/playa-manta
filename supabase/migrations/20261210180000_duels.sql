-- Rock, paper, scissors between two people on the beach.
-- Nobody can read this table, so a choice stays secret until both have played.
create table public.duels (
  id         uuid primary key default gen_random_uuid(),
  challenger uuid not null references public.profiles (id) on delete cascade,
  opponent   uuid not null references public.profiles (id) on delete cascade,
  choice     text not null check (choice in ('piedra', 'papel', 'tijera')),
  created_at timestamptz not null default now(),
  check (challenger <> opponent)
);
create index duels_challenger_idx on public.duels (challenger);
create index duels_opponent_idx on public.duels (opponent);

alter table public.duels enable row level security;
revoke all on public.duels from public, anon, authenticated;

-- Starts a duel. The beach hears who was challenged, never the choice.
create function public.duel_start(p_opponent uuid, p_choice text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_id  uuid;
begin
  if v_uid is null or p_opponent = v_uid or p_choice is null or p_choice not in ('piedra', 'papel', 'tijera') then
    return false;
  end if;
  -- One duel at a time per person; the lock stops two starts at once.
  perform pg_advisory_xact_lock(hashtext('duel'));
  delete from public.duels d where d.created_at < now() - interval '20 seconds';
  if exists (
    select 1 from public.duels d
    where d.challenger in (v_uid, p_opponent) or d.opponent in (v_uid, p_opponent)
  ) then
    return false;
  end if;
  if (select count(*) from public.profiles p where p.id in (v_uid, p_opponent)) <> 2 then
    return false;
  end if;

  insert into public.duels (challenger, opponent, choice)
  values (v_uid, p_opponent, p_choice)
  returning id into v_id;

  perform realtime.send(
    jsonb_build_object('duel', v_id, 'from', v_uid, 'to', p_opponent), 'reto', 'playa', false);
  return true;
end;
$$;

-- The opponent answers; the database compares both choices and tells the beach.
create function public.duel_answer(p_duel uuid, p_choice text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid    uuid := (select auth.uid());
  v_duel   public.duels;
  v_winner uuid;
begin
  if v_uid is null or p_choice is null or p_choice not in ('piedra', 'papel', 'tijera', 'no') then
    return false;
  end if;
  delete from public.duels d
  where d.id = p_duel and d.opponent = v_uid and d.created_at > now() - interval '20 seconds'
  returning * into v_duel;
  if not found then
    return false;
  end if;

  if p_choice <> 'no' and p_choice <> v_duel.choice then
    v_winner := case
      when (v_duel.choice, p_choice) in (('piedra', 'tijera'), ('papel', 'piedra'), ('tijera', 'papel'))
        then v_duel.challenger
      else v_uid
    end;
  end if;

  perform realtime.send(
    jsonb_build_object(
      'from', v_duel.challenger, 'to', v_uid, 'winner', v_winner,
      'a', case when p_choice = 'no' then null else v_duel.choice end,
      'b', case when p_choice = 'no' then null else p_choice end),
    'duelo', 'playa', false);
  return true;
end;
$$;

revoke all on function public.duel_start(uuid, text)  from public, anon, authenticated;
revoke all on function public.duel_answer(uuid, text) from public, anon, authenticated;
grant execute on function public.duel_start(uuid, text)  to authenticated;
grant execute on function public.duel_answer(uuid, text) to authenticated;
