/**
 * Pure parts of plate OCR: turning a crop into model input and model output into text.
 * The onnxruntime session lives in runtime.ts so these stay testable without WASM.
 */
import type { OcrModel } from './models.js';

export interface OcrReading {
	/** Recognised characters, padding removed (`0-9A-Z` only, no diacritics). */
	text: string;
	/** Probability of each character in `text`. */
	charProbs: number[];
	/** Lowest of `charProbs`; 0 for an empty reading (reading nothing is a failure). */
	minProb: number;
	/** Model's country guess, if the model has one. */
	region: { name: string; prob: number } | null;
}

/** A rectangle in source-image pixels. */
export interface Rect {
	x: number;
	y: number;
	width: number;
	height: number;
}

/**
 * RGBA pixels (canvas `ImageData.data`, already scaled to the model size) → uint8 NHWC RGB
 * with batch size 1.
 */
export function rgbaToRgb(rgba: Uint8ClampedArray | Uint8Array): Uint8Array {
	const out = new Uint8Array((rgba.length / 4) * 3);
	for (let i = 0, j = 0; i < rgba.length; i += 4, j += 3) {
		out[j] = rgba[i];
		out[j + 1] = rgba[i + 1];
		out[j + 2] = rgba[i + 2];
	}
	return out;
}

/**
 * Model output → text. Argmax per slot; trailing pad characters are dropped, as in
 * fast-plate-ocr's `postprocess_output`. A pad character in the middle is dropped too (it
 * can't be part of a plate).
 */
export function decodeReading(
	model: Pick<OcrModel, 'slots' | 'alphabet' | 'padChar' | 'regions'>,
	plate: ArrayLike<number>,
	region?: ArrayLike<number>
): OcrReading {
	const n = model.alphabet.length;
	if (plate.length !== model.slots * n) {
		throw new Error(`Expected ${model.slots * n} plate values, got ${plate.length}`);
	}
	let text = '';
	const charProbs: number[] = [];
	for (let s = 0; s < model.slots; s++) {
		let best = 0;
		for (let c = 1; c < n; c++) if (plate[s * n + c] > plate[s * n + best]) best = c;
		const ch = model.alphabet[best];
		if (ch === model.padChar) continue;
		text += ch;
		charProbs.push(plate[s * n + best]);
	}
	let guess: OcrReading['region'] = null;
	if (region && region.length === model.regions.length) {
		let best = 0;
		for (let r = 1; r < region.length; r++) if (region[r] > region[best]) best = r;
		guess = { name: model.regions[best], prob: region[best] };
	}
	// An empty reading used to report 1 and looked certain (spike, photo …700): it is 0.
	return { text, charProbs, minProb: charProbs.length ? Math.min(...charProbs) : 0, region: guess };
}

/**
 * Majority vote over several readings of the same plate (e.g. consecutive camera frames):
 * the most frequent text wins; ties go to the higher mean confidence.
 */
export function voteReadings(readings: OcrReading[]): OcrReading | null {
	const groups = new Map<string, OcrReading[]>();
	for (const r of readings) {
		if (!r.text) continue;
		groups.set(r.text, [...(groups.get(r.text) ?? []), r]);
	}
	const mean = (rs: OcrReading[]) => rs.reduce((sum, r) => sum + r.minProb, 0) / rs.length;
	let winner: OcrReading[] | null = null;
	for (const rs of groups.values()) {
		if (!winner || rs.length > winner.length || (rs.length === winner.length && mean(rs) > mean(winner))) {
			winner = rs;
		}
	}
	if (!winner) return null;
	return winner.reduce((a, b) => (b.minProb > a.minProb ? b : a));
}

/**
 * Character accuracy of a reading against the expected plate, ignoring spaces and hyphens:
 * 1 − edit distance / expected length, never below 0.
 */
export function charAccuracy(read: string, expected: string): number {
	const a = read.replace(/[\s-]/g, '').toUpperCase();
	const b = expected.replace(/[\s-]/g, '').toUpperCase();
	if (!b.length) return a.length ? 0 : 1;
	let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
	for (let i = 1; i <= a.length; i++) {
		const cur = [i];
		for (let j = 1; j <= b.length; j++) {
			cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
		}
		prev = cur;
	}
	return Math.max(0, 1 - prev[b.length] / b.length);
}
