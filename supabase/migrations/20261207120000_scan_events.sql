-- Anonymous plate scanner statistics (phase 11, docs/PLAN.md "Plate scanner"), sent by the
-- app (src/lib/scanner/telemetry.ts) unless the user turns them off in Settings.
--
-- Anonymous by design: no user, device or install ID, no plate, no region, no location, no
-- time of day (only the day, set here). The app sends them with the publishable key only
-- (role anon), never with a user's session. Clients can only insert: nobody but the
-- project owner (service role / SQL editor) can read them.

create table public.scan_events (
	id bigint generated always as identity primary key,
	-- Only the day, and never from the client (no insert grant on this column).
	created_on date not null default current_date,
	app_version text not null check (char_length(app_version) between 1 and 32),
	model text not null check (char_length(model) between 1 and 32),
	outcome text not null check (outcome in ('saved', 'discarded', 'cancelled')),
	platform text not null check (platform in ('android', 'ios', 'desktop', 'other')),
	-- frames read while the scanner was open; scanner open → result or close (ms)
	frames integer not null check (frames between 0 and 100000),
	scan_ms integer not null check (scan_ms between 0 and 86400000),
	-- median time per frame (ms)
	read_ms integer check (read_ms between 0 and 60000),
	zoom real not null check (zoom between 0 and 100),
	torch boolean not null,
	-- votes of the leading text when the scanner closed
	votes smallint not null check (votes between 0 and 100),
	-- the result: length and lowest character confidence
	read_len smallint check (read_len between 0 and 20),
	min_prob real check (min_prob between 0 and 1),
	-- the model's own country names ("Slovakia", "Unknown")
	country_guess text check (char_length(country_guess) between 1 and 40),
	country_prob real check (country_prob between 0 and 1),
	-- saved scans only: the saved plate compared with the reading (never the plate itself)
	final_len smallint check (final_len between 0 and 32),
	char_accuracy real check (char_accuracy between 0 and 1),
	exact boolean,
	-- character changes "8>6", "+A", "-B" (at most 6, letters and digits only)
	edits text[] check (
		cardinality(edits) <= 6
		and array_to_string(edits, ',') ~ '^(([0-9A-Z]>[0-9A-Z]|[+-][0-9A-Z])(,([0-9A-Z]>[0-9A-Z]|[+-][0-9A-Z]))*)?$'
	),
	-- ISO country of the saved collection, '--' for countries without regional codes
	saved_country text check (saved_country ~ '^([A-Z]{2}|--)$'),
	-- position of the saved choice among the suggestions (null = picked by hand)
	candidate_rank smallint check (candidate_rank between 0 and 100),
	constraint saved_fields check (
		(outcome = 'saved') = (final_len is not null and char_accuracy is not null and exact is not null
			and edits is not null and saved_country is not null)
	)
);

comment on table public.scan_events is
	'Anonymous plate scanner statistics from the ŠPZ-ky app (no plates, locations or IDs). Insert-only for clients.';

create index scan_events_created_on on public.scan_events (created_on);

alter table public.scan_events enable row level security;

-- Anyone with the publishable key may add events for today; nobody may read, change or
-- delete them through the API.
create policy "anon: insert today's events" on public.scan_events
	for insert to anon
	with check (created_on = current_date);

revoke all on public.scan_events from anon, authenticated;
grant insert (
	app_version, model, outcome, platform, frames, scan_ms, read_ms, zoom, torch, votes, read_len,
	min_prob, country_guess, country_prob, final_len, char_accuracy, exact, edits, saved_country,
	candidate_rank
) on public.scan_events to anon;
