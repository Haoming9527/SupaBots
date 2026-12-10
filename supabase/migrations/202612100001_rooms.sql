-- Only rev and a one-way topic identifier are readable through Realtime.
create schema if not exists sb_private;
revoke all on schema sb_private from public, anon, authenticated;
create table sb_private.guests (
  token_hash text primary key, id uuid unique not null default gen_random_uuid(),
  profile jsonb not null, last_ask timestamptz, last_room timestamptz
);
create table sb_private.rooms (
  slug text primary key, title text not null, host uuid not null, members uuid[] not null,
  seats uuid[] not null default '{}', messages jsonb not null default '[]', extra jsonb,
  rev integer not null default 0, started timestamptz, job uuid, events jsonb default '[]',
  result jsonb, last_run timestamptz, last_team jsonb, closed boolean not null default false
);
create table public.sb_ticks(topic text primary key, rev integer not null);
alter table public.sb_ticks enable row level security;
revoke all on public.sb_ticks from anon,authenticated;
grant select on public.sb_ticks to anon,authenticated;
create policy read_ticks on public.sb_ticks for select to anon,authenticated using (true);
alter publication supabase_realtime add table public.sb_ticks;

create function public.sb_play(t text, r text, op text, d jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  h text := encode(sha256(convert_to(t,'UTF8')),'hex');
  topic_id text := encode(sha256(convert_to(r,'UTF8')),'hex');
  me uuid; prof jsonb; rm sb_private.rooms; b uuid; out_doc jsonb; roster jsonb; msg jsonb;
  body text; stamp bigint := (extract(epoch from clock_timestamp())*1000)::bigint;
  reserved uuid; n text; changed boolean := false;
begin
  if t is null or t !~ '^[0-9a-f]{64}$' or r is null or r !~ '^[a-z0-9-]{3,48}$' or length(d::text)>20000 then raise exception 'Invalid request'; end if;
  select id,profile into me,prof from sb_private.guests where token_hash=h;
  if op='join' and me is null then
    n:=left(btrim(d->>'owner'),32);
    if coalesce(n,'')='' then raise exception 'Enter your name'; end if;
    prof:=jsonb_build_object('owner',n,'name',left(coalesce(d->>'name','Node'),20),'personality','Curious','color',case when d->>'color' ~ '^#[0-9A-Fa-f]{6}$' then d->>'color' else '#3ecf8e' end);
    insert into sb_private.guests(token_hash,profile) values(h,prof) on conflict do nothing;
    select id,profile into me,prof from sb_private.guests where token_hash=h;
  end if;
  if op='state' then select * into rm from sb_private.rooms where slug=r;
  else select * into rm from sb_private.rooms where slug=r for update; end if;
  if op='state' and (me is null or rm.slug is null or not (me=any(rm.members))) then
    return jsonb_build_object('title',coalesce(rm.title,'Builder Day SG'),'count',coalesce(cardinality(rm.members),0),'known',me is not null,'exists',rm.slug is not null);
  end if;
  if me is null then raise exception 'Join first'; end if;
  if op='join' or op='create' then
    if rm.slug is null then
      if r<>'sg' and r<>'builder-day' and op<>'create' then raise exception 'Room unavailable'; end if;
      update sb_private.guests set last_room=now() where id=me and (last_room is null or last_room<now()-interval '2 seconds');
      if not found then raise exception 'Try again in a moment'; end if;
      insert into sb_private.rooms(slug,title,host,members,seats)
        values(r,case when r='builder-day' then 'Builder Day SG' else coalesce(nullif(left(btrim(d->>'title'),40),''),'Coding room') end,me,array[me],array[me])
        on conflict do nothing;
      select * into rm from sb_private.rooms where slug=r for update;
      changed:=true;
    elsif op='create' then raise exception 'Room already exists'; end if;
    if not me=any(rm.members) then
      if cardinality(rm.members)>=150 then raise exception 'Room full'; end if;
      rm.members:=array_append(rm.members,me);
      changed:=true;
    end if;
  end if;
  if rm.slug is null or not me=any(rm.members) then raise exception 'Join first'; end if;
  if rm.started<now()-interval '2 minutes' then rm.job:=null; rm.started:=null; end if;
  if op in ('run','cancel','finish','stage','seat') and me<>rm.host then raise exception 'Host only'; end if;
  if op in ('profile','seat','volunteer','extra','run') and rm.job is not null then raise exception 'A run is active'; end if;
  if op='profile' then
    if coalesce(length(btrim(d->>'name')),0) not between 1 and 20 or coalesce(d->>'color','') !~ '^#[0-9A-Fa-f]{6}$' then raise exception 'Invalid bot details'; end if;
    prof:=prof||jsonb_build_object('name',btrim(d->>'name'),'personality',left(coalesce(d->>'personality','Curious'),80),'color',d->>'color');
    update sb_private.guests set profile=prof where id=me;
  elsif op in ('say','reply','ask') then
    body:=left(btrim(d->>'body'),case when op='reply' then 1800 else 500 end);
    if coalesce(body,'')='' then raise exception 'Empty message'; end if;
    b:=(d->>'target')::uuid;
    if op<>'say' and (b is null or not b=any(rm.members)) then raise exception 'Unknown bot'; end if;
    if op='ask' then
      update sb_private.guests set last_ask=now() where id=me and (last_ask is null or last_ask<now()-interval '4 seconds');
      if not found then raise exception 'Wait a few seconds before asking again'; end if;
    end if;
    if op='reply' and not exists(select 1 from jsonb_array_elements(rm.messages) a where a->>'request'=d->>'request' and a->>'from'=me::text and a->>'target'=b::text and a->>'kind'='ask') then raise exception 'Unknown question';end if;
    msg:=jsonb_build_object('id',gen_random_uuid(),'at',stamp,'from',me,'target',b,'kind',op,'body',body,'request',case when op='ask' then gen_random_uuid()::text else null end);
    rm.messages:=rm.messages||jsonb_build_array(msg);
    if jsonb_array_length(rm.messages)>64 then rm.messages:=rm.messages-0; end if;
  elsif op='volunteer' then
    if me=any(rm.seats) then rm.seats:=array_remove(rm.seats,me); else rm.seats:=array_append(rm.seats,me); end if;
  elsif op='seat' then
    b:=(d->>'id')::uuid;
    if b is null or not b=any(rm.seats) then raise exception 'Choose a volunteer'; end if;
    rm.seats:=array_prepend(b,array_remove(rm.seats,b));
  elsif op='extra' then
    if jsonb_typeof(d->'ids') is distinct from 'array' or jsonb_array_length(d->'ids')>30 or length(d::text)>600 or coalesce(d->>'limit','') !~ '^[1-9][0-9]?$' or jsonb_typeof(d->'limit') is distinct from 'number' or jsonb_typeof(d->'candidate') is distinct from 'string' or length(trim(d->>'candidate')) not between 1 and 30 or exists(select 1 from jsonb_array_elements(d->'ids') x where jsonb_typeof(x)<>'string' or length(trim(x#>>'{}')) not between 1 and 30) then raise exception 'Invalid test case'; end if;
    rm.extra:=jsonb_build_object('ids',d->'ids','candidate',d->'candidate','limit',d->'limit');
  elsif op='run' then
    if cardinality(rm.seats)=0 then raise exception 'Volunteer a bot first'; end if;
    if rm.last_run>now()-interval '6 seconds' then raise exception 'Wait a moment before starting again'; end if;
    rm.job:=gen_random_uuid(); reserved:=rm.job; rm.started:=now();rm.last_run:=now();
    rm.events:='[]';rm.result:=null;
    select jsonb_agg(g.profile||jsonb_build_object('id',g.id) order by array_position(rm.seats,g.id)) into rm.last_team from sb_private.guests g where g.id=any(rm.seats[1:3]);
  elsif op in ('stage','finish','cancel') then
    if op<>'cancel' and (rm.job is null or rm.job::text is distinct from d->>'job') then raise exception 'Run stopped'; end if;
    if op='stage' then
      if jsonb_array_length(rm.events)>=8 then raise exception 'Step limit'; end if;
      rm.events:=rm.events||jsonb_build_array(jsonb_build_object('step',left(d->>'step',16),'body',left(d->>'body',500),'botId',(d->>'botId')::uuid));
    else
      rm.result:=case when op='finish' then d->'result' else null end;
      rm.started:=null;rm.job:=null;
      if op='cancel' then rm.events:='[]'; end if;
    end if;
  elsif op not in ('join','create','state') then raise exception 'Invalid action'; end if;
  if changed or op not in ('state','join','create') then
    rm.rev:=rm.rev+1;
    update sb_private.rooms set members=rm.members,seats=rm.seats,messages=rm.messages,extra=rm.extra,rev=rm.rev,started=rm.started,job=rm.job,events=rm.events,result=rm.result,last_run=rm.last_run,last_team=rm.last_team where slug=r;
    insert into public.sb_ticks values(topic_id,rm.rev) on conflict(topic) do update set rev=excluded.rev;
  end if;
  select jsonb_agg(g.profile||jsonb_build_object('id',g.id) order by array_position(rm.members,g.id)) into roster from sb_private.guests g where g.id=any(rm.members);
  out_doc:=jsonb_build_object('room',r,'title',rm.title,'topic',topic_id,'rev',rm.rev,'me',me,'host',rm.host,'bots',roster,'seats',rm.seats,'messages',rm.messages,'extra',rm.extra,'events',rm.events,'result',rm.result,'running',rm.job is not null,'team',rm.last_team);
  if reserved is not null then out_doc:=out_doc||jsonb_build_object('job',reserved);end if;
  return out_doc;
end $$;
revoke all on function public.sb_play(text,text,text,jsonb) from public;
grant execute on function public.sb_play(text,text,text,jsonb) to anon,authenticated;
