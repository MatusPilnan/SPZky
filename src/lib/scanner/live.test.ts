import { describe, expect, it } from 'vitest';
import { CONFIDENT, frameToVideo, guessedCountry, LOCK_VOTES, LOCK_WINDOW, LockTracker } from './live.js';
import type { OcrReading } from './ocr.js';

const r = (text: string, minProb = 0.95, region: OcrReading['region'] = null): OcrReading => ({
	text,
	charProbs: [],
	minProb,
	region
});

describe('LockTracker', () => {
	it('locks after enough confident frames agree', () => {
		const t = new LockTracker();
		for (let i = 1; i < LOCK_VOTES; i++) expect(t.push(r('BA123XY')).locked).toBeNull();
		const s = t.push(r('BA123XY'));
		expect(s.locked).toBe('BA123XY');
		expect(s.votes).toBe(LOCK_VOTES);
		expect(t.frames).toBe(LOCK_VOTES);
	});

	it('ignores unsure, empty and one-character readings', () => {
		const t = new LockTracker();
		for (let i = 0; i < 5; i++) t.push(r('BA123XY', CONFIDENT - 0.01));
		t.push(r('', 1));
		t.push(r('B', 1));
		expect(t.state()).toEqual({ locked: null, leading: null, votes: 0 });
	});

	it('shows the leading text before it locks; blurred frames in between do not reset it', () => {
		const t = new LockTracker();
		t.push(r('BA123XY'));
		t.push(r('BA128XY', 0.3));
		expect(t.push(r('BA123XY')).leading).toBe('BA123XY');
		expect(t.push(r('BA123XY')).locked).toBe('BA123XY');
	});

	it('only counts votes within the window', () => {
		const t = new LockTracker();
		t.push(r('BA123XY'));
		t.push(r('BA123XY'));
		for (let i = 0; i < LOCK_WINDOW - 1; i++) t.push(r('X', 0));
		// The first vote has left the window: one old + one new = 2, not 3.
		expect(t.push(r('BA123XY')).locked).toBeNull();
	});

	it('picks the most confident reading of a text', () => {
		const t = new LockTracker();
		t.push(r('BA123XY', 0.85));
		t.push(r('BA123XY', 0.99, { name: 'Slovakia', prob: 0.97 }));
		t.push(r('BA123XY', 0.9));
		expect(t.bestOf('BA123XY')?.minProb).toBe(0.99);
		expect(t.bestOf('NOPE')).toBeNull();
	});
});

describe('frameToVideo', () => {
	it('maps the frame through object-fit: cover', () => {
		// 1920×1080 video in a 400×800 portrait box: scaled by 800/1080, sides cut off.
		const crop = frameToVideo({ x: 100, y: 350, width: 200, height: 100 }, { width: 400, height: 800 }, { width: 1920, height: 1080 });
		const scale = 800 / 1080;
		expect(crop.width).toBeCloseTo(200 / scale);
		expect(crop.height).toBeCloseTo(100 / scale);
		expect(crop.x + crop.width / 2).toBeCloseTo(960); // centred horizontally
		expect(crop.y).toBeCloseTo(540 - 50 / scale);
	});

	it('takes digital zoom into account', () => {
		const box = { width: 400, height: 800 };
		const video = { width: 1920, height: 1080 };
		const frame = { x: 100, y: 350, width: 200, height: 100 };
		const plain = frameToVideo(frame, box, video);
		const zoomed = frameToVideo(frame, box, video, 2);
		expect(zoomed.width).toBeCloseTo(plain.width / 2);
		expect(zoomed.x + zoomed.width / 2).toBeCloseTo(960);
	});

	it('clamps to the video', () => {
		const crop = frameToVideo({ x: -50, y: -50, width: 600, height: 900 }, { width: 400, height: 800 }, { width: 1920, height: 1080 });
		expect(crop.y).toBe(0);
		expect(crop.y + crop.height).toBeLessThanOrEqual(1080);
	});
});

describe('guessedCountry', () => {
	it('maps sure guesses of our countries', () => {
		expect(guessedCountry({ name: 'Slovakia', prob: 0.99 })).toBe('SK');
		expect(guessedCountry({ name: 'Czech Republic', prob: 0.9 })).toBe('CZ');
		expect(guessedCountry({ name: 'United Kingdom', prob: 0.9 })).toBe('GB');
	});

	it('ignores unsure guesses and countries without a collection', () => {
		expect(guessedCountry({ name: 'Slovakia', prob: 0.5 })).toBeNull();
		expect(guessedCountry({ name: 'Lithuania', prob: 1 })).toBeNull();
		expect(guessedCountry({ name: 'Unknown', prob: 1 })).toBeNull();
		expect(guessedCountry(null)).toBeNull();
	});
});
