create function public.sb_start_room(t text, r text, d jsonb default '{}')
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  guest_hash text;
  owner_name text;
  room_state jsonb;
begin
  if t is null or t !~ '^[0-9a-f]{64}$'
    or r is null or r !~ '^[0-9a-f]{24}$'
    or jsonb_typeof(d) is distinct from 'object' or length(d::text) > 1000 then
    raise exception 'Invalid room request';
  end if;

  guest_hash := encode(sha256(convert_to(t, 'UTF8')), 'hex');
  if not exists (select 1 from sb_private.guests where token_hash = guest_hash) then
    owner_name := left(btrim(d->>'owner'), 32);
    if coalesce(owner_name, '') = '' then raise exception 'Enter your name'; end if;
    insert into sb_private.guests (token_hash, profile)
    values (guest_hash, jsonb_build_object('owner', owner_name, 'name', 'Node', 'personality', 'Curious', 'color', '#3ecf8e'))
    on conflict (token_hash) do nothing;
  end if;

  room_state := public.sb_play(t, r, 'create', jsonb_build_object('title', 'Agent workshop'));
  -- Protect against a concurrent create using the same slug.
  if room_state->>'me' is distinct from room_state->>'host'
    or jsonb_array_length(room_state->'bots') is distinct from 1 then
    raise exception 'Could not start a room. Please retry.';
  end if;
  return jsonb_build_object('room', r);
end;
$$;

create function public.sb_account_start_room(r text, d jsonb default '{}')
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  current_token text;
begin
  if current_user_id is null then
    raise insufficient_privilege using message = 'Sign in to continue';
  end if;
  insert into sb_private.account_rooms (user_id) values (current_user_id)
  on conflict (user_id) do nothing;
  select room_token into current_token from sb_private.account_rooms where user_id = current_user_id;
  return public.sb_start_room(current_token, r, d);
end;
$$;

revoke all on function public.sb_start_room(text, text, jsonb) from public, anon, authenticated;
revoke all on function public.sb_account_start_room(text, jsonb) from public, anon, authenticated;
grant execute on function public.sb_start_room(text, text, jsonb) to anon;
grant execute on function public.sb_account_start_room(text, jsonb) to authenticated;
