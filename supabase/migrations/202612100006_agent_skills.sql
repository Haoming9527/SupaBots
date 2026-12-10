create function sb_private.set_agent_skill(t text, r text, target uuid, skill text, enabled boolean)
returns jsonb language plpgsql set search_path = '' as $$
declare
  actor uuid;
  room_members uuid[];
  room_revision integer;
  next_skills jsonb;
begin
  if r is null or r !~ '^[a-z0-9-]{3,48}$' or target is null
    or skill is distinct from 'impeccable' or enabled is null then
    raise invalid_parameter_value using message = 'Choose a room agent and a supported skill';
  end if;

  if t is null or t !~ '^[0-9a-f]{64}$' then
    raise insufficient_privilege using message = 'Join the room before changing agent skills';
  end if;

  select id into actor from sb_private.guests
    where token_hash = encode(sha256(convert_to(t, 'UTF8')), 'hex');
  if actor is null then
    raise insufficient_privilege using message = 'Join the room before changing agent skills';
  end if;

  select members into room_members from sb_private.rooms where slug = r for update;
  if not coalesce(actor = any(room_members), false)
    or not coalesce(target = any(room_members), false) then
    raise insufficient_privilege using message = 'Choose an agent in your room';
  end if;

  if target <> actor and not exists (
    select 1 from sb_private.room_agents
    where room = r and agent_id = target and created_by = actor
  ) then
    raise insufficient_privilege using message = 'Only the agent owner can change its skills';
  end if;

  next_skills := case when enabled then jsonb_build_array(skill) else '[]'::jsonb end;
  update sb_private.guests
    set profile = jsonb_set(profile, '{skills}', next_skills)
    where id = target and coalesce(profile -> 'skills', '[]'::jsonb) is distinct from next_skills;

  if found then
    update sb_private.rooms set rev = rev + 1 where slug = r returning rev into room_revision;
    insert into public.sb_ticks (topic, rev)
      values (encode(sha256(convert_to(r, 'UTF8')), 'hex'), room_revision)
      on conflict (topic) do update set rev = excluded.rev;
  end if;

  return jsonb_build_object('skills', next_skills);
end;
$$;

create function public.sb_set_agent_skill(t text, r text, target uuid, skill text, enabled boolean)
returns jsonb language sql security definer set search_path = '' as $$
  select sb_private.set_agent_skill(t, r, target, skill, enabled);
$$;

create function public.sb_account_set_agent_skill(r text, target uuid, skill text, enabled boolean)
returns jsonb language sql security definer set search_path = '' as $$
  select sb_private.set_agent_skill((
    select room_token from sb_private.account_rooms where user_id = (select auth.uid())
  ), r, target, skill, enabled);
$$;

revoke all on function sb_private.set_agent_skill(text, text, uuid, text, boolean) from public, anon, authenticated;
revoke all on function public.sb_set_agent_skill(text, text, uuid, text, boolean) from public, anon, authenticated;
revoke all on function public.sb_account_set_agent_skill(text, uuid, text, boolean) from public, anon, authenticated;
grant execute on function public.sb_set_agent_skill(text, text, uuid, text, boolean) to anon;
grant execute on function public.sb_account_set_agent_skill(text, uuid, text, boolean) to authenticated;
