// Helpers for the plate scanner's OCR model (phase 11): reading its config, checking its
// interface, and comparing what the model's author publishes with what we know about.
// Used by check-ocr-models.mjs (scheduled GitHub workflow), update-ocr-model.mjs and tests.
//
// Upstream: fast-plate-ocr by ankandrew (MIT). Model files are assets of the release
// "arg-plates" (repo formerly called cnn-ocr-lp); the library's own list of models is
// AVAILABLE_ONNX_MODELS in fast_plate_ocr/inference/hub.py.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

export const REPO = 'ankandrew/fast-plate-ocr';
export const ASSET_RELEASE = 'arg-plates';
export const ASSET_BASE = `https://github.com/${REPO}/releases/download/${ASSET_RELEASE}`;
export const MANIFEST_URL = new URL('../models/models.json', import.meta.url);

export const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

export function readManifest() {
	return JSON.parse(readFileSync(MANIFEST_URL, 'utf-8'));
}

/**
 * The model's *_plate_config.yaml (flat keys; `plate_regions` is a flow list over several
 * lines). Only the keys we rely on; values are strings, numbers, booleans or a string list.
 */
export function parsePlateConfig(text) {
	const config = {};
	const body = text.replace(/#.*$/gm, '');
	for (const m of body.matchAll(/^(\w+):[ \t]*(.*)$/gm)) {
		const [, key, raw] = m;
		const value = raw.trim();
		if (value.startsWith('[')) continue; // lists: below
		if (/^'.*'$|^".*"$/.test(value)) config[key] = value.slice(1, -1);
		else if (/^-?\d+(\.\d+)?$/.test(value)) config[key] = Number(value);
		else if (value === 'true' || value === 'false') config[key] = value === 'true';
		else config[key] = value;
	}
	const regions = /^plate_regions:\s*\[([\s\S]*?)\]/m.exec(body);
	if (regions) config.plate_regions = [...regions[1].matchAll(/'([^']*)'|"([^"]*)"/g)].map((r) => r[1] ?? r[2]);
	return config;
}

/**
 * What our code expects of a model (src/lib/scanner/models.ts `OcrModel`), compared with a
 * config. Returns the differences as readable lines (empty = compatible).
 */
export function configDifferences(config, expected) {
	const diffs = [];
	const same = (key, actual, want) => {
		if (JSON.stringify(actual) !== JSON.stringify(want)) diffs.push(`${key}: model has ${JSON.stringify(actual)}, app expects ${JSON.stringify(want)}`);
	};
	same('max_plate_slots', config.max_plate_slots, expected.slots);
	same('alphabet', config.alphabet, expected.alphabet);
	same('pad_char', config.pad_char, expected.padChar);
	same('img_height', config.img_height, expected.height);
	same('img_width', config.img_width, expected.width);
	same('image_color_mode', config.image_color_mode, 'rgb');
	same('keep_aspect_ratio', config.keep_aspect_ratio, false);
	same('plate_regions', config.plate_regions, [...expected.regions]);
	return diffs;
}

/**
 * Loads the model with onnxruntime-web (as the app does) and runs it once on a blank
 * image. Returns the differences from what the app expects (empty = it works).
 */
export async function interfaceDifferences(modelBytes, expected) {
	const ort = await import('onnxruntime-web/wasm');
	ort.env.wasm.numThreads = 1;
	ort.env.wasm.wasmBinary = readFileSync(new URL('../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm', import.meta.url));
	let session;
	try {
		session = await ort.InferenceSession.create(new Uint8Array(modelBytes));
	} catch (e) {
		return [`onnxruntime-web can't load it: ${e.message ?? e}`];
	}
	const diffs = [];
	try {
		const input = new ort.Tensor('uint8', new Uint8Array(expected.height * expected.width * 3), [1, expected.height, expected.width, 3]);
		const out = await session.run({ [session.inputNames[0]]: input });
		const dims = (name) => (out[name] ? [...out[name].dims] : null);
		const want = { plate: [1, expected.slots, expected.alphabet.length], region: [1, expected.regions.length] };
		for (const [name, shape] of Object.entries(want)) {
			if (JSON.stringify(dims(name)) !== JSON.stringify(shape)) {
				diffs.push(`output ${name}: model gives ${JSON.stringify(dims(name))}, app expects ${JSON.stringify(shape)}`);
			}
		}
	} catch (e) {
		diffs.push(`running it failed: ${e.message ?? e}`);
	} finally {
		await session.release();
	}
	return diffs;
}

// ---- upstream ---------------------------------------------------------------

async function getJson(url, token) {
	const headers = { 'User-Agent': 'spz-ky-model-check', Accept: 'application/vnd.github+json' };
	if (token) headers.Authorization = `Bearer ${token}`;
	const res = await fetch(url, { headers });
	if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
	return res.json();
}

/** hub.py → { "cct-xs-v2-global-model": { file: "cct_xs_v2_global.onnx", config: "…yaml" }, … } */
export function parseHubEntries(source) {
	const models = {};
	for (const m of source.matchAll(/"([\w-]+)":\s*\(\s*f?"[^"]*\/([\w.-]+\.onnx)",\s*f?"[^"]*\/([\w.-]+\.ya?ml)"/g)) {
		models[m[1]] = { file: m[2], config: m[3] };
	}
	return models;
}

/** hub.py → { "cct-xs-v2-global-model": "cct_xs_v2_global.onnx", … } */
export function parseHub(source) {
	return Object.fromEntries(Object.entries(parseHubEntries(source)).map(([name, e]) => [name, e.file]));
}

export async function fetchHubSource(token = process.env.GITHUB_TOKEN) {
	const repo = await getJson(`https://api.github.com/repos/${REPO}`, token);
	const res = await fetch(`https://raw.githubusercontent.com/${REPO}/${repo.default_branch}/fast_plate_ocr/inference/hub.py`);
	if (!res.ok) throw new Error(`hub.py: HTTP ${res.status}`);
	return res.text();
}

/** What our code expects, from a model config (the current one: models/<config>). */
export function expectedFromConfig(config) {
	return {
		slots: config.max_plate_slots,
		alphabet: config.alphabet,
		padChar: config.pad_char,
		height: config.img_height,
		width: config.img_width,
		regions: config.plate_regions
	};
}

/** What the author publishes now: latest library release, the hub list, the model files. */
export async function fetchUpstream(token = process.env.GITHUB_TOKEN) {
	const [latest, assets, hub] = await Promise.all([
		getJson(`https://api.github.com/repos/${REPO}/releases/latest`, token),
		getJson(`https://api.github.com/repos/${REPO}/releases/tags/${ASSET_RELEASE}`, token),
		fetchHubSource(token)
	]);
	const files = {};
	for (const a of assets.assets) if (a.name.endsWith('.onnx')) files[a.name] = `${a.size}@${a.updated_at}`;
	return { release: latest.tag_name, hubModels: parseHub(hub), files };
}

/**
 * Differences between what we recorded (`known`, models.json "upstream") and `now`, as
 * readable lines, the model we use first. Empty = nothing new.
 */
export function upstreamChanges(known, now, ourFile) {
	const lines = [];
	if (known.files[ourFile] !== now.files[ourFile]) {
		lines.push(
			now.files[ourFile]
				? `**The file we use, ${ourFile}, was replaced upstream** (${known.files[ourFile]} → ${now.files[ourFile]}).`
				: `**The file we use, ${ourFile}, is gone from the release.** Our copy in models/ keeps working.`
		);
	}
	for (const [name, file] of Object.entries(now.hubModels)) {
		if (!(name in known.hubModels)) lines.push(`New model in the library's list: \`${name}\` (${file}).`);
	}
	for (const name of Object.keys(known.hubModels)) {
		if (!(name in now.hubModels)) lines.push(`Model removed from the library's list: \`${name}\`.`);
	}
	for (const [file, stamp] of Object.entries(now.files)) {
		if (file === ourFile) continue;
		if (!(file in known.files)) lines.push(`New model file in the release: ${file} (${stamp}).`);
		else if (known.files[file] !== stamp) lines.push(`Model file replaced: ${file} (${known.files[file]} → ${stamp}).`);
	}
	if (known.release !== now.release) lines.push(`New fast-plate-ocr release: ${known.release} → ${now.release}.`);
	return lines;
}
