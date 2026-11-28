import type { NationwideFormat } from '../plates/detect';

export interface Region {
	/** Code as it appears on the plate, e.g. "BA" (SK), "A" (CZ). */
	code: string;
	/** Native name of the district/region the code belongs to. */
	name: string;
	/**
	 * Name of its area on the generated map, when it differs from `name` (e.g. Polish data
	 * names counties by their adjective without diacritics: "Boleslawiecki").
	 */
	area?: string;
	/** Several map areas, when a code belongs to more than one (e.g. German city + district). */
	areas?: string[];
	/**
	 * Valid but hardly seen any more: why (shown with a marker in the grid, explained in the
	 * code's detail sheet by the message `rare.<reason>`).
	 */
	rare?: RareReason;
}

/** Why a code is rare; each has a `rare.<reason>` message (sk + en). */
export type RareReason = 'gottwaldov' | 'trucks-only' | 'olecko-goldap' | 'kosovo';

export type CollectionId =
	| 'sk'
	| 'cz'
	| 'cz-vintage'
	| 'at'
	| 'at-vintage'
	| 'pl'
	| 'pl-vintage'
	| 'de'
	| 'ua'
	| 'ua-vintage'
	| 'fr'
	| 'bg'
	| 'ro'
	| 'si'
	| 'rs'
	| 'gr'
	| 'xk'
	| 'ch'
	| 'hr'
	| 'me'
	| 'mk'
	| 'ie'
	| 'by'
	| 'al'
	| 'md'
	| 'it'
	| 'es'
	| 'tr'
	| 'gb'
	| 'no-region';

/** ISO 3166-1 alpha-2 codes of the supported countries (XK = Kosovo, user-assigned code). */
export type CountryCode = 'SK' | 'CZ' | 'AT' | 'PL' | 'DE' | 'UA' | 'FR' | 'BG' | 'RO' | 'SI' | 'RS' | 'GR' | 'XK' | 'CH' | 'HR' | 'ME' | 'MK' | 'IE' | 'BY' | 'AL' | 'MD' | 'IT' | 'ES' | 'TR' | 'GB';

/** Collections that have a nationwide subcollection (plates without a region). */
export type NationwideCollectionId = 'sk' | 'cz' | 'bg' | 'al' | 'md' | 'it' | 'es';

export interface CollectionDef {
	id: CollectionId;
	/**
	 * ISO country code (GPS country, grouping); null for a collection that spans countries
	 * (the countries without regional codes).
	 */
	country: CountryCode | null;
	/** Code in the plate's EU band (international vehicle code: "SK", "CZ", "A"…). */
	bandCode: string;
	flag: string;
	/** Bonus collections (e.g. pre-2001 plates) are shown separately. */
	bonus: boolean;
	/**
	 * How the plates look: "eu" = blue EU band with the country code; "plain" = no band
	 * (plates from before the EU-style design, e.g. CZ before 2001: black on white);
	 * "black" = no band, white on black (e.g. Poland before 2000).
	 */
	plateStyle: 'eu' | 'plain' | 'black';
	regions: Region[];
	/**
	 * Plate types collected in the nationwide subcollection (not counted toward
	 * progress). Empty when the country has no plates without a region.
	 */
	nationwideTypes: NationwideFormat[];
	/**
	 * A short made-up example plate with the region part in brackets: "[BA]-123AB",
	 * "1[B]2 3456", "AB-123-CD [75]". Shown on the collection's page (`examplePlate`).
	 * Absent where the code isn't on the plate (countries without regional codes).
	 */
	example?: string;
	/**
	 * Year since which new plates show no region (e.g. Albania 2011): the codes are from the
	 * older plates still on the road; the country page says so.
	 */
	regionalUntil?: number;
}
