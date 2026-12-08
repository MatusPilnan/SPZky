// The scanner's pinned OCR model (models/): the file is the one models.json pins, our code
// (src/lib/scanner/models.ts) matches the model's own config, and it loads in
// onnxruntime-web with the outputs the app decodes. Plus the upstream-check logic.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ocrModels, SCANNER_MODEL_ID } from '../src/lib/scanner/models.ts';
import {
	configDifferences,
	expectedFromConfig,
	interfaceDifferences,
	parseHub,
	parsePlateConfig,
	readManifest,
	sha256,
	upstreamChanges
} from './ocr-model-lib.mjs';

const manifest = readManifest();
const modelFile = (name) => readFileSync(new URL(`../models/${name}`, import.meta.url));
const scannerModel = ocrModels.find((m) => m.id === SCANNER_MODEL_ID);

describe('pinned OCR model', () => {
	it('is the file models.json pins', () => {
		const bytes = modelFile(manifest.model.file);
		expect(bytes.length).toBe(manifest.model.bytes);
		expect(sha256(bytes)).toBe(manifest.model.sha256);
	});

	it('is the model the app uses', () => {
		expect(manifest.model.id).toBe(SCANNER_MODEL_ID);
		expect(scannerModel?.file).toBe(manifest.model.file);
	});

	it("matches models.ts (the model's own config)", () => {
		const config = parsePlateConfig(modelFile(manifest.model.config).toString('utf-8'));
		expect(configDifferences(config, scannerModel)).toEqual([]);
	});

	it('loads in onnxruntime-web with the outputs the app decodes', async () => {
		expect(await interfaceDifferences(modelFile(manifest.model.file), scannerModel)).toEqual([]);
	}, 30000);

	it('reports a model that does not fit', async () => {
		const config = parsePlateConfig(modelFile(manifest.model.config).toString('utf-8'));
		const other = { ...expectedFromConfig(config), slots: 9 };
		expect(configDifferences(config, other)).toEqual(['max_plate_slots: model has 10, app expects 9']);
		expect(await interfaceDifferences(modelFile(manifest.model.file), other)).toEqual([
			'output plate: model gives [1,10,37], app expects [1,9,37]'
		]);
		expect(await interfaceDifferences(Buffer.from('not a model'), other)).toEqual([
			expect.stringMatching(/^onnxruntime-web can't load it/)
		]);
	}, 30000);
});

describe('upstream check', () => {
	const known = {
		release: 'v1.1.0',
		hubModels: { 'cct-xs-v2-global-model': 'cct_xs_v2_global.onnx' },
		files: { 'cct_xs_v2_global.onnx': '3344292@2026-03-14T02:44:38Z' }
	};

	it('reads the library list', () => {
		const hub = `AVAILABLE_ONNX_MODELS: dict[OcrModel, tuple[str, str]] = {
    "cct-xs-v2-global-model": (
        f"{BASE_URL}/arg-plates/cct_xs_v2_global.onnx",
        f"{BASE_URL}/arg-plates/cct_xs_v2_global_plate_config.yaml",
    ),`;
		expect(parseHub(hub)).toEqual({ 'cct-xs-v2-global-model': 'cct_xs_v2_global.onnx' });
	});

	it('finds nothing when nothing changed', () => {
		expect(upstreamChanges(known, structuredClone(known), 'cct_xs_v2_global.onnx')).toEqual([]);
	});

	it('reports new models, replaced files and releases, ours first', () => {
		const now = {
			release: 'v1.2.0',
			hubModels: { ...known.hubModels, 'cct-xs-v3-global-model': 'cct_xs_v3_global.onnx' },
			files: { 'cct_xs_v2_global.onnx': '3344300@2027-01-01T00:00:00Z', 'cct_xs_v3_global.onnx': '3000000@2027-01-01T00:00:00Z' }
		};
		const lines = upstreamChanges(known, now, 'cct_xs_v2_global.onnx');
		expect(lines[0]).toMatch(/file we use, cct_xs_v2_global.onnx, was replaced/);
		expect(lines).toContain("New model in the library's list: `cct-xs-v3-global-model` (cct_xs_v3_global.onnx).");
		expect(lines).toContain('New model file in the release: cct_xs_v3_global.onnx (3000000@2027-01-01T00:00:00Z).');
		expect(lines).toContain('New fast-plate-ocr release: v1.1.0 → v1.2.0.');
	});

	it('reports our file disappearing', () => {
		const now = { ...known, files: {} };
		expect(upstreamChanges(known, now, 'cct_xs_v2_global.onnx')[0]).toMatch(/is gone from the release/);
	});
});
