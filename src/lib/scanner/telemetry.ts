/**
 * Anonymous scanner statistics (phase 11): how often the scanner reads plates right, how
 * fast, and which characters it confuses. On by default; Settings turns it off.
 *
 * What an event never contains: the plate (read or saved), the region, the location, the
 * time of day, any user, device or install ID. Only the day (set by the server), the
 * outcome, timings, lengths, confidences, the country (not region) and the character
 * changes the user made ("8>6"), which don't reveal a plate.
 */
import { charAccuracy, type OcrReading } from './ocr.js';

export type ScanOutcome =
	/** The scanned plate was saved (maybe after edits). */
	| 'saved'
	/** A plate was scanned but the user cleared it or left without saving. */
	| 'discarded'
	/** The scanner was closed without a result. */
	| 'cancelled';

/** One row of public.scan_events (supabase/migrations/…_scan_events.sql). */
export interface ScanEvent {
	app_version: string;
	model: string;
	outcome: ScanOutcome;
	platform: 'android' | 'ios' | 'desktop' | 'other';
	/** Frames read while the scanner was open. */
	frames: number;
	/** Scanner opened → result (or closed), ms. */
	scan_ms: number;
	/** Median time per frame, ms. */
	read_ms: number | null;
	zoom: number;
	torch: boolean;
	/** Votes of the leading text when the scanner closed (cancelled: how close it got). */
	votes: number;
	/** Length and lowest character confidence of the result. */
	read_len: number | null;
	min_prob: number | null;
	/** Model's country guess (its own name, e.g. "Slovakia") and probability. */
	country_guess: string | null;
	country_prob: number | null;
	/** Saved: length of the saved plate, similarity to the reading, exact match. */
	final_len: number | null;
	char_accuracy: number | null;
	exact: boolean | null;
	/** Saved: character changes from the reading to the saved plate ("8>6", "+A", "-B"). */
	edits: string[] | null;
	/** Saved: ISO country of the saved collection, "--" for countries without regional codes. */
	saved_country: string | null;
	/** Saved: position of the saved choice among the suggestions (0 = first), null = picked by hand. */
	candidate_rank: number | null;
}

/** What the scanner knows when it closes; the Add screen adds the outcome and the saved plate. */
export type ScanStats = Pick<
	ScanEvent,
	| 'model'
	| 'frames'
	| 'scan_ms'
	| 'read_ms'
	| 'zoom'
	| 'torch'
	| 'votes'
	| 'read_len'
	| 'min_prob'
	| 'country_guess'
	| 'country_prob'
>;

/** What the scanner hands to the Add screen. */
export interface ScanResult {
	/** The text several frames agreed on. */
	text: string;
	/** Its most confident reading (with the country guess). */
	reading: OcrReading;
	stats: ScanStats;
}

/** A full event without the saved-plate fields (cancelled or discarded scans). */
export function scanEvent(outcome: ScanOutcome, stats: ScanStats, appVersion: string, userAgent: string): ScanEvent {
	return {
		...stats,
		app_version: appVersion,
		outcome,
		platform: platformOf(userAgent),
		final_len: null,
		char_accuracy: null,
		exact: null,
		edits: null,
		saved_country: null,
		candidate_rank: null
	};
}

/** Letters and digits only, upper case, without diacritics (the model has none). */
export function plateChars(plate: string): string {
	return plate
		.normalize('NFD')
		.replace(/\p{M}/gu, '')
		.toUpperCase()
		.replace(/[^0-9A-Z]/g, '');
}

/**
 * Character changes turning `read` into `saved` (minimal edit script): "8>6" = replaced,
 * "+A" = added, "-B" = removed. At most `max`, so a completely different plate can't be
 * rebuilt from them.
 */
