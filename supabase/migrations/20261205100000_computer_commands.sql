-- Commands on a computer (agents-design D86): whether agents may send that computer commands to run. The computer's own
-- window turns it on, and every device of the account reads it; the list of commands that run without asking stays on
-- the computer. A command's Run is a job of kind `command` waiting for that computer, which its helper claims like a
-- reply (`computer_poll`) and its app runs.
alter table public.computers add column commands boolean not null default false;
grant select (commands) on public.computers to authenticated;

-- Turns one of your computers' commands on or off. False when it isn't yours.
create function public.set_computer_commands(p_id uuid, p_on boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
begin
  if me is null or coalesce((select auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  update public.computers set commands = coalesce(p_on, false) where id = p_id and user_id = me;
  return found;
end;
$$;

revoke execute on function public.set_computer_commands from public, anon, authenticated;
grant execute on function public.set_computer_commands to authenticated;

alter table public.agent_jobs drop constraint agent_jobs_kind_check;
alter table public.agent_jobs add constraint agent_jobs_kind_check check (kind in ('reply', 'handoff', 'tidy', 'command'));
