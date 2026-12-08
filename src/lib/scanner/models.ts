/**
 * Plate OCR models for the scanner (phase 11, docs/PLAN.md "Plate scanner").
 *
 * fast-plate-ocr by ankandrew (MIT): https://github.com/ankandrew/fast-plate-ocr
 * Values copied from the models' *_plate_config.yaml (checked 2026-12-06). Both take a uint8
 * NHWC RGB image of 64×128 (stretched, no letterbox; the model normalises pixels itself) and
 * return `plate` [N, slots, alphabet] probabilities and `region` [N, regions] probabilities.
 *
 * Not used: european_mobile_vit_v2_ocr (onnxruntime-web 1.31 refuses it: "Can't merge shape
 * info"), the v1 models (no country guess, 9 slots).
 */
export interface OcrModel {
	id: string;
	/** File in .ocr-models/ (scripts/fetch-ocr-models.mjs). */
	file: string;
	/** Download size in MB, for display. */
	sizeMb: number;
	height: number;
	width: number;
	slots: number;
	alphabet: string;
	padChar: string;
	regions: readonly string[];
}

const ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ_';

/** Index order of the v2 models' `region` output. */
export const V2_REGIONS = [
	'Albania', 'Andorra', 'Argentina', 'Armenia', 'Australia', 'Austria', 'Azerbaijan', 'Bahrain',
	'Belarus', 'Belgium', 'Bosnia and Herzegovina', 'Brazil', 'Bulgaria', 'Cambodia', 'Canada', 'Croatia',
	'Cyprus', 'Czech Republic', 'Denmark', 'Estonia', 'Finland', 'France', 'Georgia', 'Germany',
	'Gibraltar', 'Greece', 'Guernsey', 'Hungary', 'Iceland', 'Indonesia', 'Ireland', 'Israel', 'Italy',
	'Latvia', 'Liechtenstein', 'Lithuania', 'Luxembourg', 'Malaysia', 'Malta', 'Mexico', 'Moldova',
	'Monaco', 'Montenegro', 'Netherlands', 'New Zealand', 'North Macedonia', 'Norway', 'Poland',
	'Portugal', 'Qatar', 'Romania', 'San Marino', 'Serbia', 'Singapore', 'Slovakia', 'Slovenia', 'Spain',
	'Sweden', 'Switzerland', 'Thailand', 'Turkey', 'United States', 'Ukraine', 'United Kingdom', 'Vietnam',
	'Unknown'
] as const;

const v2 = { height: 64, width: 128, slots: 10, alphabet: ALPHABET, padChar: '_', regions: V2_REGIONS };

/**
 * The model the app's scanner uses (the file is in models/, see models/README.md). The lab
 * page (/lab/scanner, dev only) compares all of `ocrModels`.
 */
export const SCANNER_MODEL_ID = 'cct-xs-v2';

/** Keep the files in sync with scripts/fetch-ocr-models.mjs. */
export const ocrModels: OcrModel[] = [
	{ id: 'cct-xs-v2', file: 'cct_xs_v2_global.onnx', sizeMb: 3.3, ...v2 },
	{ id: 'cct-s-v2', file: 'cct_s_v2_global.onnx', sizeMb: 5.3, ...v2 }
];
