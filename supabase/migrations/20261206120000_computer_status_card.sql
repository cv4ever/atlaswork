-- The computers' live card in a reply (agents-design D90): the app draws each computer's memory and drives from its last
-- status report (D88), so the account reads its own computers' reports. Only the poll still writes them.
grant select (stats, stats_at) on public.computers to authenticated;
