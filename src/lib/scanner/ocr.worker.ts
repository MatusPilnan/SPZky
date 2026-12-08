/// <reference lib="webworker" />
/**
 * Runs the plate OCR model off the main thread, so the camera view stays smooth while it
 * reads ~10 frames a second. Files come from the scanner's Cache Storage (assets.ts),
 * never from a CDN. Single-threaded WASM: GitHub Pages can't send the COOP/COEP headers
 * that threads need, and a 128×64 crop doesn't need them.
 */
import * as ort from 'onnxruntime-web/wasm';
import { ocrModels, SCANNER_MODEL_ID } from './models.js';
import { decodeReading, rgbaToRgb, type OcrReading } from './ocr.js';

export type WorkerRequest =
	| { type: 'init'; cache: string; model: string; wasm: string }
	| { type: 'read'; bitmap: ImageBitmap };
export type WorkerResponse =
	| { type: 'ready'; ms: number }
	| { type: 'reading'; reading: OcrReading; ms: number }
	| { type: 'error'; message: string };

/** The model chosen after the spike (docs/PLAN.md, "Spike results"). */
const model = ocrModels.find((m) => m.id === SCANNER_MODEL_ID)!;

let session: ort.InferenceSession | null = null;
const canvas = new OffscreenCanvas(model.width, model.height);
const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
ctx.imageSmoothingEnabled = true;
ctx.imageSmoothingQuality = 'high';

const post = (msg: WorkerResponse) => (self as unknown as DedicatedWorkerGlobalScope).postMessage(msg);

async function file(cacheName: string, url: string): Promise<ArrayBuffer> {
	const cached = await (await caches.open(cacheName)).match(url);
	const res = cached ?? (await fetch(url));
	if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
	return res.arrayBuffer();
}

self.onmessage = async (e: MessageEvent<WorkerRequest>) => {
	const msg = e.data;
	try {
		if (msg.type === 'init') {
			const t0 = performance.now();
			const [modelBytes, wasm] = await Promise.all([file(msg.cache, msg.model), file(msg.cache, msg.wasm)]);
			ort.env.wasm.wasmBinary = wasm;
			ort.env.wasm.numThreads = 1;
			session = await ort.InferenceSession.create(new Uint8Array(modelBytes), { executionProviders: ['wasm'] });
			post({ type: 'ready', ms: performance.now() - t0 });
			return;
		}
		if (!session) throw new Error('Not initialised');
		const t0 = performance.now();
		// Stretched to the model size (trained without letterboxing).
		ctx.drawImage(msg.bitmap, 0, 0, model.width, model.height);
		msg.bitmap.close();
		const rgba = ctx.getImageData(0, 0, model.width, model.height).data;
		const input = new ort.Tensor('uint8', rgbaToRgb(rgba), [1, model.height, model.width, 3]);
		const out = await session.run({ [session.inputNames[0]]: input });
		const reading = decodeReading(model, out.plate.data as Float32Array, out.region?.data as Float32Array | undefined);
		post({ type: 'reading', reading, ms: performance.now() - t0 });
	} catch (err) {
		if (msg.type === 'read') msg.bitmap.close();
		post({ type: 'error', message: String(err) });
	}
};
