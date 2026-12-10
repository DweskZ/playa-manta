-- Supabase merch shop: clothes are paid with caught tunas.
create table public.shop (
  id    text primary key,
  slot  text not null check (slot in ('top', 'hat')),
  price int  not null check (price > 0)
);
insert into public.shop (id, slot, price) values
  ('tee', 'top', 1), ('cap', 'hat', 2), ('tee_light', 'top', 2), ('hoodie', 'top', 3), ('cap_gold', 'hat', 5);

alter table public.shop enable row level security;
revoke all on public.shop from anon, authenticated;
grant select on public.shop to anon, authenticated;
create policy shop_read on public.shop for select to anon, authenticated using (true);

-- No column grants: these change only through the functions below.
alter table public.profiles
  add column owned text[] not null default '{}',
  add column top   text not null default 'plain',
  add column hat   text not null default 'toquilla';

-- Atomic purchase: the WHERE clause checks balance and ownership in the same statement.
create function public.buy_item(item text)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid  uuid := auth.uid();
  v_shop public.shop;
  v_left int;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  select * into v_shop from public.shop s where s.id = buy_item.item;
  if not found then
    return json_build_object('ok', false, 'reason', 'unknown');
  end if;

  update public.profiles p
     set tunas = p.tunas - v_shop.price,
         owned = array_append(p.owned, v_shop.id),
         top   = case when v_shop.slot = 'top' then v_shop.id else p.top end,
         hat   = case when v_shop.slot = 'hat' then v_shop.id else p.hat end
   where p.id = v_uid and p.tunas >= v_shop.price and not (v_shop.id = any (p.owned))
  returning p.tunas into v_left;
  if not found then
    return json_build_object('ok', false, 'reason', 'balance');
  end if;
  return json_build_object('ok', true, 'tunas', v_left);
end;
$$;

-- Wear something free or already owned.
create function public.wear(new_top text, new_hat text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  update public.profiles p
     set top = wear.new_top, hat = wear.new_hat
   where p.id = auth.uid()
     and (wear.new_top = 'plain'
          or (wear.new_top = any (p.owned) and exists (select 1 from public.shop s where s.id = wear.new_top and s.slot = 'top')))
     and (wear.new_hat = 'toquilla'
          or (wear.new_hat = any (p.owned) and exists (select 1 from public.shop s where s.id = wear.new_hat and s.slot = 'hat')));
  return found;
end;
$$;

revoke all on function public.buy_item(text)   from public, anon, authenticated;
revoke all on function public.wear(text, text) from public, anon, authenticated;
grant execute on function public.buy_item(text)   to authenticated;
grant execute on function public.wear(text, text) to authenticated;
