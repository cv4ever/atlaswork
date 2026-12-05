-- Each computer's status (agents-design D88): every few minutes its desktop app reports free space per drive, memory,
-- processor cores and time since start, and its helper's poll records the report on the computer's row with when it
-- came. Every agent's `computer_status` reads it through the agent function, so a question about the computers runs
-- nothing on them. Only the poll writes it and only the functions read it (the service role): the account's own select
-- grant names its columns, which leave these out. A helper from before this sends none and leaves them null; the
-- function checks a report's shape again before an agent reads it.
alter table public.computers
  add column stats jsonb check (stats is null or jsonb_typeof(stats) = 'object' and octet_length(stats::text) <= 4000),
  add column stats_at timestamptz;

-- A new argument with a default: PostgREST calls from older helpers, with p_token and p_version, still resolve to it.
drop function public.computer_poll(text, text);
create function public.computer_poll(p_token text, p_version text default null, p_stats jsonb default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  job jsonb := public.next_computer_job(p_token);
  computer uuid;
  owner uuid;
  asked uuid;
  words text;
begin
  select id, user_id into computer, owner from public.computers
    where token_hash = encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex');
  update public.computers set version = p_version
    where id = computer and p_version ~ '^[0-9]{1,4}\.[0-9]{1,4}\.[0-9]{1,6}$' and version is distinct from p_version;
  update public.computers set stats = p_stats, stats_at = now()
    where id = computer and jsonb_typeof(p_stats) = 'object' and octet_length(p_stats::text) <= 4000;
  update public.computer_searches set claimed_at = now()
    where id = (select s.id from public.computer_searches s where s.computer_id = computer and s.claimed_at is null
      and s.created_at > now() - interval '20 seconds' order by s.created_at limit 1 for update skip locked)
    returning id, computer_searches.query into asked, words;
  return jsonb_build_object('job', job, 'busy', exists (select 1 from public.agent_jobs where user_id = owner
      and (state in ('waiting', 'running') or created_at > now() - interval '1 minute' or ended_at > now() - interval '1 minute')),
    'search', case when asked is null then null else jsonb_build_object('id', asked, 'query', words) end);
end;
$$;
revoke execute on function public.computer_poll from public, anon, authenticated;
grant execute on function public.computer_poll to anon, authenticated;
