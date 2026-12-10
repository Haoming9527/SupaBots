create table sb_private.account_rooms (
  user_id uuid primary key references auth.users(id) on delete cascade,
  room_token text not null unique default (
    replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')
  )
);

alter table sb_private.account_rooms enable row level security;
revoke all on sb_private.account_rooms from public, anon, authenticated;

create function public.sb_account_play(r text, op text, d jsonb default '{}')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  current_user_id uuid := auth.uid();
  current_token text;
begin
  if current_user_id is null then
    raise insufficient_privilege using message = 'Sign in to continue';
  end if;

  if op = 'join' then
    insert into sb_private.account_rooms (user_id) values (current_user_id)
    on conflict (user_id) do nothing;
  end if;

  select room_token into current_token from sb_private.account_rooms where user_id = current_user_id;
  if current_token is null then
    current_token := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  end if;
  return public.sb_play(current_token, r, op, d);
end;
$$;

create function public.sb_account_budget(r text, units integer)
returns boolean language sql security definer set search_path = '' as $$
  select coalesce((
    select public.sb_budget(room_token, r, units)
    from sb_private.account_rooms where user_id = auth.uid()
  ), false);
$$;

revoke all on function public.sb_account_play(text, text, jsonb) from public, anon;
revoke all on function public.sb_account_budget(text, integer) from public, anon;
grant execute on function public.sb_account_play(text, text, jsonb) to authenticated;
grant execute on function public.sb_account_budget(text, integer) to authenticated;
