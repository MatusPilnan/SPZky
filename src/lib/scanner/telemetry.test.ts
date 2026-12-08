import { describe, expect, it } from 'vitest';
import {
	enqueue,
	flushQueue,
	plateChars,
	plateEdits,
	platformOf,
	QUEUE_KEY,
	QUEUE_MAX,
	readQueue,
	savedFields,
	scanEvent,
	type QueueStorage,
	type ScanEvent,
	type ScanStats
} from './telemetry.js';

const stats: ScanStats = {
	model: 'cct-xs-v2',
	frames: 7,
	scan_ms: 1834.4,
	read_ms: 61.7,
	zoom: 1.234,
	torch: false,
	votes: 3,
	read_len: 7,
	min_prob: 0.987654,
	country_guess: 'Slovakia',
	country_prob: 0.999999
};

function memory(): QueueStorage & { data: Map<string, string> } {
	const data = new Map<string, string>();
	return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
}

const event = (outcome: ScanEvent['outcome'] = 'cancelled') => scanEvent(outcome, stats, '1.0.0', 'Mozilla/5.0 (Linux; Android 10; K)');

describe('scanner statistics', () => {
	it('compares plates by letters and digits only', () => {
		expect(plateChars('ba-123 xy')).toBe('BA123XY');
		expect(plateChars('ČA 12-34')).toBe('CA1234');
		expect(plateChars('MÜ·AB 1')).toBe('MUAB1');
	});

	it('lists the character changes', () => {
		expect(plateEdits('BA123XY', 'BA-123 XY')).toEqual([]);
		expect(plateEdits('DDSL654', 'DDSL854')).toEqual(['6>8']);
		expect(plateEdits('AB264AHM', 'AB264AM')).toEqual(['-H']);
		expect(plateEdits('BA123X', 'BA123XY')).toEqual(['+Y']);
	});

	it('never lists enough changes to rebuild a different plate', () => {
		expect(plateEdits('AAAAAAA', 'BCDEFGH')).toHaveLength(6);
	});

	it('describes the saved plate without the plate', () => {
		const f = savedFields('DDSL654', 'DD-SL 854');
		expect(f).toEqual({ final_len: 7, char_accuracy: expect.closeTo(6 / 7, 3), exact: false, edits: ['6>8'] });
		expect(JSON.stringify(f)).not.toContain('DDSL');
	});

	it('knows only the rough platform', () => {
		expect(platformOf('Mozilla/5.0 (Linux; Android 10; K) Chrome/158 Mobile')).toBe('android');
		expect(platformOf('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)')).toBe('ios');
		expect(platformOf('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toBe('desktop');
		expect(platformOf('curl/8')).toBe('other');
	});

	it('builds an event with no plate in it', () => {
		const e = event();
		expect(e).toMatchObject({ outcome: 'cancelled', platform: 'android', app_version: '1.0.0', exact: null });
		expect(Object.keys(e).sort()).toEqual(
			[
				'app_version', 'candidate_rank', 'char_accuracy', 'country_guess', 'country_prob', 'edits', 'exact',
				'final_len', 'frames', 'min_prob', 'model', 'outcome', 'platform', 'read_len', 'read_ms', 'saved_country',
				'scan_ms', 'torch', 'votes', 'zoom'
			].sort()
		);
	});
});

describe('statistics queue', () => {
	it('stores events rounded', () => {
		const s = memory();
		enqueue(s, event());
		const [e] = readQueue(s);
		expect(e.scan_ms).toBe(1834);
		expect(e.read_ms).toBe(62);
		expect(e.zoom).toBe(1.2);
		expect(e.min_prob).toBe(0.988);
		expect(e.country_prob).toBe(1);
	});

	it('keeps at most QUEUE_MAX events', () => {
		const s = memory();
		for (let i = 0; i < QUEUE_MAX + 5; i++) enqueue(s, event());
		expect(readQueue(s)).toHaveLength(QUEUE_MAX);
	});

	it('survives a corrupt queue', () => {
		const s = memory();
		s.setItem(QUEUE_KEY, '{oops');
		expect(readQueue(s)).toEqual([]);
	});

	it('empties the queue after a successful send', async () => {
		const s = memory();
		enqueue(s, event());
		enqueue(s, event('saved'));
		let sent: ScanEvent[] = [];
		expect(await flushQueue(s, async (events) => ((sent = events), { ok: true, status: 201 }))).toBe(2);
		expect(sent).toHaveLength(2);
		expect(readQueue(s)).toEqual([]);
	});

	it('keeps events when offline or the server fails, drops rejected ones', async () => {
		const s = memory();
		enqueue(s, event());
		expect(await flushQueue(s, async () => Promise.reject(new TypeError('Failed to fetch')))).toBe(0);
		expect(readQueue(s)).toHaveLength(1);
		expect(await flushQueue(s, async () => ({ ok: false, status: 503 }))).toBe(0);
		expect(readQueue(s)).toHaveLength(1);
		expect(await flushQueue(s, async () => ({ ok: false, status: 400 }))).toBe(0);
		expect(readQueue(s)).toEqual([]);
	});

	it('keeps events queued while sending', async () => {
		const s = memory();
		enqueue(s, event());
		await flushQueue(s, async () => {
			enqueue(s, event('saved'));
			return { ok: true, status: 201 };
		});
		expect(readQueue(s).map((e) => e.outcome)).toEqual(['saved']);
	});
});
