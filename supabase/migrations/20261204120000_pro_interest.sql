-- Interest in Pro (launch plan D12 and step 2, 2026-12-04): a Free account may ask for the hosted model's 14-day
-- trial, which the admin page starts, and may reserve Pro's founding year with no charge, so we can write to it when
-- Pro opens. Each account also keeps the link that brought it (`utm_source` and `utm_content`, as the waitlist's
-- `source` did), and the anonymous counts carry that tag too, so the funnel reads per link without naming anyone.

-- The tag a link carries: `source` or `source:content`, lowercase letters, digits, `_`, `.` and `-`.
create domain public.link_source as text check (value ~ '^[a-z0-9_.-]{1,32}(:[a-z0-9_.-]{1,32})?$');

-- Where an account came from. Written once, by the account itself in its first day, so an older account that later
-- follows a tagged link isn't counted as that link's sign-up. Read only by the service role.
create table public.account_sources (
  user_id uuid primary key references auth.users on delete cascade,
  source public.link_source not null,
  created_at timestamptz not null default now()
);
alter table public.account_sources enable row level security;
revoke all on public.account_sources from anon, authenticated;

create function public.set_account_source(source public.link_source) returns void
language sql security definer set search_path = '' as $$
  insert into public.account_sources (user_id, source)
  select u.id, set_account_source.source from auth.users u
  where u.id = auth.uid() and not coalesce(u.is_anonymous, false) and u.created_at > now() - interval '1 day'
  on conflict (user_id) do nothing;
$$;
revoke execute on function public.set_account_source from public, anon;
grant execute on function public.set_account_source to authenticated;

-- The anonymous counts get the link's tag ('' without one), and the moments of interest in Pro.
alter table public.usage_counts add column source text not null default '' check (source = '' or source::public.link_source is not null);
alter table public.usage_counts drop constraint usage_counts_pkey;
alter table public.usage_counts add primary key (day, event, source);
alter table public.usage_counts drop constraint usage_counts_event_check;
alter table public.usage_counts add constraint usage_counts_event_check check (event in ('onboarding_shown',
  'onboarding_domains', 'onboarding_crew', 'onboarding_ready', 'onboarding_finished', 'onboarding_skipped',
  'own_domain_added', 'starter_built', 'folder_linked', 'folder_reconnected', 'folder_unlinked', 'files_searched',
  'file_read', 'file_reply', 'onboarding_model', 'own_model_connected', 'memory_saved', 'memory_replaced',
  'memory_undone', 'memory_forgotten', 'ask_proposed', 'ask_sent', 'ask_always', 'ask_declined', 'domain_planted',
  'domain_planted_common', 'domain_keeper_changed', 'domain_look_opened', 'domain_unplanted',
  'domain_keeper_archived', 'shortcut_note', 'shortcut_atlas', 'shortcut_today', 'shortcut_needs', 'share_opened',
  'shortcut_voice', 'capture_dictated', 'capture_sorted', 'push_opened', 'agent_drafted', 'agent_drafted_existing',
  'agent_draft_saved', 'agent_draft_changed', 'agent_quiet_archived', 'agent_draft_tried', 'nav_today', 'nav_projects', 'nav_capture',
  'nav_chat', 'nav_needs', 'nav_more', 'nav_domain', 'nav_swipe', 'nav_search', 'nav_profile', 'nav_domains',
  'nav_library', 'nav_archive', 'nav_agents', 'nav_routines', 'nav_settings', 'describe_sent', 'describe_filled',
  'describe_dictated', 'describe_undone', 'describe_saved', 'project_reviewed', 'project_review_saved',
  'describe_stopped', 'agent_replied', 'agent_cant',
  'memory_learned', 'memory_learned_kept', 'memory_learned_declined',
  'demo_opened', 'trial_requested', 'pro_reserved', 'pro_unreserved'));

drop function public.count_usage(text);
-- Adds one to today's count for a moment and link; an unknown moment or a malformed tag is refused by the checks.
create function public.count_usage(event text, source text default '') returns void
language sql security definer set search_path = '' as $$
  insert into public.usage_counts as u (event, source, count) values (count_usage.event, coalesce(count_usage.source, ''), 1)
  on conflict (day, event, source) do update set count = u.count + 1;
$$;
revoke execute on function public.count_usage from public;
grant execute on function public.count_usage to anon, authenticated, service_role;

-- A Free account's request for the hosted model's trial. Only an account that never had a trial or Pro may ask; the
-- admin page starts it (`start_requested_trial`).
create table public.trial_requests (
  user_id uuid primary key references auth.users on delete cascade,
  requested_at timestamptz not null default now(),
  started_at timestamptz
);
alter table public.trial_requests enable row level security;
revoke all on public.trial_requests from anon, authenticated;
grant select on public.trial_requests to authenticated;
create policy "own trial request" on public.trial_requests for select to authenticated using (user_id = (select auth.uid()));

create function public.request_trial() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.entitlements e where e.user_id = auth.uid() and e.plan = 'free' and e.trial_ends_at is null) then
    raise exception 'Only a Free account that never had a trial can ask for one.' using errcode = '42501';
  end if;
  insert into public.trial_requests (user_id) values (auth.uid()) on conflict (user_id) do nothing;
  if found then
    perform public.count_usage('trial_requested', coalesce((select s.source from public.account_sources s where s.user_id = auth.uid()), ''));
  end if;
end $$;
revoke execute on function public.request_trial from public, anon;
grant execute on function public.request_trial to authenticated;

-- The admin page's Start trial: the hosted model for 14 days, from now.
create function public.start_requested_trial(account uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.entitlements set plan = 'trial', trial_ends_at = now() + interval '14 days'
    where user_id = account and plan = 'free' and trial_ends_at is null;
  if not found then raise exception 'That account isn''t on Free without a past trial.' using errcode = '22023'; end if;
  update public.trial_requests set started_at = now() where user_id = account and started_at is null;
  if not found then raise exception 'That account hasn''t asked for a trial.' using errcode = '22023'; end if;
end $$;
revoke execute on function public.start_requested_trial from public, anon, authenticated;
grant execute on function public.start_requested_trial to service_role;

-- A founding-year reservation: no charge and no commitment; it keeps the account so we can write to its address
-- when Pro opens. The account takes it back with `cancel_pro_reservation`, and it goes with the account.
create table public.pro_reservations (
  user_id uuid primary key references auth.users on delete cascade,
  reserved_at timestamptz not null default now()
);
alter table public.pro_reservations enable row level security;
revoke all on public.pro_reservations from anon, authenticated;
grant select on public.pro_reservations to authenticated;
create policy "own reservation" on public.pro_reservations for select to authenticated using (user_id = (select auth.uid()));

create function public.reserve_pro() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'Sign in to reserve.' using errcode = '42501';
  end if;
  insert into public.pro_reservations (user_id) values (auth.uid()) on conflict (user_id) do nothing;
  if found then
    perform public.count_usage('pro_reserved', coalesce((select s.source from public.account_sources s where s.user_id = auth.uid()), ''));
  end if;
end $$;
revoke execute on function public.reserve_pro from public, anon;
grant execute on function public.reserve_pro to authenticated;

create function public.cancel_pro_reservation() returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.pro_reservations where user_id = auth.uid();
  if found then
    perform public.count_usage('pro_unreserved', coalesce((select s.source from public.account_sources s where s.user_id = auth.uid()), ''));
  end if;
end $$;
revoke execute on function public.cancel_pro_reservation from public, anon;
grant execute on function public.cancel_pro_reservation to authenticated;
