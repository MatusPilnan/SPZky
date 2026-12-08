// Switches the plate scanner to another fast-plate-ocr model (models/README.md, "Newer
// models"). Refuses models the app can't use as it is; changes nothing then.
//
//   npm run model:update -- <name from the library's list, e.g. cct-xs-v2-global-model>
//
// On success: the model and its config in models/, models/models.json, SCANNER_MODEL_ID
// (and an `ocrModels` entry) in src/lib/scanner/models.ts. Then: phone test, docs, release.
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import {
	ASSET_BASE,
	configDifferences,
	expectedFromConfig,
	fetchHubSource,
	fetchUpstream,
	interfaceDifferences,
	MANIFEST_URL,
	parseHubEntries,
	parsePlateConfig,
	readManifest,
	sha256
} from './ocr-model-lib.mjs';

const name = process.argv[2];
const manifest = readManifest();
const entries = parseHubEntries(await fetchHubSource());
if (!name || !entries[name]) {
	console.error(`Usage: npm run model:update -- <name>\nNames in the library's list:\n${Object.keys(entries).map((n) => `  ${n}`).join('\n')}`);
	process.exit(1);
}
const { file, config: configFile } = entries[name];
const models = new URL('../models/', import.meta.url);

async function download(fileName) {
	const res = await fetch(`${ASSET_BASE}/${fileName}`);
	if (!res.ok) throw new Error(`${fileName}: HTTP ${res.status}`);
	return Buffer.from(await res.arrayBuffer());
}

console.log(`Downloading ${file} and ${configFile}…`);
const [bytes, configText] = await Promise.all([download(file), download(configFile).then((b) => b.toString('utf-8'))]);
const upstream = await fetchUpstream();
const [size, uploaded] = (upstream.files[file] ?? '').split('@');
if (Number(size) !== bytes.length) throw new Error(`${file}: downloaded ${bytes.length} bytes, release says ${size}`);

// What the app's code handles today: the current model's config (models.ts is tested against it).
const current = parsePlateConfig(readFileSync(new URL(manifest.model.config, models), 'utf-8'));
const expected = expectedFromConfig(current);
const problems = [...configDifferences(parsePlateConfig(configText), expected), ...(await interfaceDifferences(bytes, expected))];
if (problems.length) {
	console.error(`\n${name} can't replace the current model without code changes (nothing was changed):`);
	for (const p of problems) console.error(`  - ${p}`);
	console.error('\nAdapt src/lib/scanner/models.ts (and the decoding) first, or pick another model.');
	process.exit(1);
}
console.log(`${name}: config and outputs match what the app expects; loads in onnxruntime-web.`);

const id = name.replace(/-global-model$|-model$/, '');
const old = manifest.model;
writeFileSync(new URL(file, models), bytes);
writeFileSync(new URL(configFile, models), configText);
if (old.file !== file) rmSync(new URL(old.file, models), { force: true });
if (old.config !== configFile) rmSync(new URL(old.config, models), { force: true });
manifest.model = {
	id,
	hubName: name,
	file,
	config: configFile,
	source: `${ASSET_BASE}/${file}`,
	bytes: bytes.length,
	sha256: sha256(bytes),
	uploaded,
	adopted: new Date().toISOString().slice(0, 10)
};
manifest.upstream = { checked: new Date().toISOString().slice(0, 10), ...upstream };
writeFileSync(MANIFEST_URL, JSON.stringify(manifest, null, '\t') + '\n');

// models.ts: the scanner's model ID, and an ocrModels entry if this model has none yet.
const modelsTs = new URL('../src/lib/scanner/models.ts', import.meta.url);
let ts = readFileSync(modelsTs, 'utf-8').replace(/export const SCANNER_MODEL_ID = '[^']*';/, `export const SCANNER_MODEL_ID = '${id}';`);
if (!ts.includes(`id: '${id}'`)) {
	const sizeMb = (bytes.length / 1e6).toFixed(1);
	ts = ts.replace(/(export const ocrModels: OcrModel\[\] = \[\n)/, `$1\t{ id: '${id}', file: '${file}', sizeMb: ${sizeMb}, ...v2 },\n`);
}
writeFileSync(modelsTs, ts);

console.log(`\nSwitched the scanner from ${old.id} to ${id}.
Next: npm test, npm run smoke, a phone test (docs/PLAN.md, "Plate scanner"), CONFIDENT in
src/lib/scanner/live.ts, docs/PLAN.md, then a release. Users download the new model once.`);
