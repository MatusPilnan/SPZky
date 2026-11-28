import type { Region } from './types';

// Irish county/city index marks. Checked 2026-11-28.
//
// Format since 1987: year + index mark + serial number of up to six digits ("12-D-12345";
// since 2013 the year has a third digit for the half-year: "241-D-12345"). A registration
// number stays with the vehicle for life, so plates of every year since 1987 are on the road.
// On 1 January 2014 (S.I. 243/2014) Tipperary's TN/TS became T, and Limerick (L city, LK
// county) and Waterford (W city, WD county) got one mark each, L and W. The old marks stay
// on vehicles registered 1987–2013, so they are collected too: they're common.
//
// Sources:
// - https://www.revenue.ie/en/vrt/documents/vrt/registration-number-format.pdf (Revenue:
//   index marks per registration district, the 2014 marks)
// - https://www.irishstatutebook.ie/2014/en/si/0243.html (S.I. 243/2014, the 2014 change)
// - https://en.wikipedia.org/wiki/Vehicle_registration_plates_of_the_Republic_of_Ireland
//   (26 current marks; LK, TN, TS, WD used 1987–2013)
// What's out: ZZ (temporary, non-residents), ZV (vehicles over 30 years, nationwide),
// diplomatic, and pre-1987 plates (letters + number, e.g. "ZV 123"; rare, mostly at shows).
// Detection checks the era: TN, TS, LK, WD only on 1987–2013 plates, T only from 2014.
// Map: counties in their pre-2014 shape (Natural Earth, public domain), so LK/L, WD/W and
// TN/TS each have their own area; L, W and T cover both halves.
// Plausibility: 26 counties; Dublin, Cork and Galway one mark each (city + county) → 26
// marks, + LK, TN, TS, WD → 30.
const TABLE: [code: string, name: string, areas?: string][] = [
	['C', 'Cork'],
	['CE', 'Clare'],
	['CN', 'Cavan'],
	['CW', 'Carlow'],
	['D', 'Dublin'],
	['DL', 'Donegal'],
	['G', 'Galway'],
	['KE', 'Kildare'],
	['KK', 'Kilkenny'],
	['KY', 'Kerry'],
	['L', 'Limerick', 'Limerick City|Limerick County'],
	['LD', 'Longford'],
	['LH', 'Louth'],
	['LK', 'Limerick County (1987–2013)', 'Limerick County'],
	['LM', 'Leitrim'],
	['LS', 'Laois'],
	['MH', 'Meath'],
	['MN', 'Monaghan'],
	['MO', 'Mayo'],
	['OY', 'Offaly'],
	['RN', 'Roscommon'],
	['SO', 'Sligo'],
	['T', 'Tipperary', 'North Tipperary|South Tipperary'],
	['TN', 'North Tipperary (1987–2013)', 'North Tipperary'],
	['TS', 'South Tipperary (1987–2013)', 'South Tipperary'],
	['W', 'Waterford', 'Waterford City|Waterford County'],
	['WD', 'Waterford County (1987–2013)', 'Waterford County'],
	['WH', 'Westmeath'],
	['WW', 'Wicklow'],
	['WX', 'Wexford']
];

export const ieRegions: Region[] = TABLE.map(([code, name, areas]) => {
	if (!areas) return { code, name };
	const list = areas.split('|');
	return list.length > 1 ? { code, name, areas: list } : { code, name, area: list[0] };
});

/** Index marks of 1987–2013 only, and the one only issued since 2014. */
export const IE_BEFORE_2014 = new Set(['LK', 'TN', 'TS', 'WD']);
export const IE_SINCE_2014 = new Set(['T']);
