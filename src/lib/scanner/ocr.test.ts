import { describe, expect, it } from 'vitest';
import { charAccuracy, decodeReading, rgbaToRgb, voteReadings, type OcrReading } from './ocr.js';
import { ocrModels, V2_REGIONS } from './models.js';

const model = ocrModels[0];
const n = model.alphabet.length;

/** One-hot-ish model output for `text` padded to the model's slots. */
function output(text: string, prob = 0.9): Float32Array {
	const out = new Float32Array(model.slots * n).fill((1 - prob) / (n - 1));
	const padded = text.padEnd(model.slots, model.padChar);
	for (let s = 0; s < model.slots; s++) out[s * n + model.alphabet.indexOf(padded[s])] = prob;
	return out;
}

const reading = (text: string, minProb: number): OcrReading => ({
	text,
	charProbs: [],
	minProb,
	region: null
});

describe('scanner OCR helpers', () => {
	it('drops the alpha channel', () => {
		expect([...rgbaToRgb(new Uint8Array([1, 2, 3, 255, 4, 5, 6, 0]))]).toEqual([1, 2, 3, 4, 5, 6]);
	});

	it('decodes text and removes padding', () => {
		const r = decodeReading(model, output('BA123XY', 0.8));
		expect(r.text).toBe('BA123XY');
		expect(r.charProbs).toHaveLength(7);
		expect(r.minProb).toBeCloseTo(0.8);
		expect(r.region).toBeNull();
	});

	it('reads the country guess', () => {
		const region = new Float32Array(V2_REGIONS.length);
		region[V2_REGIONS.indexOf('Slovakia')] = 0.7;
		expect(decodeReading(model, output('BA123XY'), region).region).toEqual({
			name: 'Slovakia',
			prob: expect.closeTo(0.7)
		});
	});

	it('gives an empty reading no confidence', () => {
		const r = decodeReading(model, output(''));
		expect(r.text).toBe('');
		expect(r.minProb).toBe(0);
	});

	it('rejects output of the wrong size', () => {
		expect(() => decodeReading(model, new Float32Array(10))).toThrow(/Expected/);
	});

	it('votes for the most frequent reading, ties by confidence', () => {
		expect(voteReadings([reading('BA123XY', 0.5), reading('BA123XV', 0.9), reading('BA123XY', 0.6)])?.text).toBe(
			'BA123XY'
		);
		expect(voteReadings([reading('A', 0.5), reading('B', 0.9)])?.text).toBe('B');
		expect(voteReadings([reading('', 0.9)])).toBeNull();
	});

	it('measures character accuracy ignoring spaces and hyphens', () => {
		expect(charAccuracy('BA123XY', 'BA-123 XY')).toBe(1);
		expect(charAccuracy('BA128XY', 'BA123XY')).toBeCloseTo(6 / 7);
		expect(charAccuracy('', 'AB')).toBe(0);
	});
});
