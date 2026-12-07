/**
 * Runs a plate OCR model in the browser with onnxruntime-web (WASM, single-threaded: GitHub
 * Pages can't send the COOP/COEP headers that threads need).
 *
 * Spike only (phase 11, step 1): the runtime and models are served by the dev server
 * (vite.config.ts, `labFiles`) and are not part of production builds. Import this module
 * dynamically, behind `dev`, so onnxruntime-web stays out of the app bundle.
 */
import * as ort from 'onnxruntime-web/wasm';
import type { OcrModel } from './models.js';
import { decodeReading, rgbaToRgb, type OcrReading, type Rect } from './ocr.js';

/** Where the dev server serves onnxruntime-web's dist/ and .ocr-models/. */
const LAB = `${__BASE_PATH__}/lab`;

export interface OcrSession {
	model: OcrModel;
	/** Time to fetch the model and create the session, in ms. */
	loadMs: number;
	read(source: CanvasImageSource, crop: Rect): Promise<{ reading: OcrReading; ms: number }>;
	dispose(): Promise<void>;
}

export async function loadOcr(model: OcrModel): Promise<OcrSession> {
	ort.env.wasm.wasmPaths = `${LAB}/ort/`;
	ort.env.wasm.numThreads = 1;
	const start = performance.now();
	const res = await fetch(`${LAB}/models/${model.file}`);
	if (!res.ok) throw new Error(`${model.file}: HTTP ${res.status} (run npm run lab:models)`);
	const session = await ort.InferenceSession.create(new Uint8Array(await res.arrayBuffer()), {
		executionProviders: ['wasm']
	});
	const loadMs = performance.now() - start;

	const canvas = new OffscreenCanvas(model.width, model.height);
	const ctx = canvas.getContext('2d', { willReadFrequently: true });
	if (!ctx) throw new Error('No 2D canvas');
	ctx.imageSmoothingEnabled = true;
	ctx.imageSmoothingQuality = 'high';

	return {
		model,
		loadMs,
		async read(source, crop) {
			const t0 = performance.now();
			// Stretch the crop to the model size (the models are trained without letterboxing).
			ctx.drawImage(source, crop.x, crop.y, crop.width, crop.height, 0, 0, model.width, model.height);
			const rgba = ctx.getImageData(0, 0, model.width, model.height).data;
			const input = new ort.Tensor('uint8', rgbaToRgb(rgba), [1, model.height, model.width, 3]);
			const out = await session.run({ [session.inputNames[0]]: input });
			const plate = out.plate.data as Float32Array;
			const region = out.region?.data as Float32Array | undefined;
			const reading = decodeReading(model, plate, region);
			return { reading, ms: performance.now() - t0 };
		},
		dispose: () => session.release()
	};
}
