/**
 * Sends the anonymous scanner statistics (telemetry.ts) to Supabase, if the build has a
 * backend and the user hasn't turned them off in Settings. Only with the publishable key:
 * never the user's session, so rows can't be tied to an account.
 */
import { prefs } from '../prefs.svelte.js';
import { enqueue, flushQueue, type ScanEvent } from './telemetry.js';

const configured = Boolean(__SUPABASE_URL__ && __SUPABASE_KEY__);

/** Whether statistics would be sent (for the note in the scanner). */
export function reportingEnabled(): boolean {
	return configured && prefs.scanTelemetry;
}

export function reportScan(event: ScanEvent): void {
	if (!reportingEnabled()) return;
	try {
		enqueue(localStorage, event);
	} catch {
		return; // no storage (private mode): skip it
	}
	void flushScanEvents();
}

let flushing: Promise<number> | null = null;

/** Sends what's queued; safe to call often (app start, back online, after a scan). */
export function flushScanEvents(): Promise<number> {
	if (!reportingEnabled() || typeof navigator === 'undefined' || !navigator.onLine) return Promise.resolve(0);
	flushing ??= flushQueue(localStorage, (events: ScanEvent[]) =>
		fetch(`${__SUPABASE_URL__}/rest/v1/scan_events`, {
			method: 'POST',
			headers: {
				apikey: __SUPABASE_KEY__,
				'Content-Type': 'application/json',
				Prefer: 'return=minimal'
			},
			body: JSON.stringify(events),
			// Not tied to cookies or credentials of any kind.
			credentials: 'omit',
			keepalive: true
		})
	).finally(() => (flushing = null));
	return flushing;
}

/** Turning statistics off also drops anything not sent yet. */
export function clearScanEvents(): void {
	try {
		localStorage.removeItem('spz-ky.scanEvents');
	} catch {
		// ignore
	}
}
