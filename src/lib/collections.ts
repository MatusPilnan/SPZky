import { atRegions, atVintageRegions } from './data/at';
import { bgRegions } from './data/bg';
import { czRegions } from './data/cz';
import { czVintageRegions } from './data/cz-vintage';
import { deRegions } from './data/de';
import { frRegions } from './data/fr';
import { plRegions } from './data/pl';
import { plVintageRegions } from './data/pl-vintage';
import { chRegions } from './data/ch';
import { grRegions } from './data/gr';
import { gbRegions } from './data/gb';
import { trRegions } from './data/tr';
import { esRegions } from './data/es';
import { itRegions } from './data/it';
import { mdRegions } from './data/md';
import { alRegions } from './data/al';
import { byRegions } from './data/by';
import { ieRegions } from './data/ie';
import { mkRegions } from './data/mk';
import { meRegions } from './data/me';
import { hrRegions } from './data/hr';
import { roRegions } from './data/ro';
import { rsRegions } from './data/rs';
import { xkRegions } from './data/xk';
import { siRegions } from './data/si';
import { uaRegions, uaVintageRegions } from './data/ua';
import { skRegions } from './data/sk';
import { noRegionRegions } from './data/no-region';
import type { CollectionDef, CollectionId, CountryCode, NationwideCollectionId, Region } from './data/types';
import type { NationwideFormat, PlateFormat } from './plates/detect';

export type { CollectionDef, CollectionId, CountryCode, NationwideCollectionId, Region };

export const collections: CollectionDef[] = [
	{
		id: 'sk',
		country: 'SK',
		bandCode: 'SK',
		flag: '🇸🇰',
		bonus: false,
		plateStyle: 'eu',
		regions: skRegions,
		nationwideTypes: ['sk-2023', 'ev', 'sk-personalized'],
		example: '[BA]-123AB'
	},
	{
		id: 'cz',
		country: 'CZ',
		bandCode: 'CZ',
		flag: '🇨🇿',
		bonus: false,
		plateStyle: 'eu',
		regions: czRegions,
		nationwideTypes: ['ev', 'cz-personalized'],
		example: '1[B]2 3456'
	},
	{
		id: 'cz-vintage',
		country: 'CZ',
		bandCode: 'CZ',
		flag: '🇨🇿',
		bonus: true,
		plateStyle: 'plain',
		regions: czVintageRegions,
		nationwideTypes: [],
		example: '[BN] 12-34'
	},
	{ id: 'at', country: 'AT', bandCode: 'A', flag: '🇦🇹', bonus: false, plateStyle: 'eu', regions: atRegions, nationwideTypes: [], example: '[W] 12345 A' },
	{
		id: 'at-vintage',
		country: 'AT',
		bandCode: 'A',
		flag: '🇦🇹',
		bonus: true,
		plateStyle: 'black',
		regions: atVintageRegions,
		nationwideTypes: [],
		example: '[W] 123.456'
	},
	// Swiss plates have no EU band.
	{ id: 'ch', country: 'CH', bandCode: 'CH', flag: '🇨🇭', bonus: false, plateStyle: 'plain', regions: chRegions, nationwideTypes: [], example: '[ZH] 123456' },
	{ id: 'de', country: 'DE', bandCode: 'D', flag: '🇩🇪', bonus: false, plateStyle: 'eu', regions: deRegions, nationwideTypes: [], example: '[M] AB 1234' },
	{ id: 'fr', country: 'FR', bandCode: 'F', flag: '🇫🇷', bonus: false, plateStyle: 'eu', regions: frRegions, nationwideTypes: [], example: 'AB-123-CD [75]' },
	{ id: 'bg', country: 'BG', bandCode: 'BG', flag: '🇧🇬', bonus: false, plateStyle: 'eu', regions: bgRegions, nationwideTypes: ['ev'], example: '[CA] 1234 AB' },
	{ id: 'ro', country: 'RO', bandCode: 'RO', flag: '🇷🇴', bonus: false, plateStyle: 'eu', regions: roRegions, nationwideTypes: [], example: '[CJ] 12 ABC' },
	{ id: 'si', country: 'SI', bandCode: 'SLO', flag: '🇸🇮', bonus: false, plateStyle: 'eu', regions: siRegions, nationwideTypes: [], example: '[LJ] AB-123' },
	{ id: 'hr', country: 'HR', bandCode: 'HR', flag: '🇭🇷', bonus: false, plateStyle: 'eu', regions: hrRegions, nationwideTypes: [], example: '[ZG] 123-AB' },
	{ id: 'me', country: 'ME', bandCode: 'MNE', flag: '🇲🇪', bonus: false, plateStyle: 'eu', regions: meRegions, nationwideTypes: [], example: '[PG] AB 123' },
	{ id: 'mk', country: 'MK', bandCode: 'NMK', flag: '🇲🇰', bonus: false, plateStyle: 'eu', regions: mkRegions, nationwideTypes: [], example: '[SK] 1234 AB' },
	{ id: 'ie', country: 'IE', bandCode: 'IRL', flag: '🇮🇪', bonus: false, plateStyle: 'eu', regions: ieRegions, nationwideTypes: [], example: '241-[D]-12345' },
	{ id: 'by', country: 'BY', bandCode: 'BY', flag: '🇧🇾', bonus: false, plateStyle: 'eu', regions: byRegions, nationwideTypes: [], example: '1234 AB-[7]' },
	{ id: 'al', country: 'AL', bandCode: 'AL', flag: '🇦🇱', bonus: false, plateStyle: 'eu', regions: alRegions, nationwideTypes: ['al-2011'], example: '[TR] 1234 A', regionalUntil: 2011 },
	{ id: 'md', country: 'MD', bandCode: 'MD', flag: '🇲🇩', bonus: false, plateStyle: 'eu', regions: mdRegions, nationwideTypes: ['md-2015'], example: '[BL] AB 123', regionalUntil: 2015 },
	{ id: 'it', country: 'IT', bandCode: 'I', flag: '🇮🇹', bonus: false, plateStyle: 'plain', regions: itRegions, nationwideTypes: ['it-1994'], example: '[MI] 98A365', regionalUntil: 1994 },
	{ id: 'es', country: 'ES', bandCode: 'E', flag: '🇪🇸', bonus: false, plateStyle: 'plain', regions: esRegions, nationwideTypes: ['es-2000'], example: '[M]-1234-AB', regionalUntil: 2000 },
	{ id: 'tr', country: 'TR', bandCode: 'TR', flag: '🇹🇷', bonus: false, plateStyle: 'eu', regions: trRegions, nationwideTypes: [], example: '[34] ABC 123' },
	{ id: 'gb', country: 'GB', bandCode: 'UK', flag: '🇬🇧', bonus: false, plateStyle: 'eu', regions: gbRegions, nationwideTypes: [], example: '[AB]51 CDE' },
	{ id: 'gr', country: 'GR', bandCode: 'GR', flag: '🇬🇷', bonus: false, plateStyle: 'eu', regions: grRegions, nationwideTypes: [], example: '[NA]B-1234' },
	{ id: 'rs', country: 'RS', bandCode: 'SRB', flag: '🇷🇸', bonus: false, plateStyle: 'eu', regions: rsRegions, nationwideTypes: [], example: '[NS] 123-AB' },
	{ id: 'xk', country: 'XK', bandCode: 'RKS', flag: '🇽🇰', bonus: false, plateStyle: 'eu', regions: xkRegions, nationwideTypes: [], example: '[01] 234-AB' },
	{ id: 'ua', country: 'UA', bandCode: 'UA', flag: '🇺🇦', bonus: false, plateStyle: 'eu', regions: uaRegions, nationwideTypes: [], example: '[AA] 1234 BB' },
	{
		id: 'ua-vintage',
		country: 'UA',
		bandCode: 'UA',
		flag: '🇺🇦',
		bonus: true,
		plateStyle: 'plain',
		regions: uaVintageRegions,
		nationwideTypes: [],
		example: '123-45 [KI]'
	},
	{ id: 'pl', country: 'PL', bandCode: 'PL', flag: '🇵🇱', bonus: false, plateStyle: 'eu', regions: plRegions, nationwideTypes: [], example: '[KR] 12345' },
	{
		id: 'pl-vintage',
		country: 'PL',
		bandCode: 'PL',
		flag: '🇵🇱',
		bonus: true,
		plateStyle: 'black',
		regions: plVintageRegions,
		nationwideTypes: [],
		example: '[KR]A 1234'
	},
	// Countries without regional codes: each country counts once, picked by hand.
	{
		id: 'no-region',
		country: null,
		bandCode: 'EU',
		flag: '🌍',
		bonus: true,
		plateStyle: 'plain',
		regions: noRegionRegions,
		nationwideTypes: []
	}
];

