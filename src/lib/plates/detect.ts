import { countryOf, getCollection, getRegion } from '../collections';
import { czNumericToLetter } from '../data/cz';
import { FR_DEPARTMENT } from '../data/fr';
import { IE_BEFORE_2014, IE_SINCE_2014 } from '../data/ie';
import type { CollectionId, NationwideCollectionId } from '../data/types';
import { foldPlate, normalizePlate } from './normalize';

/** Plate formats that encode a region. */
export type RegionFormat =
	/** SK standard XX-NNNLL with a district code (1997–2022). */
	| 'sk-district'
	/** SK dealer/official/temporary/personalised plates that start with a district code. */
	| 'sk-district-special'
	/** CZ standard since 2001: 1A2 3456, region letter at position 2. */
	| 'cz-standard'
	/** CZ historic vehicle: NNV XXXX, NN = numeric region code. */
	| 'cz-historic'
	/** CZ pre-2001: XX NN-NN / XXX NN-NN, first two letters = district. */
	| 'cz-vintage'
	/** AT standard: district code + digits then letters (BN 123 AB, W 12345 A). */
	| 'at-standard'
	/** AT personalised (Wunschkennzeichen): district code + letters then digits (W JOHN 1). */
	| 'at-personalized'
	/** AT black plate 1947–1989: state/city code + digits (W 123.456). */
	| 'at-black'
	/** PL since 2000: 2–3 letter county code + serial (WA 12345, KRA 1A23). */
	| 'pl-standard'
	/** PL 1976–2000 black plate: area code + series letter + 4 digits or 3 digits + letter. */
	| 'pl-vintage'
	/** DE: district code (1–3 letters) + 1–2 letters + 1–4 digits (B MW 1234). */
	| 'de-standard'
	/** DE electric vehicle: as standard, with a trailing E. */
	| 'de-ev'
	/** DE historic vehicle (30+ years): as standard, with a trailing H. */
	| 'de-historic'
	/** UA since 2004: region code + 4 digits + 2-letter series (AA 1234 BB). */
	| 'ua-standard'
	/** UA 1995–2004: 5 digits + 2-letter series that identifies the region (123-45 KI). */
	| 'ua-vintage'
	/** FR since 2009 (SIV) with the department of the right band typed after it (AB-123-CD 75). */
	| 'fr-siv'
	/** FR 1950–2009 (FNI): digits, letters, department (1234 AB 75). */
	| 'fr-fni'
	/** BG: province code + 4 digits + series (CA 1234 AB). */
	| 'bg-standard'
	/** RO since 1992: county + 2 digits + 3 letters (CJ 12 ABC; Bucharest B 123 ABC). */
	| 'ro-standard'
	/** SI: area code + 3–6 letters/digits (exact serial formats not in the sources). */
	| 'si-standard'
	/** RS since 2011: area code + 3 digits (4 in Belgrade) + 2 letters (NS 123-AB). */
	| 'rs-standard'
	/** GR since 1984: 3 letters (code = first two) + 1000–9999, motorcycles 1–999. */
	| 'gr-standard'
	/** XK (RKS) since 2010: district 01–07 + 3 digits from 101 + 2 letters (01 234-AB). */
	| 'xk-standard'
	/** CH: canton code + up to 6 digits (7 for ZH/BE from 2026): ZH 123456. */
	| 'ch-standard'
	/** HR since 1992: area code + 3–4 digits + 1–2 letters (ZG 123-AB, ST 1234-A). */
	| 'hr-standard'
	/** ME since 2008: municipality code + 2 letters + 3 digits (PG AB 123). */
	| 'me-standard'
	/** MK: area code + 4 digits (3 on 1993–2012 plates) + 2 letters (SK 1234 AB). */
	| 'mk-standard'
	/** IE since 1987: year + county mark + serial (12-D-12345, 241-D-12345 since 2013). */
	| 'ie-standard'
	/** BY since 2004: region digit at the end (1234 AB-7; trucks AB 1234-7; trailers A1234 B-7). */
	| 'by-standard'
	/** BY electric vehicle since July 2020: E instead of the first digit (E123 AB-7). */
	| 'by-ev'
	/** AL 1993–2011: district code + 4 digits + letter (TR 1234 A), still valid. */
	| 'al-district'
	/** MD 1992–2015: district code (1–2 letters) + 2 letters + 3 digits (C AB 123), still valid. */
	| 'md-district'
	/** IT until 1994: province code (Rome: ROMA) + up to 6 characters, at most one letter (MI 98A365). */
	| 'it-province'
	/** ES until 2000: province code + 4 digits + 1–2 letters (M-1234-AB), before 1971 + up to 6 digits. */
	| 'es-province'
	/** TR: province number 01–81 + 1–3 letters + 2–5 digits (34 ABC 123). */
	| 'tr-standard'
	/** GB since 2001: memory tag + age identifier + 3 letters (AB51 CDE). */
	| 'gb-standard';

