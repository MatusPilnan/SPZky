/**
 * The scanner's files (OCR model, onnxruntime-web WASM): downloaded once from our own site
 * on first use and kept in Cache Storage, so the scanner then works offline. They are not
 * precached with the app (~18 MB uncompressed, which most users would never need).
 */

const CACHE = 'spz-ky-scanner';

export const scannerFiles = __SCANNER_FILES__;
export const scannerBytes = scannerFiles.reduce((sum, f) => sum + f.bytes, 0);

const urlOf = (path: string) => `${__BASE_PATH__}/${path}`;

/** True when every file is in the cache. */
export async function isScannerDownloaded(): Promise<boolean> {
	if (typeof caches === 'undefined') return false;
	const cache = await caches.open(CACHE);
	for (const f of scannerFiles) if (!(await cache.match(urlOf(f.path)))) return false;
	return true;
}

/**
 * Downloads the missing files into the cache, reporting bytes received of the total.
 * Files of older versions are removed afterwards.
 */
export async function downloadScanner(onProgress: (received: number, total: number) => void): Promise<void> {
	const cache = await caches.open(CACHE);
	let done = 0;
	for (const f of scannerFiles) {
		const url = urlOf(f.path);
		if (await cache.match(url)) {
			done += f.bytes;
			onProgress(done, scannerBytes);
			continue;
		}
		const res = await fetch(url, { cache: 'no-store' });
		if (!res.ok || !res.body) throw new Error(`${f.path}: HTTP ${res.status}`);
		// Read it here for the progress (the server may compress it, so its length header
		// isn't the file size; the manifest's size is).
		const reader = res.body.getReader();
		const chunks: Uint8Array[] = [];
		for (;;) {
			const { done: end, value } = await reader.read();
			if (end) break;
			chunks.push(value);
			onProgress(done + Math.min(f.bytes, chunks.reduce((s, c) => s + c.length, 0)), scannerBytes);
		}
		const blob = new Blob(chunks as BlobPart[]);
		if (blob.size !== f.bytes) throw new Error(`${f.path}: got ${blob.size} bytes, expected ${f.bytes}`);
		await cache.put(url, new Response(blob, { headers: { 'Content-Type': res.headers.get('Content-Type') ?? '' } }));
		done += f.bytes;
	}
	await removeOldFiles();
}

async function removeOldFiles() {
	const cache = await caches.open(CACHE);
	const current = new Set(scannerFiles.map((f) => new URL(urlOf(f.path), location.href).href));
	for (const req of await cache.keys()) if (!current.has(req.url)) await cache.delete(req);
}

/** Deletes the downloaded scanner (Settings). */
export async function deleteScanner(): Promise<void> {
	if (typeof caches !== 'undefined') await caches.delete(CACHE);
}

/** For the OCR worker: where it finds the files (it has no access to the build globals). */
export function scannerFileUrls(): { model: string; wasm: string } {
	const model = scannerFiles.find((f) => f.path.endsWith('.onnx'));
	const wasm = scannerFiles.find((f) => f.path.endsWith('.wasm'));
	if (!model || !wasm) throw new Error('Scanner files missing from the build');
	return { model: new URL(urlOf(model.path), location.href).href, wasm: new URL(urlOf(wasm.path), location.href).href };
}

export const SCANNER_CACHE = CACHE;
