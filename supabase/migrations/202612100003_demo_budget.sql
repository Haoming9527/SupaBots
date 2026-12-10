create table sb_private.daily_usage (day date primary key, calls integer not null default 0);
create function public.sb_budget(t text, r text, units integer) returns boolean
language plpgsql security definer set search_path='' as $$
begin
  if units not in (1,3,6,10) or units is null or not exists (
    select 1 from sb_private.guests g join sb_private.rooms m on g.id=any(m.members)
    where g.token_hash=encode(sha256(convert_to(t,'UTF8')),'hex') and m.slug=r
  ) then return false; end if;
  insert into sb_private.daily_usage(day,calls) values(current_date,units)
    on conflict(day) do update set calls=sb_private.daily_usage.calls+excluded.calls
    where sb_private.daily_usage.calls+excluded.calls<=300;
  return found;
end $$;
revoke all on function public.sb_budget(text,text,integer) from public;
grant execute on function public.sb_budget(text,text,integer) to anon,authenticated;