/** Recognised plate formats without a region; they go to the country's nationwide subcollection. */
export type NationwideFormat =
	/** SK state-wide plates since 2023: same layout, but no district (series from AA). */
	| 'sk-2023'
	/** SK personalised plate since 2023 (LL-XXXXX), no district. */
	| 'sk-personalized'
	/** Electric vehicles: SK EL/EV + NNN + LL (green letters), CZ EL + NNN + LL (black letters). */
	| 'ev'
	/** CZ personalised: up to 8 characters with at least one digit, no G/O/Q/W. */
	| 'cz-personalized'
	/** AL since 2011: AB 123 CD, no region. */
	| 'al-2011'
	/** MD since March 2015: ABC 123, no region. */
	| 'md-2015'
	/** IT since 1994: AB 123 CD, no province. */
	| 'it-1994'
	/** ES since September 2000: 1234 BCD, no province. */
	| 'es-2000';

export type PlateFormat = RegionFormat | NationwideFormat;

export type Confidence = 'high' | 'medium' | 'low';

export type Detection =
	| {
			type: 'region';
			collectionId: CollectionId;
			regionCode: string;
			format: RegionFormat;
			confidence: Confidence;
	  }
	| {
			/** No region on the plate: saved to the country's nationwide subcollection. */
			type: 'nationwide';
			collectionId: NationwideCollectionId;
			format: NationwideFormat;
			confidence: Confidence;
	  };

const confidenceRank: Record<Confidence, number> = { high: 0, medium: 1, low: 2 };

function region(
	collectionId: CollectionId,
	regionCode: string,
	format: RegionFormat,
	confidence: Confidence
): Detection | null {
	return getRegion(collectionId, regionCode)
		? { type: 'region', collectionId, regionCode, format, confidence }
		: null;
}

function nationwide(collectionId: NationwideCollectionId, format: NationwideFormat, confidence: Confidence): Detection {
	return { type: 'nationwide', collectionId, format, confidence };
}

function detectSlovak(n: string): Detection[] {
	const out: (Detection | null)[] = [];
	const prefix = n.slice(0, 2);
	const isDistrict = !!getRegion('sk', prefix);

	if (/^[A-Z]{2}\d{3}[A-Z]{2}$/.test(n)) {
		if (isDistrict) out.push(region('sk', prefix, 'sk-district', 'high'));
		else if (prefix === 'EL' || prefix === 'EV') out.push(nationwide('sk', 'ev', 'high'));
		else out.push(nationwide('sk', 'sk-2023', 'high'));
	} else if (/^[A-Z]{2}[A-Z0-9]{5}$/.test(n)) {
		// Personalised (XX-LLLLL / XX-LLLLN before 2023, LL-XXXXX since 2023).
		if (isDistrict) out.push(region('sk', prefix, 'sk-district-special', 'medium'));
		else out.push(nationwide('sk', 'sk-personalized', 'low'));
	} else if (/^[A-Z]{2}([A-Z]{1,2}\d{3}|\d{3}[A-Z])$/.test(n) && isDistrict) {
		// Dealer (XX-M 001 / XX-MA001), temporary (V), official (XX-NNN X).
		out.push(region('sk', prefix, 'sk-district-special', 'medium'));
	}
	return out.filter((d): d is Detection => d !== null);
}

