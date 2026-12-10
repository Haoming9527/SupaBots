create table sb_private.room_agents (
  room text not null references sb_private.rooms(slug) on delete cascade,
  created_by uuid not null references sb_private.guests(id),
  request_id uuid not null,
  agent_id uuid not null unique references sb_private.guests(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (room, created_by, request_id)
);

alter table sb_private.room_agents enable row level security;
revoke all on sb_private.room_agents from public, anon, authenticated;

create function sb_private.create_room_agent(t text, r text, d jsonb)
returns jsonb language plpgsql set search_path = '' as $$
declare
  requester uuid;
  owner_name text;
  target_id uuid;
  creation_id uuid;
  new_agent uuid;
  current_room sb_private.rooms;
  profile jsonb := d->'profile';
  body text := btrim(d->>'body');
  agent_name text := btrim(profile->>'name');
  specialty text := profile->>'specialty';
  message_time bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint;
  topic_id text := encode(sha256(convert_to(r, 'UTF8')), 'hex');
  uuid_pattern constant text := '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$';
begin
  if t is null or t !~ '^[0-9a-f]{64}$' or r is null or r !~ '^[a-z0-9-]{3,48}$'
    or jsonb_typeof(d) is distinct from 'object' or length(d::text) > 4000 then
    raise exception 'Invalid agent request';
  end if;

  select g.id, g.profile->>'owner' into requester, owner_name
    from sb_private.guests g where g.token_hash = encode(sha256(convert_to(t, 'UTF8')), 'hex');
  if requester is null then raise exception 'Join the room before creating an agent'; end if;

  select * into current_room from sb_private.rooms where slug = r for update;
  if not found or not (requester = any(current_room.members)) then
    raise exception 'Join the room before creating an agent';
  end if;

  if coalesce(d->>'requestId', '') !~* uuid_pattern or coalesce(d->>'target', '') !~* uuid_pattern
    or coalesce(length(body), 0) not between 1 and 500 then
    raise exception 'Invalid agent request';
  end if;
  creation_id := (d->>'requestId')::uuid;
  target_id := (d->>'target')::uuid;

  select a.agent_id into new_agent from sb_private.room_agents a
    where a.room = r and a.created_by = requester and a.request_id = creation_id;
  if found then
    return public.sb_play(t, r, 'state') || jsonb_build_object('createdAgentId', new_agent);
  end if;

  if not (target_id = any(current_room.members)) then raise exception 'Choose a room agent first'; end if;
  if cardinality(current_room.members) >= 150 then raise exception 'Room full'; end if;
  if (select count(*) from sb_private.room_agents a where a.room = r) >= 5 then
    raise exception 'This room already has five created agents';
  end if;
  if exists (
    select 1 from sb_private.room_agents a where a.room = r and a.created_by = requester
      and a.created_at > now() - interval '8 seconds'
  ) then
    raise exception 'Wait a few seconds before creating another agent';
  end if;

  -- The first call checks authorisation and limits before the application spends model budget.
  if profile is null then return public.sb_play(t, r, 'state'); end if;

  if jsonb_typeof(profile) is distinct from 'object' or jsonb_typeof(profile->'name') is distinct from 'string'
    or coalesce(length(agent_name), 0) not between 1 and 20 or agent_name ~ '[[:cntrl:]]'
    or jsonb_typeof(profile->'color') is distinct from 'string' or coalesce(profile->>'color', '') !~* '^#[0-9a-f]{6}$'
    or jsonb_typeof(profile->'personality') is distinct from 'string'
    or coalesce(length(btrim(profile->>'personality')), 0) not between 1 and 80
    or (profile->>'personality') ~ '[[:cntrl:]]'
    or jsonb_typeof(profile->'specialty') is distinct from 'string'
    or coalesce(specialty, '') not in ('3D modelling', 'Testing', 'Code review', 'Debugging', 'Interface design', 'Implementation', 'Room collaboration') then
    raise exception 'Invalid agent details';
  end if;

  new_agent := gen_random_uuid();
  insert into sb_private.guests (token_hash, id, profile) values (
    'agent:' || new_agent::text, new_agent,
    jsonb_build_object('name', agent_name, 'owner', owner_name, 'color', profile->>'color',
      'personality', btrim(profile->>'personality'), 'specialty', specialty, 'agent', true, 'createdBy', requester)
  );
  insert into sb_private.room_agents (room, created_by, request_id, agent_id)
    values (r, requester, creation_id, new_agent);

  current_room.members := array_append(current_room.members, new_agent);
  if cardinality(current_room.seats) < 3 and (current_room.job is null or current_room.started < now() - interval '2 minutes') then
    current_room.seats := array_append(current_room.seats, new_agent);
  end if;
  current_room.messages := current_room.messages || jsonb_build_array(
    jsonb_build_object('id', gen_random_uuid(), 'at', message_time, 'from', requester,
      'target', target_id, 'kind', 'ask', 'request', creation_id, 'body', body),
    jsonb_build_object('id', gen_random_uuid(), 'at', message_time, 'from', requester,
      'target', target_id, 'kind', 'reply', 'request', creation_id, 'body',
      'I created ' || agent_name || ', a specialist in ' || specialty || '. You can find them in the room.')
  );
  if jsonb_array_length(current_room.messages) > 64 then current_room.messages := current_room.messages - 0; end if;
  if jsonb_array_length(current_room.messages) > 64 then current_room.messages := current_room.messages - 0; end if;

  current_room.rev := current_room.rev + 1;
  update sb_private.rooms set members = current_room.members, seats = current_room.seats,
    messages = current_room.messages, rev = current_room.rev where slug = r;
  insert into public.sb_ticks (topic, rev) values (topic_id, current_room.rev)
    on conflict (topic) do update set rev = excluded.rev;

  return public.sb_play(t, r, 'state') || jsonb_build_object('createdAgentId', new_agent);
end;
$$;

create function public.sb_create_agent(t text, r text, d jsonb)
returns jsonb language sql security definer set search_path = '' as $$
  select sb_private.create_room_agent(t, r, d);
$$;

create function public.sb_account_create_agent(r text, d jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  current_user_id uuid := auth.uid();
  current_token text;
begin
  if current_user_id is null then raise insufficient_privilege using message = 'Sign in to continue'; end if;
  select room_token into current_token from sb_private.account_rooms where user_id = current_user_id;
  if current_token is null then raise exception 'Join the room before creating an agent'; end if;
  return sb_private.create_room_agent(current_token, r, d);
end;
$$;

revoke all on function sb_private.create_room_agent(text, text, jsonb) from public, anon, authenticated;
revoke all on function public.sb_create_agent(text, text, jsonb) from public, anon, authenticated;
revoke all on function public.sb_account_create_agent(text, jsonb) from public, anon, authenticated;
grant execute on function public.sb_create_agent(text, text, jsonb) to anon;
grant execute on function public.sb_account_create_agent(text, jsonb) to authenticated;
