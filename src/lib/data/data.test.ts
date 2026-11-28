import { describe, expect, it } from 'vitest';
import { collections, examplePlate } from '../collections';
import { detectPlate } from '../plates/detect';
import { czNumericToLetter } from './cz';
import { NO_REGION_COUNTRIES } from './no-region';
import { en, sk } from '../i18n/messages';

describe('example plates', () => {
	// The example on each collection's page must be a plate the app itself reads as that
	// collection's region, and the highlighted part must be exactly that region code.
	const withExample = collections.filter((c) => c.example);
	it.each(withExample.map((c) => [c.id, c] as const))('%s example is detected with its marked code', (_, c) => {
		const { text, mark } = examplePlate(c)!;
		const code = text.slice(mark[0], mark[1]);
		expect(c.regions.some((r) => r.code === code)).toBe(true);
		expect(detectPlate(text)).toContainEqual(
			expect.objectContaining({ type: 'region', collectionId: c.id, regionCode: code })
		);
	});

	it('only the countries-without-regions collection has no example (its code is not on the plate)', () => {
		expect(collections.filter((c) => !c.example).map((c) => c.id)).toEqual(['no-region']);
	});
});

describe('countries without regional codes', () => {
	it('match the dotted countries of the continent map (NATIONWIDE_ONLY)', async () => {
		// A plain-JS build script: loaded by path so the type checker leaves it alone.
		const script = '../../../scripts/countries.mjs';
		const { NATIONWIDE_ONLY } = (await import(/* @vite-ignore */ script)) as { NATIONWIDE_ONLY: Record<string, string> };
		expect(NO_REGION_COUNTRIES.map(([, iso]) => iso).sort()).toEqual(Object.keys(NATIONWIDE_ONLY).sort());
	});

	it('none of them has a collection of its own', () => {
		const tracked = new Set(collections.map((c) => c.country));
		expect(NO_REGION_COUNTRIES.filter(([, iso]) => tracked.has(iso as never))).toEqual([]);
	});
});