function detectCzech(n: string): Detection[] {
	const out: (Detection | null)[] = [];

	// Electric vehicles: EL + series digit + two digits + two letters (EL-000-AA … EL-999-ZZ).
	if (/^EL\d{3}[A-Z]{2}$/.test(n)) out.push(nationwide('cz', 'ev', 'high'));

	const standard = /^\d([A-Z])[A-Z0-9]\d{4}$/.exec(n);
	if (standard) out.push(region('cz', standard[1], 'cz-standard', 'high'));

	const historic = /^(\d{2})V[A-Z0-9]{4}$/.exec(n);
	if (historic && czNumericToLetter[historic[1]]) {
		out.push(region('cz', czNumericToLetter[historic[1]], 'cz-historic', 'medium'));
	}

	const vintage = /^([A-Z])([A-Z])[A-Z]?\d{4}$/.exec(n);
	if (vintage) {
		const [, first, second] = vintage;
		// Prague used every A* code except AA (government).
		const code = first === 'A' ? (second === 'A' ? null : 'A') : first + second;
		if (code) out.push(region('cz-vintage', code, 'cz-vintage', 'high'));
	}

	const anyMatch = out.some((d) => d !== null);
	if (!anyMatch && /^(?=.*\d)[A-FH-NPR-VX-Z0-9]{8}$/.test(n)) {
		out.push(nationwide('cz', 'cz-personalized', 'low'));
	}
	return out.filter((d): d is Detection => d !== null);
}

/**
 * Austria: 1–2 letter district code, then the serial (no Q):
 * standard = digits then letters, personalised = letters then digits (3–6 characters);
 * black plates 1947–1989 = state/city code + up to 6 digits (or 999A99 once those ran out).
 * Typed with a separator after the code ("BN 123AB"), only that split is tried.
 */
function detectAustrian(n: string, raw: string): Detection[] {
	const out: (Detection | null)[] = [];
	const firstGroup = raw.trim().toUpperCase().split(/[\s\-.·]+/);
	const typedCode = firstGroup.length > 1 && /^[A-Z]{1,2}$/.test(firstGroup[0]) ? firstGroup[0] : null;
	for (const len of typedCode ? [typedCode.length] : [1, 2]) {
		const code = n.slice(0, len);
		const serial = n.slice(len);
		if (!/^[A-Z]+$/.test(code) || serial.includes('Q')) continue;
		const sized = serial.length >= 3 && serial.length <= 6;
		// region() returns null for codes the collection doesn't have.
		if (sized && /^\d{1,5}[A-Z]{1,3}$/.test(serial)) out.push(region('at', code, 'at-standard', 'high'));
		else if (sized && /^[A-Z]{1,5}\d{1,3}$/.test(serial)) out.push(region('at', code, 'at-personalized', 'medium'));
		else if (/^\d{1,6}$/.test(serial) || /^\d{3}[A-Z]\d{2}$/.test(serial)) {
			// Black plate 1947–1989: its own (bonus) collection.
			out.push(region('at-vintage', code, 'at-black', 'medium'));
		}
	}
	return out.filter((d): d is Detection => d !== null);
}

/** Letters allowed in Polish serials (B, D, I, O, Z are never used). */
const PL = '[ACEFGHJKLMNPRSTUVWXY]';
/** Serials after a 2-letter code (5 characters). */
const plSerial2 = new RegExp(`^(\\d{5}|\\d{4}${PL}|\\d{3}${PL}{2}|\\d${PL}\\d{3}|\\d${PL}{2}\\d{2})$`);
/** Serials after a 3-letter code (4 or 5 characters). */
const plSerial3 = new RegExp(
	`^(${PL}\\d{3}|\\d{2}${PL}{2}|\\d${PL}\\d{2}|\\d{2}${PL}\\d|\\d${PL}{2}\\d|${PL}{2}\\d{2}|\\d{5}|\\d{4}${PL}|\\d{3}${PL}{2})$`
);

/**
 * Poland. Since 2000: county code of 2–3 letters (first = voivodeship) + serial.
 * 1976–2000 (black plates): 2-letter area code + series letter + 4 digits or 3 digits + letter;
 * that serial shape never occurs on current plates, so the two systems don't overlap.
 */
