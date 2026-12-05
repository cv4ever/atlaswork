-- Devices that approve commands (agents-design D86 slice 3): each device that sets up a passkey for approving offers its
-- public key here, so a computer's own window can list it; the computer trusts it only after a native dialog there,
-- and keeps its own list, so a key added here approves nothing by itself. Only public keys: the passkey stays on the
-- device. Signed in, you add, list and remove yours; at most twenty.
create table public.approvers (
  id text primary key check (length(id) between 16 and 400 and id ~ '^[A-Za-z0-9_-]+$'),
  user_id uuid not null references auth.users on delete cascade,
  name text not null check (length(name) between 1 and 80),
  public_key text not null check (length(public_key) between 40 and 400),
  created_at timestamptz not null default now()
);
create index approvers_user on public.approvers (user_id);

alter table public.approvers enable row level security;
create policy "Users read their own approvers" on public.approvers for select to authenticated
  using ((select auth.uid()) = user_id);
revoke all on public.approvers from anon, authenticated;
grant select (id, name, public_key, created_at) on public.approvers to authenticated;

-- Offers this device's passkey for approving commands, or renames it. False when that passkey is someone else's.
create function public.add_approver(p_id text, p_name text, p_key text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  label text := left(btrim(coalesce(p_name, '')), 80);
begin
  if me is null or coalesce((select auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if label = '' then raise exception 'a device needs a name' using errcode = '22023'; end if;
  if exists (select 1 from public.approvers where id = p_id and user_id <> me) then return false; end if;
  if not exists (select 1 from public.approvers where id = p_id)
    and (select count(*) from public.approvers where user_id = me) >= 20 then
    raise exception 'Twenty devices is the most an account can have. Remove one first.' using errcode = '53400';
  end if;
  insert into public.approvers (id, user_id, name, public_key) values (p_id, me, label, p_key)
    on conflict (id) do update set name = excluded.name;
  return true;
end;
$$;

-- Removes one of your approving devices from the account; computers that trust it keep their own list.
create function public.remove_approver(p_id text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
begin
  if me is null or coalesce((select auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  delete from public.approvers where id = p_id and user_id = me;
  return found;
end;
$$;

revoke execute on function public.add_approver, public.remove_approver from public, anon, authenticated;
grant execute on function public.add_approver, public.remove_approver to authenticated;
