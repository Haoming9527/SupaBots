create table sb_private.voice_calls (
  caller uuid primary key references sb_private.guests(id) on delete cascade,
  room text not null references sb_private.rooms(slug) on delete cascade,
  lease uuid not null,
  budget_day date not null,
  expires_at timestamptz not null
);

alter table sb_private.voice_calls enable row level security;
revoke all on sb_private.voice_calls from public, anon, authenticated;

create function sb_private.voice_call(t text, r text, d jsonb)
returns jsonb language plpgsql set search_path = '' as $$
declare
  operation text := d ->> 'op';
  caller_id uuid;
  last_success timestamptz;
  room_members uuid[];
  target_id uuid;
  target_profile jsonb;
  reservation sb_private.voice_calls%rowtype;
  call_time timestamptz;
  lease_id uuid;
  usage_day date;
begin
  if t is null or t !~ '^[0-9a-f]{64}$' or r is null or r !~ '^[a-z0-9-]{3,48}$' then
    return jsonb_build_object('error', 'membership');
  end if;
  if operation is null or operation not in ('reserve', 'settle') or length(d::text) > 1000 then
    return jsonb_build_object('error', 'invalid');
  end if;

  -- Match the room-before-guest lock order in the other room RPCs.
  if operation = 'reserve' then
    select members into room_members from sb_private.rooms where slug = r for share;
  end if;
  select id, last_voice into caller_id, last_success from sb_private.guests
    where token_hash = encode(sha256(convert_to(t, 'UTF8')), 'hex') for update;
  if caller_id is null then
    return jsonb_build_object('error', 'membership');
  end if;

  if operation = 'settle' then
    if jsonb_typeof(d -> 'accepted') is distinct from 'boolean' then
      return jsonb_build_object('error', 'invalid');
    end if;
    delete from sb_private.voice_calls
      where caller = caller_id and room = r and lease::text = d ->> 'lease'
      returning budget_day into usage_day;
    if not found then return jsonb_build_object('settled', false); end if;

    if (d -> 'accepted') = 'true'::jsonb then
      update sb_private.guests set last_voice = clock_timestamp() where id = caller_id;
    else
      update sb_private.daily_usage set calls = greatest(calls - 10, 0) where day = usage_day;
    end if;
    return jsonb_build_object('settled', true);
  end if;

  if not coalesce(caller_id = any(room_members), false) then
    return jsonb_build_object('error', 'membership');
  end if;
  if d ? 'target' and not coalesce(d ->> 'target' ~* '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$', false) then
    return jsonb_build_object('error', 'target');
  end if;
  target_id := coalesce((d ->> 'target')::uuid, caller_id);
  if not target_id = any(room_members) then return jsonb_build_object('error', 'target'); end if;
  select profile into target_profile from sb_private.guests where id = target_id;
  if target_profile is null then return jsonb_build_object('error', 'target'); end if;

  call_time := clock_timestamp();
  if last_success + interval '1 minute' > call_time then
    return jsonb_build_object('error', 'cooldown',
      'retryAfter', ceil(extract(epoch from (last_success + interval '1 minute' - call_time)))::integer);
  end if;
  select * into reservation from sb_private.voice_calls where caller = caller_id;
  if reservation.expires_at > call_time then
    return jsonb_build_object('error', 'pending',
      'retryAfter', ceil(extract(epoch from (reservation.expires_at - call_time)))::integer);
  end if;
  if not public.sb_budget(t, r, 10) then return jsonb_build_object('error', 'budget'); end if;

  -- Leave the debit for expired reservations with an unknown provider outcome.
  lease_id := gen_random_uuid();
  insert into sb_private.voice_calls (caller, room, lease, budget_day, expires_at)
    values (caller_id, r, lease_id, current_date, call_time + interval '35 seconds')
    on conflict (caller) do update set room = excluded.room, lease = excluded.lease,
      budget_day = excluded.budget_day, expires_at = excluded.expires_at;
  return jsonb_build_object('lease', lease_id, 'caller', caller_id,
    'bot', jsonb_build_object('name', target_profile ->> 'name', 'personality', target_profile ->> 'personality'));
end;
$$;

create function public.sb_voice_call(t text, r text, d jsonb)
returns jsonb language sql security definer set search_path = '' as $$
  select sb_private.voice_call(t, r, d);
$$;

create function public.sb_account_voice_call(r text, d jsonb)
returns jsonb language sql security definer set search_path = '' as $$
  select sb_private.voice_call((
    select room_token from sb_private.account_rooms where user_id = (select auth.uid())
  ), r, d);
$$;

revoke all on function sb_private.voice_call(text, text, jsonb) from public, anon, authenticated;
revoke all on function public.sb_voice_call(text, text, jsonb) from public, anon, authenticated;
revoke all on function public.sb_account_voice_call(text, jsonb) from public, anon, authenticated;
grant execute on function public.sb_voice_call(text, text, jsonb) to anon;
grant execute on function public.sb_account_voice_call(text, jsonb) to authenticated;
