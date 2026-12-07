// Downloads the plate OCR models for the scanner spike (phase 11, docs/PLAN.md) into
// .ocr-models/ (gitignored). The dev server serves them at <base>/lab/models/ (vite.config.ts);
// production builds never include them.
//
// Models: fast-plate-ocr by ankandrew (MIT), https://github.com/ankandrew/fast-plate-ocr
// Usage: npm run lab:models
import { createWriteStream, existsSync, mkdirSync, renameSync, statSync } from 'node:fs';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

const BASE = 'https://github.com/ankandrew/cnn-ocr-lp/releases/download/arg-plates';
/** Keep in sync with `ocrModels` in src/lib/scanner/models.ts. */
const FILES = ['cct_xs_v2_global.onnx', 'cct_s_v2_global.onnx'];

const dir = new URL('../.ocr-models/', import.meta.url);
mkdirSync(dir, { recursive: true });

for (const name of FILES) {
	const target = new URL(name, dir);
	if (existsSync(target)) {
		console.log(`✓ ${name} (already there)`);
		continue;
	}
	const res = await fetch(`${BASE}/${name}`);
	if (!res.ok || !res.body) throw new Error(`${name}: HTTP ${res.status}`);
	const partial = new URL(`${name}.part`, dir);
	await pipeline(Readable.fromWeb(res.body), createWriteStream(partial));
	renameSync(partial, target);
	console.log(`↓ ${name} (${(statSync(target).size / 1e6).toFixed(1)} MB)`);
}