function detectPolish(n: string): Detection[] {
	const out: (Detection | null)[] = [];
	for (const len of [2, 3]) {
		const code = n.slice(0, len);
		const serial = n.slice(len);
		if (!getRegion('pl', code)) continue;
		if ((len === 2 ? plSerial2 : plSerial3).test(serial)) out.push(region('pl', code, 'pl-standard', 'high'));
	}
	const old = /^([A-Z]{2})[A-Z](\d{4}|\d{3}[A-Z])$/.exec(n);
	if (old) out.push(region('pl-vintage', old[1], 'pl-vintage', 'high'));
	return out.filter((d): d is Detection => d !== null);
}

/**
 * Germany: district code of 1–3 letters (umlauts are letters of their own), then 1–2
 * letters and 1–4 digits, at most 8 characters; a trailing E marks electric, H historic
 * vehicles. Typed with a separator after the code ("B-MW 1234"), only that split is tried;
 * without one, every code length that fits is offered (B MW… vs BM W…).
 */
function detectGerman(n: string, raw: string): Detection[] {
	const out: (Detection | null)[] = [];
	const groups = raw.trim().toUpperCase().split(/[\s\-.·]+/);
	const typedCode = groups.length > 1 && /^[A-ZÄÖÜ]{1,3}$/.test(groups[0]) ? groups[0] : null;
	for (const len of typedCode ? [typedCode.length] : [1, 2, 3]) {
		const code = n.slice(0, len);
		const m = /^([A-Z]{1,2}\d{1,4})([EH])?$/.exec(n.slice(len));
		if (!m || code.length + m[1].length > 8) continue;
		const format = m[2] === 'E' ? 'de-ev' : m[2] === 'H' ? 'de-historic' : 'de-standard';
		out.push(region('de', code, format, 'high'));
	}
	return out.filter((d): d is Detection => d !== null);
}

/**
 * Ukraine (typed in Latin or Cyrillic; normalizePlate maps Cyrillic to Latin).
 * Since 2004: region code + 4 digits + series of the 12 Latin-looking letters.
 * 1995–2004: 5 digits + 2-letter series; the series identifies the region.
 */
function detectUkrainian(n: string): Detection[] {
	const out: (Detection | null)[] = [];
	const current = /^([A-Z]{2})\d{4}[ABCEHIKMOPTX]{2}$/.exec(n);
	if (current) out.push(region('ua', current[1], 'ua-standard', 'high'));
	const old = /^\d{5}([A-Z]{2})$/.exec(n);
	if (old) out.push(region('ua-vintage', old[1], 'ua-vintage', 'high'));
	return out.filter((d): d is Detection => d !== null);
}

/** SIV letters: no I, O, U. */
const FR_L = '[A-HJ-NP-TV-Z]';
const frSivWithDepartment = new RegExp(`^${FR_L}{2}\\d{3}${FR_L}{2}(${FR_DEPARTMENT})$`);
const frFni = new RegExp(`^\\d{1,4}[A-Z]{1,3}(${FR_DEPARTMENT})$`);
const frSivBare = new RegExp(`^${FR_L}{2}\\d{3}${FR_L}{2}$`);

/**
 * France: what counts is the department number. On SIV plates (since 2009) it's on the
 * right band, not in the number, so it's typed after the plate ("AB-123-CD 75"); on FNI
 * plates (until 2009) it ends the number ("1234 AB 75").
 */
function detectFrench(n: string): Detection[] {
	const out: (Detection | null)[] = [];
	const siv = frSivWithDepartment.exec(n);
	if (siv) out.push(region('fr', siv[1], 'fr-siv', 'high'));
	const fni = frFni.exec(n);
	if (fni) out.push(region('fr', fni[1], 'fr-fni', 'high'));
	return out.filter((d): d is Detection => d !== null);
}

/** A French SIV plate typed without the department of its right band (the Add screen hints). */
export function isBareFrenchPlate(raw: string): boolean {
	return frSivBare.test(normalizePlate(raw));
}

/**
 * Bulgaria: province code (1–2 letters) + 4 digits + series of 1–2 letters (A B E K M H O
 * P C T Y X). Electric (since Nov 2022): EA + 4 digits + 2 letters, EM + 4 digits + 1 letter,
 * no province: nationwide.
 */