/**
 * A collection's example plate: its text and which characters are the region part; null
 * when the collection has none (countries without regional codes).
 */
export function examplePlate(collection: CollectionDef): { text: string; mark: [number, number] } | null {
	const example = collection.example;
	if (!example) return null;
	const open = example.indexOf('[');
	const close = example.indexOf(']');
	return {
		text: example.replace('[', '').replace(']', ''),
		mark: [open, close - 1]
	};
}

/** Plate looks like the old black plates (white on black, no band). */
export function isDarkPlate(collectionId: string, type: PlateFormat | null | undefined): boolean {
	return byId.get(collectionId)?.plateStyle === 'black' || type === 'at-black';
}

/** Plate without the EU band (old systems, Switzerland). */
export function isBandless(collectionId: string, type: PlateFormat | null | undefined): boolean {
	return byId.get(collectionId)?.plateStyle !== 'eu' || type === 'at-black';
}

const byId = new Map(collections.map((c) => [c.id as string, c]));
const regionIndex = new Map(
	collections.map((c) => [c.id as string, new Map(c.regions.map((r) => [r.code, r]))])
);

export function getCollection(id: string): CollectionDef | undefined {
	return byId.get(id);
}

export function getRegion(collectionId: string, code: string | null | undefined): Region | undefined {
	return code ? regionIndex.get(collectionId)?.get(code) : undefined;
}

export function isCollectionId(id: string): id is CollectionId {
	return byId.has(id);
}

/** Country of a collection ("cz-vintage" → "CZ"); undefined for one spanning countries. */
export function countryOf(collectionId: string): CountryCode | undefined {
	return byId.get(collectionId)?.country ?? undefined;
}

/** The main (non-bonus) collection of a country; nationwide plates belong there. */
export function mainCollectionOf(country: string): CollectionDef | undefined {
	return collections.find((c) => c.country === country && !c.bonus);
}

export function isNationwideType(collectionId: string, type: string | null | undefined): type is NationwideFormat {
	return !!type && (byId.get(collectionId)?.nationwideTypes as string[] | undefined)?.includes(type) === true;
}

/** Plate types worth highlighting, with the kind of highlight. */
export function highlightOf(type: PlateFormat | null | undefined): 'ev' | 'special' | null {
	switch (type) {
		case 'ev':
		case 'de-ev':
		case 'by-ev':
			return 'ev';
		case 'de-historic':
		case 'sk-personalized':
		case 'cz-personalized':
		case 'sk-district-special':
		case 'cz-historic':
		case 'at-personalized':
		case 'at-black':
			return 'special';
		default:
			return null;
	}
}