export function plateEdits(read: string, saved: string, max = 6): string[] {
	const a = plateChars(read);
	const b = plateChars(saved);
	const d = Array.from({ length: a.length + 1 }, (_, i) =>
		Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0))
	);
	for (let i = 1; i <= a.length; i++) {
		for (let j = 1; j <= b.length; j++) {
			d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
		}
	}
	const edits: string[] = [];
	let i = a.length;
	let j = b.length;
	while (i > 0 || j > 0) {
		if (i > 0 && j > 0 && d[i][j] === d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)) {
			if (a[i - 1] !== b[j - 1]) edits.push(`${a[i - 1]}>${b[j - 1]}`);
			i--;
			j--;
		} else if (i > 0 && d[i][j] === d[i - 1][j] + 1) {
			edits.push(`-${a[i - 1]}`);
			i--;
		} else {
			edits.push(`+${b[j - 1]}`);
			j--;
		}
	}
	return edits.reverse().slice(0, max);
}

/** Rough platform from the user agent; nothing more specific is kept. */
export function platformOf(userAgent: string): ScanEvent['platform'] {
	if (/android/i.test(userAgent)) return 'android';
	if (/iphone|ipad|ipod/i.test(userAgent) || (/macintosh/i.test(userAgent) && /mobile/i.test(userAgent))) return 'ios';
	if (/windows|macintosh|linux|cros/i.test(userAgent)) return 'desktop';
	return 'other';
}

const round = (x: number, digits = 3) => Math.round(x * 10 ** digits) / 10 ** digits;

/** The saved-plate part of an event: how the reading compares with what was saved. */
export function savedFields(
	read: string,
	saved: string
): Pick<ScanEvent, 'final_len' | 'char_accuracy' | 'exact' | 'edits'> {
	const acc = charAccuracy(plateChars(read), plateChars(saved));
	return {
		final_len: plateChars(saved).length,
		char_accuracy: round(acc),
		exact: plateChars(read) === plateChars(saved),
		edits: plateEdits(read, saved)
	};
}

/** Rounds the numbers that don't need full precision (smaller rows, nothing to fingerprint). */
export function tidy(event: ScanEvent): ScanEvent {
	return {
		...event,
		scan_ms: Math.round(event.scan_ms),
		read_ms: event.read_ms === null ? null : Math.round(event.read_ms),
		zoom: round(event.zoom, 1),
		min_prob: event.min_prob === null ? null : round(event.min_prob),
		country_prob: event.country_prob === null ? null : round(event.country_prob)
	};
}

// ---- queue ------------------------------------------------------------------

/** Events waiting to be sent (offline, or the server was unreachable). */
export const QUEUE_KEY = 'spz-ky.scanEvents';
/** Oldest events are dropped beyond this, so a device that is never online stays small. */
export const QUEUE_MAX = 100;

export interface QueueStorage {
	getItem(key: string): string | null;
	setItem(key: string, value: string): void;
}

export function readQueue(storage: QueueStorage): ScanEvent[] {
	try {
		const parsed = JSON.parse(storage.getItem(QUEUE_KEY) ?? '[]');
		return Array.isArray(parsed) ? parsed : [];
	} catch {
		return [];
	}
}

export function enqueue(storage: QueueStorage, event: ScanEvent): void {
	const queue = [...readQueue(storage), tidy(event)].slice(-QUEUE_MAX);
	storage.setItem(QUEUE_KEY, JSON.stringify(queue));
}

/**
 * Sends the queued events in one request. Sent ones leave the queue; so do ones the server
 * rejects as invalid (4xx), which would otherwise block it forever. Network errors and 5xx
 * keep them for the next try. Returns the number sent.
 */
export async function flushQueue(
	storage: QueueStorage,
	send: (events: ScanEvent[]) => Promise<{ ok: boolean; status: number }>
): Promise<number> {
	const queue = readQueue(storage);
	if (!queue.length) return 0;
	let res: { ok: boolean; status: number };
	try {
		res = await send(queue);
	} catch {
		return 0;
	}
	if (!res.ok && res.status >= 500) return 0;
	// Events queued while sending stay.
	const after = readQueue(storage);
	storage.setItem(QUEUE_KEY, JSON.stringify(after.slice(queue.length)));
	return res.ok ? queue.length : 0;
}