function detectBulgarian(n: string): Detection[] {
	const out: (Detection | null)[] = [];
	if (/^EA\d{4}[ABEKMHOPCTYX]{2}$/.test(n) || /^EM\d{4}[ABEKMHOPCTYX]$/.test(n)) {
		out.push(nationwide('bg', 'ev', 'high'));
	}
	const m = /^([A-Z]{1,2})\d{4}[ABEKMHOPCTYX]{1,2}$/.exec(n);
	if (m) out.push(region('bg', m[1], 'bg-standard', 'high'));
	return out.filter((d): d is Detection => d !== null);
}

/**
 * Romania: county code + 2 digits + 3 letters (no Q, not starting with I or O); Bucharest
 * "B" with 2–3 digits.
 */
function detectRomanian(n: string): Detection[] {
	const m = /^([A-Z]{1,2})(\d{2,3})([A-HJ-NPR-Z][A-PR-Z]{2})$/.exec(n);
	if (!m) return [];
	const [, code, digits] = m;
	if (digits.length === 3 && code !== 'B') return [];
	const d = region('ro', code, 'ro-standard', 'high');
	return d ? [d] : [];
}

/**
 * Slovenia: area code + 3–6 letters/digits with at least one digit. Deliberately loose
 * (the sources don't give the serial formats), hence medium confidence.
 */
function detectSlovenian(n: string): Detection[] {
	const m = /^([A-Z]{2})(?=[A-Z0-9]*\d)([A-Z0-9]{3,6})$/.exec(n);
	if (!m) return [];
	const d = region('si', m[1], 'si-standard', 'medium');
	return d ? [d] : [];
}

/**
 * Greece: three letters (only the Greek-looking ones) + 1000–9999 (cars) or 1–999
 * (motorcycles). The code is the first two letters, except the 3-letter ΚΟΗ/ΚΟΚ.
 */
function detectGreek(n: string): Detection[] {
	const m = /^([ABEZHIKMNOPTYX]{3})([1-9]\d{0,3})$/.exec(n);
	if (!m) return [];
	const d = region('gr', m[1], 'gr-standard', 'high') ?? region('gr', m[1].slice(0, 2), 'gr-standard', 'high');
	return d ? [d] : [];
}

/** Switzerland: canton code + 1–6 digits without leading zero (7 in Zürich and Bern from 2026). */
function detectSwiss(n: string): Detection[] {
	const m = /^([A-Z]{2})([1-9]\d{0,6})$/.exec(n);
	if (!m) return [];
	if (m[2].length === 7 && m[1] !== 'ZH' && m[1] !== 'BE') return [];
	const d = region('ch', m[1], 'ch-standard', 'high');
	return d ? [d] : [];
}

/** Kosovo (RKS): district code 01–07, three digits (from 101), two letters. */
function detectKosovar(n: string): Detection[] {
	const m = /^(\d{2})[1-9]\d{2}[A-Z]{2}$/.exec(n);
	if (!m) return [];
	const d = region('xk', m[1], 'xk-standard', 'high');
	return d ? [d] : [];
}

/** Serbian codes by their diacritic-free form ("BC" → BČ, BĆ), for codes typed without Č Ć Š Ž Đ. */
function rsCodesFor(typed: string): { codes: string[]; exact: boolean } {
	return codesFor('rs', typed);
}

const byFold = new Map<CollectionId, Map<string, string[]>>();

/** Codes of a collection matching a typed code, also when typed without diacritics (SI for ŠI). */
function codesFor(collectionId: CollectionId, typed: string): { codes: string[]; exact: boolean } {
	if (getRegion(collectionId, typed)) return { codes: [typed], exact: true };
	let folded = byFold.get(collectionId);
	if (!folded) {
		folded = new Map<string, string[]>();
		for (const r of getCollection(collectionId)?.regions ?? []) {
			const key = foldPlate(r.code);
			folded.set(key, [...(folded.get(key) ?? []), r.code]);
		}
		byFold.set(collectionId, folded);
	}
	return { codes: folded.get(foldPlate(typed)) ?? [], exact: false };
}

