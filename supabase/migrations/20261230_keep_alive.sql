-- Lets the scheduled keep-alive (api/keepalive.js) touch the database without a login.
-- It takes no input, returns only a timestamp, and writes at most once a minute.
create table private.keep_alive (
  id boolean primary key default true check (id),
  last_ping timestamptz not null default now(),
  pings bigint not null default 0
);
alter table private.keep_alive enable row level security;
revoke all on private.keep_alive from public, anon, authenticated;
insert into private.keep_alive default values;

create function public.keep_alive() returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare t timestamptz;
begin
  update private.keep_alive set last_ping = now(), pings = pings + 1
   where last_ping < now() - interval '1 minute';
  select last_ping into t from private.keep_alive;
  return t;
end $$;
revoke all on function public.keep_alive() from public, authenticated;
grant execute on function public.keep_alive() to anon;
