create function sb_private.update_room_agent(t text, r text, d jsonb)
returns jsonb language plpgsql set search_path = '' as $$
declare
  requester uuid;
  target_id uuid;
  room_members uuid[];
  room_revision integer;
  agent_name text := btrim(d->>'name');
  agent_color text := lower(d->>'color');
  agent_personality text := btrim(d->>'personality');
begin
  if t is null or t !~ '^[0-9a-f]{64}$' or r is null or r !~ '^[a-z0-9-]{3,48}$'
    or jsonb_typeof(d) is distinct from 'object' or length(d::text) > 2000
    or coalesce(d->>'target', '') !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then
    raise exception 'Choose a room agent first';
  end if;

  if jsonb_typeof(d->'name') is distinct from 'string' or coalesce(length(agent_name), 0) not between 1 and 20
    or agent_name ~ '[[:cntrl:]]' or jsonb_typeof(d->'color') is distinct from 'string'
    or coalesce(agent_color, '') !~ '^#[0-9a-f]{6}$' or jsonb_typeof(d->'personality') is distinct from 'string'
    or length(agent_personality) > 80 or agent_personality ~ '[[:cntrl:]]' then
    raise exception 'Invalid agent details';
  end if;

  target_id := (d->>'target')::uuid;
  select g.id into requester from sb_private.guests g
    where g.token_hash = encode(sha256(convert_to(t, 'UTF8')), 'hex');
  if requester is null then raise exception 'Join the room before editing an agent'; end if;

  select members into room_members from sb_private.rooms where slug = r for update;
  if not coalesce(requester = any(room_members), false) or not coalesce(target_id = any(room_members), false) then
    raise exception 'Choose an agent in your room';
  end if;

  if not exists (
    select 1 from sb_private.room_agents a where a.room = r and a.agent_id = target_id and a.created_by = requester
  ) then
    raise exception 'You can only edit specialists you created';
  end if;

  update sb_private.guests g
    set profile = g.profile || jsonb_build_object('name', agent_name, 'color', agent_color, 'personality', agent_personality)
    where g.id = target_id and (
      (g.profile->>'name') is distinct from agent_name or lower(g.profile->>'color') is distinct from agent_color
      or (g.profile->>'personality') is distinct from agent_personality
    );

  if found then
    update sb_private.rooms set rev = rev + 1 where slug = r returning rev into room_revision;
    insert into public.sb_ticks (topic, rev) values (encode(sha256(convert_to(r, 'UTF8')), 'hex'), room_revision)
      on conflict (topic) do update set rev = excluded.rev;
  end if;

  return public.sb_play(t, r, 'state');
end;
$$;

create function public.sb_update_agent(t text, r text, d jsonb)
returns jsonb language sql security definer set search_path = '' as $$
  select sb_private.update_room_agent(t, r, d);
$$;

create function public.sb_account_update_agent(r text, d jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  current_user_id uuid := auth.uid();
  current_token text;
begin
  if current_user_id is null then raise insufficient_privilege using message = 'Sign in to continue'; end if;
  select room_token into current_token from sb_private.account_rooms where user_id = current_user_id;
  if current_token is null then raise exception 'Join the room before editing an agent'; end if;
  return sb_private.update_room_agent(current_token, r, d);
end;
$$;

revoke all on function sb_private.update_room_agent(text, text, jsonb) from public, anon, authenticated;
revoke all on function public.sb_update_agent(text, text, jsonb) from public, anon, authenticated;
revoke all on function public.sb_account_update_agent(text, jsonb) from public, anon, authenticated;
grant execute on function public.sb_update_agent(text, text, jsonb) to anon;
grant execute on function public.sb_account_update_agent(text, jsonb) to authenticated;
