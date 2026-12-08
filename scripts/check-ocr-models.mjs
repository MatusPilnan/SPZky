// Compares what the OCR model's author publishes with what models/models.json knows
// (models/README.md, "Newer models"). Never changes the model.
//
//   npm run model:check               report (exit 0 also when there are changes)
//   npm run model:check -- --accept   record the current upstream state in models.json
//
// In GitHub Actions it writes `changes=true|false` to $GITHUB_OUTPUT and the report to
// $REPORT_FILE (model-check.yml turns that into an issue).
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { fetchUpstream, MANIFEST_URL, readManifest, sha256, upstreamChanges } from './ocr-model-lib.mjs';

const manifest = readManifest();
const ours = manifest.model;
const now = await fetchUpstream();
const changes = upstreamChanges(manifest.upstream, now, ours.file);

// Our own copy must still be the pinned one (the unit test checks this too).
const local = readFileSync(new URL(`../models/${ours.file}`, import.meta.url));
if (sha256(local) !== ours.sha256) changes.unshift(`**models/${ours.file} doesn't match its SHA-256 in models.json.**`);

const report = changes.length
	? [
			`The plate scanner uses \`${ours.hubName}\` (${ours.file}, uploaded ${ours.uploaded}). Upstream changed since ${manifest.upstream.checked}:`,
			'',
			...changes.map((c) => `- ${c}`),
			'',
			'What to do (models/README.md, "Newer models"): compare candidates on `/lab/scanner`; switch with',
			'`npm run model:update -- <name>`, or record this state with `npm run model:check -- --accept`.',
			'The model is pinned on purpose: a switch needs a phone test and a release.'
		].join('\n')
	: `No upstream changes since ${manifest.upstream.checked}. The scanner uses ${ours.hubName} (${ours.file}).`;

console.log(report);

if (process.argv.includes('--accept')) {
	manifest.upstream = { checked: new Date().toISOString().slice(0, 10), ...now };
	writeFileSync(MANIFEST_URL, JSON.stringify(manifest, null, '\t') + '\n');
	console.log('\nRecorded the current upstream state in models/models.json.');
}
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `changes=${changes.length > 0}\n`);
if (process.env.REPORT_FILE) writeFileSync(process.env.REPORT_FILE, report + '\n');
