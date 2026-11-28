import type { Region } from './types';

// Countries whose plates never show a region (bonus collection "no-region", owner's choice
// 2026-11-28): each country counts once. The list and its sources are NATIONWIDE_ONLY in
// scripts/countries.mjs (also the dotted countries on the continent map); data.test.ts
// checks both lists match.
//
// Codes are the international codes on the plates' EU band (or oval sticker), names in the
// country's own language, like the region names of other collections. There's no plate
// detection: the country is picked by hand (manual choice when adding, or quick entry).
// Possible later (docs/PLAN.md): a collection per country with nationwide plate types.
export const NO_REGION_COUNTRIES: [code: string, iso: string, name: string][] = [
	['AND', 'AD', 'Andorra'],
	['B', 'BE', 'België / Belgique'],
	['BIH', 'BA', 'Bosna i Hercegovina'],
	['CY', 'CY', 'Κύπρος / Kıbrıs'],
	['DK', 'DK', 'Danmark'],
	['EST', 'EE', 'Eesti'],
	['FL', 'LI', 'Liechtenstein'],
	['H', 'HU', 'Magyarország'],
	['L', 'LU', 'Lëtzebuerg'],
	['LT', 'LT', 'Lietuva'],
	['LV', 'LV', 'Latvija'],
	['M', 'MT', 'Malta'],
	['MC', 'MC', 'Monaco'],
	['NL', 'NL', 'Nederland'],
	['P', 'PT', 'Portugal'],
	['RSM', 'SM', 'San Marino'],
	['S', 'SE', 'Sverige']
];

export const noRegionRegions: Region[] = NO_REGION_COUNTRIES.map(([code, , name]) => ({ code, name }));
