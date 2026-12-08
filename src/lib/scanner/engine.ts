/**
 * The OCR worker (ocr.worker.ts) as promises. Started on the first scan and kept while the
 * Add screen is open, so scanning the next plate doesn't load the model again;
 * `disposeEngine` ends it.
 */
import type { OcrReading } from './ocr.js';
import type { WorkerRequest, WorkerResponse } from './ocr.worker.js';
import { SCANNER_CACHE, scannerFileUrls } from './assets.js';

export interface Engine {
	/** Model load time, ms. */
	initMs: number;
	read(bitmap: ImageBitmap): Promise<{ reading: OcrReading; ms: number }>;
}

let current: Promise<Engine> | null = null;
let worker: Worker | null = null;

export function getEngine(): Promise<Engine> {
	current ??= start().catch((e) => {
		disposeEngine();
		throw e;
	});
	return current;
}

export function disposeEngine(): void {
	worker?.terminate();
	worker = null;
	current = null;
}

function start(): Promise<Engine> {
	const w = new Worker(new URL('./ocr.worker.ts', import.meta.url), { type: 'module' });
	worker = w;
	// One request at a time (the scanner waits for each reading), so replies come in order.
	let pending: { resolve: (r: WorkerResponse) => void; reject: (e: Error) => void } | null = null;
	const request = (msg: WorkerRequest, transfer: Transferable[] = []) =>
		new Promise<WorkerResponse>((resolve, reject) => {
			pending = { resolve, reject };
			w.postMessage(msg, transfer);
		});
	w.onmessage = (e: MessageEvent<WorkerResponse>) => {
		const p = pending;
		pending = null;
		if (!p) return;
		if (e.data.type === 'error') p.reject(new Error(e.data.message));
		else p.resolve(e.data);
	};
	w.onerror = (e) => {
		const p = pending;
		pending = null;
		p?.reject(new Error(e.message || 'Scanner worker failed'));
	};
	const urls = scannerFileUrls();
	return request({ type: 'init', cache: SCANNER_CACHE, ...urls }).then((ready) => ({
		initMs: ready.type === 'ready' ? ready.ms : 0,
		async read(bitmap) {
			const res = await request({ type: 'read', bitmap }, [bitmap]);
			if (res.type !== 'reading') throw new Error('Unexpected reply');
			return { reading: res.reading, ms: res.ms };
		}
	}));
}
