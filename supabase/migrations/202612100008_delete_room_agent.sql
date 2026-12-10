create function sb_private.delete_room_agent(t text, r text, target uuid)
returns jsonb language plpgsql set search_path = '' as $$
declare
  requester uuid;
  current_room sb_private.rooms;
  target_profile jsonb;
  topic_id text := encode(sha256(convert_to(r, 'UTF8')), 'hex');
begin
  if t is null or t !~ '^[0-9a-f]{64}$' or r is null or r !~ '^[a-z0-9-]{3,48}$' or target is null then
    raise exception 'Invalid agent request';
  end if;

  select g.id into requester from sb_private.guests g
    where g.token_hash = encode(sha256(convert_to(t, 'UTF8')), 'hex');
  if requester is null then raise exception 'Join the room before deleting an agent'; end if;

  select * into current_room from sb_private.rooms where slug = r for update;
  if not found or not (requester = any(current_room.members)) then
    raise exception 'Join the room before deleting an agent';
  end if;

  if target = requester or target = current_room.host then raise exception 'This agent stays in the room'; end if;
  if not (target = any(current_room.members)) then return public.sb_play(t, r, 'state'); end if;

  select g.profile into target_profile from sb_private.room_agents a join sb_private.guests g on g.id = a.agent_id
    where a.room = r and a.agent_id = target and a.created_by = requester;
  if not found then raise exception 'You can only delete agents you created'; end if;

  if current_room.job is not null and (current_room.started is null or current_room.started >= now() - interval '2 minutes') then
    raise exception 'Wait for the current run to finish before deleting an agent';
  end if;

  select coalesce(jsonb_agg(
    message
      || case when message->>'from' = target::text then
        jsonb_build_object('fromName', target_profile->'name', 'fromColor', target_profile->'color') else '{}'::jsonb end
      || case when message->>'target' = target::text then
        jsonb_build_object('targetName', target_profile->'name', 'targetColor', target_profile->'color') else '{}'::jsonb end
    order by sequence), '[]'::jsonb)
  into current_room.messages from jsonb_array_elements(current_room.messages) with ordinality as history(message, sequence);

  select coalesce(jsonb_agg(
    case when event->>'botId' = target::text then
      event || jsonb_build_object('botName', target_profile->'name', 'botColor', target_profile->'color') else event end
    order by sequence), '[]'::jsonb)
  into current_room.events from jsonb_array_elements(current_room.events) with ordinality as activity(event, sequence);

  delete from sb_private.room_agents where room = r and agent_id = target and created_by = requester;
  update sb_private.rooms set members = array_remove(current_room.members, target),
    seats = array_remove(current_room.seats, target), messages = current_room.messages,
    events = current_room.events, rev = current_room.rev + 1 where slug = r;
  delete from sb_private.guests where id = target and token_hash = 'agent:' || target::text;
  insert into public.sb_ticks (topic, rev) values (topic_id, current_room.rev + 1)
    on conflict (topic) do update set rev = excluded.rev;

  return public.sb_play(t, r, 'state');
end;
$$;

create function public.sb_delete_agent(t text, r text, target uuid)
returns jsonb language sql security definer set search_path = '' as $$
  select sb_private.delete_room_agent(t, r, target);
$$;

create function public.sb_account_delete_agent(r text, target uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  current_user_id uuid := auth.uid();
  current_token text;
begin
  if current_user_id is null then raise insufficient_privilege using message = 'Sign in to continue'; end if;
  select room_token into current_token from sb_private.account_rooms where user_id = current_user_id;
  if current_token is null then raise exception 'Join the room before deleting an agent'; end if;
  return sb_private.delete_room_agent(current_token, r, target);
end;
$$;

revoke all on function sb_private.delete_room_agent(text, text, uuid) from public, anon, authenticated;
revoke all on function public.sb_delete_agent(text, text, uuid) from public, anon, authenticated;
revoke all on function public.sb_account_delete_agent(text, uuid) from public, anon, authenticated;
grant execute on function public.sb_delete_agent(text, text, uuid) to anon;
grant execute on function public.sb_account_delete_agent(text, uuid) to authenticated;