describe('collection data', () => {
	it.each(collections.map((c) => [c.id, c] as const))('%s has unique, well-formed codes', (_, c) => {
		const codes = c.regions.map((r) => r.code);
		expect(new Set(codes).size).toBe(codes.length);
		for (const r of c.regions) {
			// Letters (incl. German umlauts, Serbian Č Ć Š Ž Đ) or French department numbers ("75", "2A", "974").
			// \d{2} also Kosovo; single digits: Belarus.
			expect(r.code).toMatch(/^([A-ZÄÖÜČĆŠŽĐ]{1,3}|\d{1,2}|2[AB]|97\d)$/);
			expect(r.name.trim()).not.toBe('');
		}
	});

	it('explains every rare code in both languages', () => {
		const rare = collections.flatMap((c) => c.regions.filter((r) => r.rare).map((r) => `${c.id}:${r.code}:${r.rare}`));
		expect(rare.sort()).toEqual(
			[
				'cz-vintage:BI:trucks-only',
				'cz-vintage:GT:gottwaldov',
				'cz-vintage:GV:gottwaldov',
				'pl:NOG:olecko-goldap',
				...['ĐA', 'GL', 'KM', 'PE', 'PR', 'PZ', 'UR'].map((c) => `rs:${c}:kosovo`)
			].sort()
		);
		for (const entry of rare) {
			const reason = entry.split(':')[2] as `rare.${string}`;
			expect((en as Record<string, unknown>)[`rare.${reason}`]).toBeTruthy();
			expect((sk as Record<string, unknown>)[`rare.${reason}`]).toBeTruthy();
		}
	});

	it('has the expected sizes', () => {
		const size = Object.fromEntries(collections.map((c) => [c.id, c.regions.length]));
		expect(size).toEqual({ sk: 74, cz: 14, 'cz-vintage': 96, at: 106, 'at-vintage': 11, pl: 441, 'pl-vintage': 165, de: 714, ua: 107, 'ua-vintage': 105, fr: 101, bg: 30, ro: 42, si: 11, rs: 81, gr: 156, xk: 7, ch: 26, hr: 34, me: 25, mk: 34, ie: 30, by: 8, al: 36, md: 42, it: 103, es: 55, tr: 81, gb: 433, 'no-region': 17 });
	});

	it('Greece: current series only, ΚΟΗ/ΚΟΚ in Thessaloniki, no non-regional series', () => {
		const gr = collections.find((c) => c.id === 'gr')!.regions;
		const nameOf = (code: string) => gr.find((r) => r.code === code)?.name;
		expect(nameOf('KO')).toBe('Rhodope');
		expect(nameOf('KOH')).toBe('Thessaloniki');
		expect(nameOf('KOK')).toBe('Thessaloniki');
		for (const code of ['IA', 'NX', 'TA']) expect(nameOf(code)).toBeUndefined();
		// ΙΟ is an Athens series; historic plates are ΙΟ + 5 digits and don't match the format.
		expect(nameOf('IO')).toBe('Athens');
		// Only Greek letters that look Latin.
		for (const r of gr) expect(r.code).toMatch(/^[ABEZHIKMNOPTYX]{2,3}$/);
		expect(new Set(gr.map((r) => r.area)).size).toBe(13);
	});

	it('Serbia: 81 areas, the 7 Kosovo codes marked rare and without map area', () => {
		const rs = collections.find((c) => c.id === 'rs')!.regions;
		const rare = rs.filter((r) => r.rare).map((r) => r.code).sort();
		expect(rare).toEqual(['GL', 'KM', 'PE', 'PR', 'PZ', 'UR', 'ĐA']);
		for (const r of rs) if (!r.rare) expect(r.areas?.length).toBeGreaterThan(0);
		// Diacritics matter: Bečej and Bogatić are different codes.
		expect(rs.find((r) => r.code === 'BČ')?.name).toBe('Bečej');
		expect(rs.find((r) => r.code === 'BĆ')?.name).toBe('Bogatić');
	});

	it('France: 101 departments, Corsica as 2A/2B, no 20', () => {
		const fr = collections.find((c) => c.id === 'fr')!.regions.map((r) => r.code);
		expect(fr).toContain('2A');
		expect(fr).toContain('2B');
		expect(fr).not.toContain('20');
		expect(fr).not.toContain('975');
		expect(fr.filter((c) => c.startsWith('97'))).toEqual(['971', '972', '973', '974', '976']);
	});

	it('Ukraine: four codes per region (KK only for Kyiv), no online/national series', () => {
		const ua = collections.find((c) => c.id === 'ua')!.regions;
		const byName = new Map<string, string[]>();
		for (const r of ua) byName.set(r.name, [...(byName.get(r.name) ?? []), r.code]);
		expect(byName.size).toBe(27);
		expect(byName.get('Kyiv')!.sort()).toEqual(['AA', 'KA', 'KK', 'TT']);
		expect(byName.get('AR Krym')!.sort()).toEqual(['AK', 'MK', 'TK']);
		for (const [name, codes] of byName) if (name !== 'AR Krym') expect(codes).toHaveLength(4);
		for (const code of ['DI', 'PD', 'ED', 'DC', 'II', 'BP']) expect(ua.map((r) => r.code)).not.toContain(code);
		// Only the 12 Latin-looking Cyrillic letters.
		for (const r of ua) expect(r.code).toMatch(/^[ABCEHIKMOPTX]{2}$/);
	});

	it('Germany: district codes incl. reintroduced ones, no authority series', () => {
		const de = collections.find((c) => c.id === 'de')!.regions.map((r) => r.code);
		for (const code of ['BD', 'BP', 'BW', 'THW', 'X', 'Y', 'BBL', 'NRW', 'LSA']) expect(de).not.toContain(code);
		// Current, reintroduced, with umlauts, shared by city and district.
		for (const code of ['B', 'M', 'HH', 'MTL', 'HGW', 'ANK', 'MÜ', 'MU', 'BÜS', 'A']) expect(de).toContain(code);
	});

	it('Poland: no never-used codes, secondary codes kept, every voivodeship letter valid', () => {
		const pl = collections.find((c) => c.id === 'pl')!.regions;
		const codes = pl.map((r) => r.code);
		// Marked "not in use" by pl.wikipedia, and STY (no such county).
		for (const code of ['BIB', 'SBN', 'CBC', 'KBA', 'PA', 'TKC', 'TKM', 'TKP', 'LVB', 'NOX', 'PX', 'WPX', 'RZR', 'ZZ', 'SWZ', 'DWW', 'VWW', 'STY']) {
			expect(codes).not.toContain(code);
		}
		for (const code of ['KK', 'JR', 'DX', 'VW', 'PY', 'MO', 'AE', 'WV', 'SRS', 'PKO', 'POZ', 'NOG']) expect(codes).toContain(code);
		expect(pl.filter((r) => r.name === 'Warszawa')).toHaveLength(16);
		expect(new Set(codes.map((c) => c[0]))).toEqual(new Set('DVCLFEKJWAORYBGXSITNPMZ'));
	});

	it('Poland before 2000: 49 voivodeships with 2–12 codes each', () => {
		const old = collections.find((c) => c.id === 'pl-vintage')!.regions;
		const byName = new Map<string, number>();
		for (const r of old) byName.set(r.name, (byName.get(r.name) ?? 0) + 1);
		expect(byName.size).toBe(49);
		expect(byName.get('Warszawa')).toBe(12);
		expect(byName.get('Katowice')).toBe(6);
	});

	it('Austria: regional codes only, merged districts kept, black plates separate', () => {
		const at = collections.find((c) => c.id === 'at')!.regions.map((r) => r.code);
		// Authority, diplomatic and consular series are not regional.
		for (const code of ['A', 'BB', 'BD', 'BG', 'BH', 'BP', 'FV', 'FW', 'JW', 'PT', 'ZW', 'WD', 'WK', 'GK', 'KK', 'LK', 'SK', 'TD', 'TK', 'VD']) {
			expect(at).not.toContain(code);
		}
		// Merged/dissolved districts: plates still on the road.
		for (const code of ['FB', 'FF', 'HB', 'JU', 'KF', 'MZ', 'RA', 'WU']) expect(at).toContain(code);
		// Black plates 1947–1989 are the bonus collection: states + Graz/Linz, not in the main list.
		for (const code of ['N', 'O', 'ST', 'T', 'V']) expect(at).not.toContain(code);
		const black = collections.find((c) => c.id === 'at-vintage')!.regions.map((r) => r.code);
		expect(black.sort()).toEqual(['B', 'G', 'K', 'L', 'N', 'O', 'S', 'ST', 'T', 'V', 'W']);
		// Bad Aussee was reinstated in 2025.
		expect(at).toContain('BA');
	});

	it('contains only Slovak codes that were actually issued (no reserved ones)', () => {
		const sk = collections.find((c) => c.id === 'sk')!.regions;
		const neverIssued = ['BD', 'BE', 'BI', 'BC', 'BK', 'KC', 'KI', 'LL', 'NI', 'NT', 'NC', 'PV', 'PS', 'TC', 'TE', 'TA', 'TB', 'ZI', 'ZL'];
		expect(sk.filter((r) => neverIssued.includes(r.code))).toEqual([]);
		// Only Bratislava ever used more than one code; every other district has exactly one.
		const codesOf = (name: string) => sk.filter((r) => r.name === name).map((r) => r.code);
		expect(codesOf('Bratislava')).toEqual(['BA', 'BL', 'BT']);
		const names = new Set(sk.map((r) => r.name));
		for (const name of names) if (name !== 'Bratislava') expect(codesOf(name)).toHaveLength(1);
	});

	it('maps CZ numeric codes 01–14 to letters', () => {
		expect(czNumericToLetter['01']).toBe('A');
		expect(czNumericToLetter['04']).toBe('E');
		expect(czNumericToLetter['14']).toBe('Z');
		expect(Object.keys(czNumericToLetter)).toHaveLength(14);
	});
});
