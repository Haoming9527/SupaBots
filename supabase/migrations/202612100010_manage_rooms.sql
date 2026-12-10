create table sb_private.deleted_rooms (
  slug text primary key
);

alter table sb_private.deleted_rooms enable row level security;
revoke all on sb_private.deleted_rooms from public, anon, authenticated;

create function sb_private.reject_deleted_room_slug()
returns trigger language plpgsql set search_path = '' as $$
begin
  if exists (select 1 from sb_private.deleted_rooms where slug = new.slug) then
    raise exception 'Room unavailable';
  end if;
  return new;
end;
$$;

create trigger reject_deleted_room_slug
  before insert on sb_private.rooms
  for each row execute function sb_private.reject_deleted_room_slug();

create function sb_private.manage_room(t text, r text, op text, d jsonb)
returns jsonb language plpgsql set search_path = '' as $$
declare
  requester uuid;
  current_room sb_private.rooms;
  room_title text := btrim(d->>'title');
  room_agents uuid[];
  room_list jsonb;
  topic_id text := encode(sha256(convert_to(r, 'UTF8')), 'hex');
begin
  if t is null or t !~ '^[0-9a-f]{64}$' or r is null or r !~ '^[a-z0-9-]{3,48}$'
    or op is null or op not in ('list-rooms', 'rename-room', 'delete-room')
    or jsonb_typeof(d) is distinct from 'object' or length(d::text) > 1000 then
    raise exception 'Invalid room request';
  end if;

  select id into requester from sb_private.guests
    where token_hash = encode(sha256(convert_to(t, 'UTF8')), 'hex');

  if op = 'list-rooms' then
    select coalesce(jsonb_agg(
      jsonb_build_object('room', room.slug, 'title', room.title, 'host', room.host = requester)
      order by lower(room.title), room.slug
    ), '[]'::jsonb) into room_list
    from sb_private.rooms room where requester = any(room.members);
    return jsonb_build_object('rooms', room_list);
  end if;

  if requester is null then raise exception 'Join the room to manage it'; end if;
  select * into current_room from sb_private.rooms where slug = r for update;
  if not found then raise exception 'Room unavailable'; end if;
  if requester is distinct from current_room.host then raise exception 'Host only'; end if;
  if current_room.job is not null and (current_room.started is null or current_room.started >= clock_timestamp() - interval '2 minutes') then
    raise exception 'Wait for the current run to finish';
  end if;

  if op = 'rename-room' then
    if jsonb_typeof(d->'title') is distinct from 'string'
      or coalesce(length(room_title), 0) not between 1 and 40 or room_title ~ '[[:cntrl:]]' then
      raise exception 'Enter a room name from 1 to 40 characters';
    end if;
    update sb_private.rooms set title = room_title, rev = current_room.rev + 1 where slug = r;
  else
    select array_agg(agent_id) into room_agents from sb_private.room_agents where room = r;
    insert into sb_private.deleted_rooms (slug) values (r);
    delete from sb_private.rooms where slug = r;
    delete from sb_private.guests where id = any(room_agents) and token_hash = 'agent:' || id::text;
  end if;

  insert into public.sb_ticks (topic, rev) values (topic_id, current_room.rev + 1)
    on conflict (topic) do update set rev = excluded.rev;

  if op = 'delete-room' then return jsonb_build_object('deletedRoom', r); end if;
  return public.sb_play(t, r, 'state');
end;
$$;

create function public.sb_manage_room(t text, r text, op text, d jsonb default '{}')
returns jsonb language sql security definer set search_path = '' as $$
  select sb_private.manage_room(t, r, op, d);
$$;

create function public.sb_account_manage_room(r text, op text, d jsonb default '{}')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  current_user_id uuid := auth.uid();
  current_token text;
begin
  if current_user_id is null then raise insufficient_privilege using message = 'Sign in to continue'; end if;
  select room_token into current_token from sb_private.account_rooms where user_id = current_user_id;
  if current_token is null and op = 'list-rooms' then return jsonb_build_object('rooms', '[]'::jsonb); end if;
  if current_token is null then raise exception 'Join the room to manage it'; end if;
  return sb_private.manage_room(current_token, r, op, d);
end;
$$;

revoke all on function sb_private.reject_deleted_room_slug() from public, anon, authenticated;
revoke all on function sb_private.manage_room(text, text, text, jsonb) from public, anon, authenticated;
revoke all on function public.sb_manage_room(text, text, text, jsonb) from public, anon, authenticated;
revoke all on function public.sb_account_manage_room(text, text, jsonb) from public, anon, authenticated;
grant execute on function public.sb_manage_room(text, text, text, jsonb) to anon;
grant execute on function public.sb_account_manage_room(text, text, jsonb) to authenticated;
