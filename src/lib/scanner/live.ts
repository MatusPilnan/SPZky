/**
 * Pure parts of the live scanner (phase 11, step 2): where the aim frame is in the video,
 * when a run of camera frames counts as a result, and which country the model guessed.
 */
import type { CountryCode } from '../data/types.js';
import type { OcrReading, Rect } from './ocr.js';

/**
 * A reading counts only from this confidence (its least sure character). In the spike
 * (22 plates, owner's phone, cct-xs-v2) every exact reading had ≥ 0.91 and every wrong one
 * ≤ 0.51, so 0.8 sits in the gap with room on both sides.
 */
export const CONFIDENT = 0.8;
/** Confident frames with the same text needed for a result… */
export const LOCK_VOTES = 3;
/** …among this many most recent frames (blurred frames in between don't reset it). */
export const LOCK_WINDOW = 8;
/** Shortest text taken: one-letter readings are noise (plates have at least 2 characters). */
const MIN_LENGTH = 2;

export interface LockState {
	/** Text that reached LOCK_VOTES, else null. */
	locked: string | null;
	/** The confident text with the most votes so far (shown while scanning), else null. */
	leading: string | null;
	/** Votes for `leading` within the window. */
	votes: number;
}

/** Collects frame readings and decides when the scanner has read the plate. */
export class LockTracker {
	private recent: (OcrReading | null)[] = [];
	frames = 0;

	push(reading: OcrReading): LockState {
		this.frames++;
		const ok = reading.minProb >= CONFIDENT && reading.text.length >= MIN_LENGTH;
		this.recent.push(ok ? reading : null);
		if (this.recent.length > LOCK_WINDOW) this.recent.shift();
		return this.state();
	}

	state(): LockState {
		const votes = new Map<string, number>();
		for (const r of this.recent) if (r) votes.set(r.text, (votes.get(r.text) ?? 0) + 1);
		let leading: string | null = null;
		let best = 0;
		for (const [text, n] of votes) if (n > best) [leading, best] = [text, n];
		return { locked: best >= LOCK_VOTES ? leading : null, leading, votes: best };
	}

	/** The most confident reading of `text` in the window (for its country guess). */
	bestOf(text: string): OcrReading | null {
		let best: OcrReading | null = null;
		for (const r of this.recent) if (r?.text === text && (!best || r.minProb > best.minProb)) best = r;
		return best;
	}
}

/**
 * The aim frame (in the video element's box) → the same area in video pixels. The video is
 * drawn with `object-fit: cover` and optionally scaled up from its centre by `zoom` (digital
 * zoom when the camera has no zoom of its own).
 */
export function frameToVideo(
	frame: Rect,
	element: { width: number; height: number },
	video: { width: number; height: number },
	zoom = 1
): Rect {
	const scale = Math.max(element.width / video.width, element.height / video.height) * zoom;
	// Video pixel shown at the element's centre is the video's centre.
	const toVideoX = (x: number) => video.width / 2 + (x - element.width / 2) / scale;
	const toVideoY = (y: number) => video.height / 2 + (y - element.height / 2) / scale;
	const x0 = Math.max(0, toVideoX(frame.x));
	const y0 = Math.max(0, toVideoY(frame.y));
	const x1 = Math.min(video.width, toVideoX(frame.x + frame.width));
	const y1 = Math.min(video.height, toVideoY(frame.y + frame.height));
	return { x: x0, y: y0, width: Math.max(0, x1 - x0), height: Math.max(0, y1 - y0) };
}

/** The model's country names (V2_REGIONS) for the countries that have a collection. */
const COUNTRY_OF_REGION: Record<string, CountryCode> = {
	Slovakia: 'SK',
	'Czech Republic': 'CZ',
	Austria: 'AT',
	Poland: 'PL',
	Germany: 'DE',
	Ukraine: 'UA',
	France: 'FR',
	Bulgaria: 'BG',
	Romania: 'RO',
	Slovenia: 'SI',
	Serbia: 'RS',
	Greece: 'GR',
	Switzerland: 'CH',
	Croatia: 'HR',
	Montenegro: 'ME',
	'North Macedonia': 'MK',
	Ireland: 'IE',
	Belarus: 'BY',
	Albania: 'AL',
	Moldova: 'MD',
	Italy: 'IT',
	Spain: 'ES',
	Turkey: 'TR',
	'United Kingdom': 'GB'
};

/** A country guess sure enough to put that country's candidates first. */
export const COUNTRY_CONFIDENT = 0.8;

/** The model's country guess as one of our countries, when it is sure enough; else null. */
export function guessedCountry(region: OcrReading['region']): CountryCode | null {
	if (!region || region.prob < COUNTRY_CONFIDENT) return null;
	return COUNTRY_OF_REGION[region.name] ?? null;
}
