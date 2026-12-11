-- Applied to project budget-tracker on 2026-12-11. People invited into an owner's household share the owner's budget row.
create table public.household_members (
  member_id uuid primary key references auth.users(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  email text not null,
  owner_email text,
  invited_at timestamptz not null default now(),
  check (member_id <> owner_id)
);
create index household_members_owner_idx on public.household_members(owner_id);
alter table public.household_members enable row level security;
revoke all on public.household_members from anon, authenticated;
grant select on public.household_members to authenticated;  -- writes only through the manage-users function

create or replace function private.my_owner() returns uuid
language sql stable security definer set search_path = '' as $$
  select coalesce((select m.owner_id from public.household_members m where m.member_id = (select auth.uid())), (select auth.uid()))
$$;
revoke all on function private.my_owner() from public;
grant usage on schema private to authenticated;
grant execute on function private.my_owner() to authenticated;

create policy "household can read members" on public.household_members for select to authenticated
  using (owner_id = (select private.my_owner()));

drop policy "owner can read" on public.budgets;
drop policy "owner can insert" on public.budgets;
drop policy "owner can update" on public.budgets;
create policy "household can read" on public.budgets for select to authenticated using (user_id = (select private.my_owner()));
create policy "household can insert" on public.budgets for insert to authenticated with check (user_id = (select private.my_owner()));
create policy "household can update" on public.budgets for update to authenticated using (user_id = (select private.my_owner())) with check (user_id = (select private.my_owner()));
