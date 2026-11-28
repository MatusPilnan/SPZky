// Supported countries in Natural Earth (world-atlas): ISO 3166-1 numeric code, or the name
// where Natural Earth has no numeric code (Kosovo). Used by build-borders.mjs (GPS country
// lookup) and build-continents.mjs (continent maps on Home). Add a country here when it
// gets a collection.
export const COUNTRIES = {
	SK: '703',
	CZ: '203',
	AT: '040',
	PL: '616',
	DE: '276',
	UA: '804',
	FR: '250',
	BG: '100',
	RO: '642',
	SI: '705',
	RS: '688',
	GR: '300',
	XK: 'Kosovo',
	CH: '756',
	HR: '191',
	ME: '499',
	MK: '807',
	IE: '372',
	BY: '112',
	AL: '008',
	MD: '498',
	IT: '380',
	ES: '724',
	TR: '792',
	GB: '826'
};

/**
 * Countries where **no plate on the road shows a region**: the current system has no region
 * code and older regional plates are no longer valid. Shown on the continent maps as their
 * own category (owner's request 2026-11-28). Checked 2026-11-28 against the English
 * Wikipedia articles "Vehicle registration plates of <country>" and the plate sites
 * openvan.camp and europlates.eu:
 * - HU: no region since 1990; the 1958–1990 plates (vehicle type, not region) were allowed
 *   until 1995 (Daily News Hungary). NL, BE, LU, PT, MT, CY: never regional.
 * - DK: only the 1950–1958 one-letter plates were regional; none are left in ordinary use.
 *   SE: regional letters ended with the 1973 re-registration of all vehicles.
 * - EE, LV, LT: no region since independence; Soviet-era plates are no longer valid.
 * - BA: no region since 1998; Yugoslav plates expired.
 * - LI, MC, SM, AD: one plate series for the whole country.
 * Left out on purpose, because regional plates are still valid there: ES and IT (provincial
 * plates before 2000/1994), AL (district codes until 2011), MD (district codes until 2015),
 * NO (letters tied to the first registration office), FI (Åland's ÅL plates). IS left out:
 * whether the pre-1989 regional plates are gone could not be confirmed.
 */
export const NATIONWIDE_ONLY = {
	HU: '348',
	NL: '528',
	BE: '056',
	LU: '442',
	PT: '620',
	MT: '470',
	CY: '196',
	DK: '208',
	SE: '752',
	EE: '233',
	LV: '428',
	LT: '440',
	BA: '070',
	LI: '438',
	MC: '492',
	SM: '674',
	AD: '020'
};

function codeOf(feature, table) {
	for (const [code, id] of Object.entries(table)) {
		if (/^\d+$/.test(id) ? String(feature.id).padStart(3, '0') === id : feature.properties?.name === id) return code;
	}
	return null;
}

/** The supported country (our code) of a world-atlas feature, or null. */
export function countryOfFeature(feature) {
	return codeOf(feature, COUNTRIES);
}

/** The country of a world-atlas feature if its plates never show a region, or null. */
export function nationwideOnlyOfFeature(feature) {
	return codeOf(feature, NATIONWIDE_ONLY);
}