/**
 * Croatia since 1992: area code + 3–4 digits + 1–2 letters (never Q, W, X, Y). A code typed
 * without its diacritics (SI for ŠI, ZU for ŽU) is matched at medium confidence.
 */
function detectCroatian(n: string): Detection[] {
	const m = /^([A-ZČĆŠŽĐ]{2})\d{3,4}[A-PR-VZČĆŠŽĐ]{1,2}$/.exec(n);
	if (!m) return [];
	const { codes, exact } = codesFor('hr', m[1]);
	return codes
		.map((code) => region('hr', code, 'hr-standard', exact ? 'high' : 'medium'))
		.filter((d): d is Detection => d !== null);
}

/**
 * Serbia since 2011: area code + 3 digits (4 in Belgrade) + 2 letters. A code typed
 * without its diacritics (CA for ČA) is matched at medium confidence.
 */
function detectSerbian(n: string): Detection[] {
	const m = /^([A-ZČĆŠŽĐ]{2})(\d{3,4})[A-ZČĆŠŽĐ]{2}$/.exec(n);
	if (!m) return [];
	const { codes, exact } = rsCodesFor(m[1]);
	return codes
		.filter((code) => m[2].length === 3 || code === 'BG')
		.map((code) => region('rs', code, 'rs-standard', exact ? 'high' : 'medium'))
		.filter((d): d is Detection => d !== null);
}

/**
 * Montenegro since 2008: municipality code + 2 letters (never I, O, Q, W, X, Y) + 3 digits.
 * A code typed without its diacritics (PZ for PŽ) is matched at medium confidence.
 */
function detectMontenegrin(n: string): Detection[] {
	const m = /^([A-ZČĆŠŽĐ]{2})[A-HJ-NPR-VZ]{2}\d{3}$/.exec(n);
	if (!m) return [];
	const { codes, exact } = codesFor('me', m[1]);
	return codes
		.map((code) => region('me', code, 'me-standard', exact ? 'high' : 'medium'))
		.filter((d): d is Detection => d !== null);
}

/**
 * North Macedonia: area code + 4 digits (since 2012) or 3 digits (1993–2012 plates, still on the
 * road) + 2 letters, never Q, W, X, Y. ŠT on old plates is Štip's former spelling of ST.
 */
function detectMacedonian(n: string): Detection[] {
	const m = /^([A-ZŠ]{2})\d{3,4}[A-PR-VZ]{2}$/.exec(n);
	if (!m) return [];
	const { codes, exact } = codesFor('mk', m[1]);
	return codes
		.map((code) => region('mk', code, 'mk-standard', exact ? 'high' : 'medium'))
		.filter((d): d is Detection => d !== null);
}

/**
 * Ireland since 1987: year (87–99, 00–12, or since 2013 year + half: 131, 132 … ) + index
 * mark + serial of 1–6 digits. The marks of 1987–2013 (LK, TN, TS, WD) and of 2014 on (T)
 * must fit the year.
 */
function detectIrish(n: string): Detection[] {
	const m = /^(\d{2}|\d{2}[12])([A-Z]{1,2})([1-9]\d{0,5})$/.exec(n);
	if (!m) return [];
	const yy = Number(m[1].slice(0, 2));
	if (m[1].length === 3 ? yy < 13 : yy > 12 && yy < 87) return [];
	const year = m[1].length === 3 || yy < 87 ? 2000 + yy : 1900 + yy;
	if (IE_BEFORE_2014.has(m[2]) && year > 2013) return [];
	if (IE_SINCE_2014.has(m[2]) && year < 2014) return [];
	const d = region('ie', m[2], 'ie-standard', 'high');
	return d ? [d] : [];
}

/**
 * Belarus since 2004: the region is the last digit (1–8). Cars 1234 AB-7, electric cars
 * E123 AB-7, trucks and buses AB 1234-7 (electric AB E123-7), trailers A1234 B-7; letters
 * only those alike in Cyrillic and Latin.
 */
