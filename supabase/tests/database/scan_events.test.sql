-- pgTAP tests for public.scan_events (anonymous scanner statistics): insert-only for anon,
-- unreadable through the API, and the checks that keep plates and IDs out.
-- Run with `npm run db:test` (supabase test db).
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

-- A "saved" event as the app sends it (src/lib/scanner/telemetry.ts), with the fields the
-- tests vary as parameters. Runs with the caller's rights.
create function pg_temp.insert_saved(edits text[] default array['6>8'], saved_country text default 'SK')
returns void language sql as $$
	insert into public.scan_events (app_version, model, outcome, platform, frames, scan_ms, read_ms, zoom,
		torch, votes, read_len, min_prob, country_guess, country_prob, final_len, char_accuracy, exact, edits,
		saved_country, candidate_rank)
	values ('0.16.0', 'cct-xs-v2', 'saved', 'android', 7, 1834, 62, 1.5, false, 3, 7, 0.97, 'Slovakia', 0.99,
		7, 0.857, false, edits, saved_country, 0);
$$;
grant execute on function pg_temp.insert_saved(text[], text) to anon, authenticated;

-- Structure
select ok((select relrowsecurity from pg_class where oid = 'public.scan_events'::regclass), 'RLS is enabled');
select has_index('public', 'scan_events', 'scan_events_created_on', 'day index exists');

-- anon: insert only
set local role anon;
select lives_ok($$select pg_temp.insert_saved()$$, 'anon can add a saved event');
select lives_ok(
	$$insert into public.scan_events (app_version, model, outcome, platform, frames, scan_ms, zoom, torch, votes)
	  values ('0.16.0', 'cct-xs-v2', 'cancelled', 'ios', 40, 9000, 1, true, 1)$$,
	'anon can add a cancelled event without the saved fields'
);
select throws_ok('select count(*) from public.scan_events', '42501', null, 'anon cannot read events');
select throws_ok('update public.scan_events set frames = 0', '42501', null, 'anon cannot change events');
select throws_ok('delete from public.scan_events', '42501', null, 'anon cannot delete events');
select throws_ok(
	$$insert into public.scan_events (created_on, app_version, model, outcome, platform, frames, scan_ms, zoom, torch, votes)
	  values ('2020-01-01', '0.16.0', 'cct-xs-v2', 'cancelled', 'ios', 1, 1, 1, false, 0)$$,
	'42501', null, 'anon cannot set the day'
);
select throws_ok(
	$$insert into public.scan_events (app_version, model, outcome, platform, frames, scan_ms, zoom, torch, votes)
	  values ('0.16.0', 'cct-xs-v2', 'saved', 'ios', 1, 1, 1, false, 0)$$,
	'23514', null, 'a saved event needs the saved fields'
);
select throws_ok(
	$$insert into public.scan_events (app_version, model, outcome, platform, frames, scan_ms, zoom, torch, votes)
	  values ('0.16.0', 'cct-xs-v2', 'deleted', 'ios', 1, 1, 1, false, 0)$$,
	'23514', null, 'unknown outcome is rejected'
);
select throws_ok(
	$$select pg_temp.insert_saved(array['BA123XY'])$$,
	'23514', null, 'a plate can''t be smuggled in as an edit'
);
select throws_ok(
	$$select pg_temp.insert_saved(array['1>2', '+A', '-B', 'C>D', '+E', '-F', '+G'])$$,
	'23514', null, 'at most 6 edits'
);
select throws_ok(
	$$select pg_temp.insert_saved(array[]::text[], 'Bratislava')$$,
	'23514', null, 'saved_country is a country code, not a place'
);
reset role;

-- Signed-in users have no access either (the app never sends their session).
set local role authenticated;
select throws_ok($$select pg_temp.insert_saved()$$, '42501', null, 'authenticated cannot insert');
select throws_ok('select count(*) from public.scan_events', '42501', null, 'authenticated cannot read');
reset role;

select results_eq(
	$$select count(*)::int from public.scan_events where created_on = current_date and app_version = '0.16.0'$$,
	array[2],
	'events got today''s date from the server'
);

select * from finish();
rollback;
