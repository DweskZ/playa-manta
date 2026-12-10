-- Usage limits for Capi, the AI guide. Only the Edge Function (service_role) can touch this.
create table public.capi_calls (
  id      bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  at      timestamptz not null default now()
);
create index capi_calls_at_idx on public.capi_calls (at);
create index capi_calls_user_idx on public.capi_calls (user_id, at);

alter table public.capi_calls enable row level security;
revoke all on public.capi_calls from anon, authenticated;

-- One question per person every 6 s, 25 per minute for the whole beach, 1500 per day.
create function public.capi_allow(p_user uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtext('playa.capi'));
  if exists (select 1 from public.capi_calls c where c.user_id = p_user and c.at > now() - interval '6 seconds')
     or (select count(*) from public.capi_calls c where c.at > now() - interval '1 minute') >= 25
     or (select count(*) from public.capi_calls c where c.at > now() - interval '1 day') >= 1500 then
    return false;
  end if;
  insert into public.capi_calls (user_id) values (p_user);
  return true;
end;
$$;

revoke all on function public.capi_allow(uuid) from public, anon, authenticated;
grant execute on function public.capi_allow(uuid) to service_role;