function detectBelarusian(n: string): Detection[] {
	const L = '[ABEIKMHOPCTX]';
	const ev = new RegExp(`^(?:E\\d{3}${L}{2}|${L}{2}E\\d{3})([1-8])$`).exec(n);
	const std = new RegExp(`^(?:\\d{4}${L}{2}|${L}{2}\\d{4}|${L}\\d{4}${L})([1-8])$`).exec(n);
	const m = ev ?? std;
	if (!m) return [];
	const d = region('by', m[1], ev ? 'by-ev' : 'by-standard', 'high');
	return d ? [d] : [];
}

/**
 * Albania: 1993–2011 plates with the district code (TR 1234 A), still on the road; plates
 * since 2011 (AB 123 CD) have no region and go to the nationwide subcollection. Every such
 * plate is also a Slovak one (district or 2023 series), so this reading is fallback-only
 * (FALLBACK_ONLY): offered only when nothing else fits, otherwise picked by hand.
 */
function detectAlbanian(n: string): Detection[] {
	const old = /^([A-Z]{2})\d{4}[A-Z]$/.exec(n);
	if (old) {
		const d = region('al', old[1], 'al-district', 'high');
		return d ? [d] : [];
	}
	return /^[A-Z]{2}\d{3}[A-Z]{2}$/.test(n) ? [nationwide('al', 'al-2011', 'low')] : [];
}

/**
 * Moldova: 1992–2015 plates with the district code (1–2 letters) + 2 series letters + up to
 * 3 digits (C AB 123, BL AB 123), still on the road; plates since March 2015 (ABC 123) have
 * no region and go to the nationwide subcollection. "CAB 123" fits both (C is Chișinău).
 */
function detectMoldovan(n: string): Detection[] {
	const out: Detection[] = [];
	const old = /^([A-Z]{1,2})[A-Z]{2}\d{1,3}$/.exec(n);
	if (old) {
		const d = region('md', old[1], 'md-district', 'high');
		if (d) out.push(d);
	}
	if (/^[A-Z]{3}\d{1,3}$/.test(n)) out.push(nationwide('md', 'md-2015', 'medium'));
	return out;
}

/**
 * Italy: provincial plates until 1994, province code (Rome wrote ROMA) + up to 6 characters
 * with at most one letter (MI 123456, Roma X74306, MI 98A365), still on the road. Plates since
 * 1994 (AB 123 CD) have no province: nationwide, fallback-only like Albania's.
 */
function detectItalian(n: string): Detection[] {
	const m = /^(ROMA|[A-Z]{2})([0-9A-Z]{1,6})$/.exec(n);
	if (m && /\d/.test(m[2]) && m[2].replace(/\d/g, '').length <= 1) {
		const d = region('it', m[1] === 'ROMA' ? 'RM' : m[1], 'it-province', 'high');
		if (d) return [d];
	}
	return /^[A-Z]{2}\d{3}[A-Z]{2}$/.test(n) ? [nationwide('it', 'it-1994', 'low')] : [];
}

/**
 * Spain: provincial plates until September 2000, province code + 4 digits + 1–2 letters
 * (M-1234-AB; before 1971 code + up to 6 digits, M-123456), still on the road. Plates since
 * 2000 (1234 BCD, consonants only) have no province and go to the nationwide subcollection.
 */
function detectSpanish(n: string): Detection[] {
	if (/^\d{4}[BCDFGHJKLMNPRSTVWXYZ]{3}$/.test(n)) return [nationwide('es', 'es-2000', 'high')];
	const m = /^([A-Z]{1,2})(?:\d{4}[A-Z]{1,2}|[1-9]\d{0,5})$/.exec(n);
	if (!m) return [];
	const d = region('es', m[1], 'es-province', 'high');
	return d ? [d] : [];
}

/**
 * Turkey: province number 01–81 + 1 letter and 4–5 digits, 2 letters and 3–4 digits, or 3
 * letters and 2–3 digits (34 A 1234, 06 AB 123, 34 ABC 123); never Q, W, X.
 */
function detectTurkish(n: string): Detection[] {
	const m = /^(\d{2})(?:[A-PR-VYZ]\d{4,5}|[A-PR-VYZ]{2}\d{3,4}|[A-PR-VYZ]{3}\d{2,3})$/.exec(n);
	if (!m) return [];
	const d = region('tr', m[1], 'tr-standard', 'high');
	return d ? [d] : [];
}

