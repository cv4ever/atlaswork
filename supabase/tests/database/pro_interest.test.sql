-- Interest in Pro (launch plan D12, step 2): who may ask for a trial, who starts it, reservations, and the link an
-- account came from, which only the account sets, once, in its first day, and only the service role reads.
begin;
create extension if not exists pgtap with schema extensions;
select plan(26);
-- Auth sets created_at on every real account; a bare insert here leaves it null, so the tests set it.
insert into auth.users (id, created_at) values ('00000000-0000-0000-0000-000000000301', now()), ('00000000-0000-0000-0000-000000000302', now());
insert into auth.users (id, invited_at, created_at) values ('00000000-0000-0000-0000-000000000303', now(), now());
insert into auth.users (id, created_at) values ('00000000-0000-0000-0000-000000000304', now() - interval '3 days');

-- Signed out, nothing here is callable, and counts take only a well-formed tag.
set local role anon;
select throws_ok($$ select public.request_trial() $$, '42501', null, 'signed-out callers cannot ask for a trial');
select throws_ok($$ select public.reserve_pro() $$, '42501', null, 'signed-out callers cannot reserve');
select throws_ok($$ select public.set_account_source('dm') $$, '42501', null, 'signed-out callers cannot set a source');
select lives_ok($$ select public.count_usage('demo_opened', 'hn:show') $$, 'anon counts a moment under a link''s tag');
select throws_ok($$ select public.count_usage('demo_opened', 'Ana Silva <ana@x>') $$, '23514', null, 'a tag outside the format is refused');

-- The link a new account came from: once, by itself, in its first day.
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000301", "role": "authenticated"}';
select lives_ok($$ select public.set_account_source('dm:family') $$, 'a new account records its link');
select lives_ok($$ select public.set_account_source('linkedin') $$, 'a second link runs');
select throws_ok($$ select source from public.account_sources $$, '42501', null, 'an account cannot read sources');
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000304", "role": "authenticated"}';
select lives_ok($$ select public.set_account_source('hn') $$, 'an older account''s link runs');
reset role;
select is((select source::text from public.account_sources where user_id = '00000000-0000-0000-0000-000000000301'), 'dm:family', '...but the first link stays');
select is((select count(*)::int from public.account_sources where user_id = '00000000-0000-0000-0000-000000000304'), 0, '...and an account older than a day isn''t counted as a sign-up');

-- Trial requests: a Free account that never had a trial asks once; the admin page starts it.
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000301", "role": "authenticated"}';
select lives_ok($$ select public.request_trial() $$, 'a Free account asks for a trial');
select lives_ok($$ select public.request_trial() $$, 'asking again runs');
select is((select count(*)::int from public.trial_requests), 1, 'the account reads its one request');
select throws_ok($$ update public.trial_requests set started_at = now() $$, '42501', null, 'an account cannot start its own trial');
select throws_ok($$ select public.start_requested_trial('00000000-0000-0000-0000-000000000301') $$, '42501', null, 'nor through the admin''s function');
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000303", "role": "authenticated"}';
select throws_ok($$ select public.request_trial() $$, '42501', null, 'an account already on a trial cannot ask');
select is((select count(*)::int from public.trial_requests), 0, 'nor read another account''s request');
set local role service_role;
select lives_ok($$ select public.start_requested_trial('00000000-0000-0000-0000-000000000301') $$, 'the admin page starts the trial');
select throws_ok($$ select public.start_requested_trial('00000000-0000-0000-0000-000000000302') $$, '22023', null, 'not for an account that didn''t ask');
reset role;
select is((select plan from public.entitlements where user_id = '00000000-0000-0000-0000-000000000301'), 'trial', 'the account is on the trial');
select is((select count from public.usage_counts where event = 'trial_requested' and source = 'dm:family'), 1, 'the request counted once, under its link');

-- Reservations: reserve, read your own, take it back.
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-000000000302", "role": "authenticated"}';
select lives_ok($$ select public.reserve_pro(), public.reserve_pro() $$, 'an account reserves, twice over');
select is((select count(*)::int from public.pro_reservations), 1, '...and reads one reservation');
select lives_ok($$ select public.cancel_pro_reservation() $$, 'it takes the reservation back');
reset role;
select is((select array[(select count from public.usage_counts where event = 'pro_reserved' and source = ''),
  (select count from public.usage_counts where event = 'pro_unreserved' and source = '')]), array[1, 1], 'reserving and taking back count once each');

select * from finish();
rollback;
