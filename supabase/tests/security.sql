-- Security tests. Run as a privileged role (postgres). Ends in ROLLBACK.
-- Fake users: ...0001 (Ana) and ...0002 (Beto).
begin;

-- Setup as privileged role (independent of cron-spawned tunas).
insert into auth.users (id, aud, role, email)
values ('aaaaaaaa-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 'ana-sectest@example.invalid'),
       ('aaaaaaaa-0000-0000-0000-000000000002', 'authenticated', 'authenticated', 'beto-sectest@example.invalid');

update public.boat set count = 0, goal = 12, parties = 0;

insert into public.tunas (id, x, z, expires_at)
values ('bbbbbbbb-0000-0000-0000-000000000001', 0, 0, now() + interval '60 seconds'),
       ('bbbbbbbb-0000-0000-0000-000000000002', 0, 0, now() + interval '60 seconds');

-- ===== Impersonate Ana =====
select set_config('request.jwt.claims',
  json_build_object('sub', 'aaaaaaaa-0000-0000-0000-000000000001', 'role', 'authenticated')::text, true);
set local role authenticated;

-- Legit profile creation works; with tunas set it does not.
do $$
begin
  insert into public.profiles (id, name, shirt, shorts)
  values ('aaaaaaaa-0000-0000-0000-000000000001', 'Ana', '#e63946', '#1d3557');
end $$;

do $$
declare ok boolean := false;
begin
  begin
    insert into public.profiles (id, name, shirt, shorts, tunas)
    values ('aaaaaaaa-0000-0000-0000-000000000001', 'Ana2', '#e63946', '#1d3557', 99);
  exception when insufficient_privilege then ok := true;
  end;
  if not ok then raise exception 'FAIL: insert profile with tunas set was allowed'; end if;
end $$;

do $$
declare ok boolean := false;
begin
  begin
    update public.profiles set tunas = 99 where id = 'aaaaaaaa-0000-0000-0000-000000000001';
  exception when insufficient_privilege then ok := true;
  end;
  if not ok then raise exception 'FAIL: updating own tunas count was allowed'; end if;
end $$;

-- Cannot create a profile for someone else.
do $$
declare ok boolean := false;
begin
  begin
    insert into public.profiles (id, name, shirt, shorts)
    values ('aaaaaaaa-0000-0000-0000-000000000002', 'Fake', '#e63946', '#1d3557');
  exception when insufficient_privilege then ok := true;
  end;
  if not ok then raise exception 'FAIL: inserted a profile for another user'; end if;
end $$;

-- Own name update works.
do $$
declare n int;
begin
  update public.profiles set name = 'Ana B' where id = 'aaaaaaaa-0000-0000-0000-000000000001';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL: could not update own name'; end if;
end $$;

-- Direct writes to tunas, boat and positions are denied.
do $$
declare s text;
begin
  foreach s in array array[
    'insert into public.tunas (x, z) values (0, 0)',
    'update public.tunas set caught_by = null',
    'delete from public.tunas',
    'insert into public.boat (id, count) values (false, 1)',
    'update public.boat set count = 999',
    'delete from public.boat',
    'insert into public.positions (user_id, x, z) values (''aaaaaaaa-0000-0000-0000-000000000001'', 0, 0)',
    'update public.positions set x = 0',
    'delete from public.positions'
  ] loop
    begin
      execute s;
      raise exception 'FAIL: direct write allowed: %', s;
    exception when insufficient_privilege then null;
    end;
  end loop;
end $$;

-- spawn_tuna is not callable by clients.
do $$
declare ok boolean := false;
begin
  begin
    perform public.spawn_tuna();
  exception when insufficient_privilege then ok := true;
  end;
  if not ok then raise exception 'FAIL: authenticated could call spawn_tuna'; end if;
end $$;

-- move clamps and rejects invalid input.
select public.move(100, -100);
do $$
declare r record;
begin
  select x, z into r from public.positions where user_id = 'aaaaaaaa-0000-0000-0000-000000000001';
  if r.x is distinct from 16::real or r.z is distinct from -10::real then
    raise exception 'FAIL: move did not clamp high x / low z, got (%, %)', r.x, r.z;
  end if;
end $$;

select public.move(-100, 100);
do $$
declare r record;
begin
  select x, z into r from public.positions where user_id = 'aaaaaaaa-0000-0000-0000-000000000001';
  if r.x is distinct from -12::real or r.z is distinct from 14::real then
    raise exception 'FAIL: move did not clamp low x / high z, got (%, %)', r.x, r.z;
  end if;
end $$;

do $$
declare ok boolean := false;
begin
  begin
    perform public.move('NaN'::real, 0);
  exception when others then ok := true;
  end;
  if not ok then raise exception 'FAIL: move accepted NaN'; end if;
  ok := false;
  begin
    perform public.move(0, 'Infinity'::real);
  exception when others then ok := true;
  end;
  if not ok then raise exception 'FAIL: move accepted Infinity'; end if;
  ok := false;
  begin
    perform public.move(null, 0);
  exception when others then ok := true;
  end;
  if not ok then raise exception 'FAIL: move accepted null'; end if;
end $$;

-- Catching from far away fails (Ana is at (-12, 14), tuna at (0, 0)).
do $$
declare r json;
begin
  r := public.catch_tuna('bbbbbbbb-0000-0000-0000-000000000001');
  if (r->>'reason') is distinct from 'far' or (r->>'ok')::boolean then
    raise exception 'FAIL: far catch returned %', r;
  end if;
end $$;

-- Catch from close by: first wins.
select public.move(1, 1);
do $$
declare r json;
begin
  r := public.catch_tuna('bbbbbbbb-0000-0000-0000-000000000001');
  if not (r->>'ok')::boolean or (r->>'party')::boolean then
    raise exception 'FAIL: first catch returned %', r;
  end if;
end $$;

-- ===== Impersonate Beto =====
reset role;
select set_config('request.jwt.claims',
  json_build_object('sub', 'aaaaaaaa-0000-0000-0000-000000000002', 'role', 'authenticated')::text, true);
set local role authenticated;

do $$
begin
  insert into public.profiles (id, name, shirt, shorts)
  values ('aaaaaaaa-0000-0000-0000-000000000002', 'Beto', '#2a9d8f', '#264653');
end $$;

-- Cannot edit another profile (RLS filters the row: 0 rows affected).
do $$
declare n int;
begin
  update public.profiles set name = 'Hacked' where id = 'aaaaaaaa-0000-0000-0000-000000000001';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: edited another user''s profile'; end if;
end $$;

-- Second catch of the same tuna is gone.
select public.move(1, 1);
do $$
declare r json;
begin
  r := public.catch_tuna('bbbbbbbb-0000-0000-0000-000000000001');
  if (r->>'reason') is distinct from 'gone' or (r->>'ok')::boolean then
    raise exception 'FAIL: second catch returned %', r;
  end if;
end $$;

-- Verify state as privileged role.
reset role;
do $$
declare a int; b int; bc int; bp int; nm text;
begin
  select tunas into a from public.profiles where id = 'aaaaaaaa-0000-0000-0000-000000000001';
  select tunas into b from public.profiles where id = 'aaaaaaaa-0000-0000-0000-000000000002';
  select count, parties into bc, bp from public.boat;
  select name into nm from public.profiles where id = 'aaaaaaaa-0000-0000-0000-000000000001';
  if a <> 1 or b <> 0 then raise exception 'FAIL: tunas counts wrong (ana %, beto %)', a, b; end if;
  if bc <> 1 or bp <> 0 then raise exception 'FAIL: boat state wrong (count %, parties %)', bc, bp; end if;
  if nm <> 'Ana B' then raise exception 'FAIL: Ana''s name was changed to %', nm; end if;
end $$;

-- Fill the boat: one catch away from the goal.
update public.boat set count = goal - 1;

select set_config('request.jwt.claims',
  json_build_object('sub', 'aaaaaaaa-0000-0000-0000-000000000002', 'role', 'authenticated')::text, true);
set local role authenticated;

do $$
declare r json;
begin
  r := public.catch_tuna('bbbbbbbb-0000-0000-0000-000000000002');
  if not (r->>'ok')::boolean or not (r->>'party')::boolean then
    raise exception 'FAIL: final boat catch returned %', r;
  end if;
end $$;

-- Anonymous (projector) can read the boat and the leaderboard.
reset role;
set local role anon;
do $$
declare bc int; bp int; n int;
begin
  select count, parties into bc, bp from public.boat;
  if bc <> 0 or bp <> 1 then raise exception 'FAIL: boat not reset (count %, parties %)', bc, bp; end if;
  select count(*) into n from public.leaderboard();
  if n < 2 then raise exception 'FAIL: leaderboard returned % rows', n; end if;
end $$;

-- Anonymous cannot write or call RPCs.
do $$
declare ok boolean := false;
begin
  begin
    perform public.move(0, 0);
  exception when insufficient_privilege then ok := true;
  end;
  if not ok then raise exception 'FAIL: anon could call move'; end if;
end $$;

reset role;
do $$ begin raise notice 'ALL SECURITY TESTS PASSED'; end $$;

rollback;