/**
 * Great Britain since September 2001: memory tag (2 letters) + age identifier (02–29 for
 * March, 51–79 for September) + 3 letters, never I or Q.
 */
function detectBritish(n: string): Detection[] {
	const m = /^([A-Z]{2})(0[2-9]|[12]\d|5[1-9]|[67]\d)[A-HJ-PR-Z]{3}$/.exec(n);
	if (!m) return [];
	const d = region('gb', m[1], 'gb-standard', 'high');
	return d ? [d] : [];
}

export function detectionKey(d: Detection): string {
	return d.type === 'region' ? `${d.collectionId}:${d.regionCode}` : `${d.collectionId}:*${d.format}`;
}

/**
 * Detects country and region from a plate as typed. Returns candidates
 * ordered best-first (by confidence; regional before nationwide on a tie);
 * an empty array means the plate was not recognised. When candidates span
 * several countries, see orderByCountry(). Fallback-only formats (shapes shared by many
 * countries, e.g. Albania's AB 123 CD) are kept only when nothing else matches.
 */
export function detectPlate(raw: string): Detection[] {
	const n = normalizePlate(raw);
	if (n.length < 5) return [];

	const seen = new Set<string>();
	const all = [...detectSlovak(n), ...detectCzech(n), ...detectAustrian(n, raw), ...detectPolish(n), ...detectGerman(n, raw), ...detectUkrainian(n), ...detectFrench(n), ...detectBulgarian(n), ...detectRomanian(n), ...detectSlovenian(n), ...detectSerbian(n), ...detectGreek(n), ...detectKosovar(n), ...detectSwiss(n), ...detectCroatian(n), ...detectMontenegrin(n), ...detectMacedonian(n), ...detectIrish(n), ...detectBelarusian(n), ...detectAlbanian(n), ...detectMoldovan(n), ...detectItalian(n), ...detectSpanish(n), ...detectTurkish(n), ...detectBritish(n)]
		.filter((d) => {
			const key = detectionKey(d);
			if (seen.has(key)) return false;
			seen.add(key);
			return true;
		})
		.sort((a, b) => {
			const byConfidence = confidenceRank[a.confidence] - confidenceRank[b.confidence];
			if (byConfidence !== 0) return byConfidence;
			return a.type === b.type ? 0 : a.type === 'region' ? -1 : 1;
		});
	const fallback = (d: Detection) => FALLBACK_ONLY.has(d.format);
	return all.some((d) => !fallback(d)) ? all.filter((d) => !fallback(d)) : all;
}

/** Formats whose shape many countries share: offered only when nothing else matches. */
const FALLBACK_ONLY = new Set<PlateFormat>(['al-2011', 'it-1994']);

/**
 * When the candidates belong to more than one country: regional plates of every country
 * first, then the nationwide ones (personalised, electric…); within each group the
 * preferred countries first (in the given order: GPS country, then last used), keeping
 * the existing order otherwise. With a single country nothing changes.
 */
export function orderByCountry<T extends { collectionId: string; type?: Detection['type'] }>(
	candidates: T[],
	preferred: (string | null | undefined)[]
): T[] {
	const countries = new Set(candidates.map((c) => countryOf(c.collectionId)));
	if (countries.size <= 1) return candidates;
	const ranking = [...new Set(preferred.filter((p): p is string => !!p))];
	const rank = (c: T) => {
		const i = ranking.indexOf(countryOf(c.collectionId) ?? '');
		return i === -1 ? ranking.length : i;
	};
	const nationwideLast = (c: T) => (c.type === 'nationwide' ? 1 : 0);
	return candidates
		.map((c, i) => ({ c, i }))
		.sort((a, b) => nationwideLast(a.c) - nationwideLast(b.c) || rank(a.c) - rank(b.c) || a.i - b.i)
		.map(({ c }) => c);
}

/** True when the candidates belong to more than one country. */
export function spansCountries(candidates: { collectionId: string }[]): boolean {
	return new Set(candidates.map((c) => countryOf(c.collectionId))).size > 1;
}
