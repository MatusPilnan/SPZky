import type { Region } from './types';

// Albanian district codes of the 1993–2011 plates. Checked 2026-11-28.
//
// Plates since 16 February 2011 ("AB 123 CD") show no region; they go to the nationwide
// subcollection (al-2011). The plates of 1993–2011, district code + 4 digits + a letter
// ("TR 1234 A"; smaller font from 2002), are still valid and on the road, so their codes
// are this collection (owner's decision 2026-11-28: older regional plates as the main
// collection where current plates have no region).
//
// Sources:
// - https://en.wikipedia.org/wiki/Vehicle_registration_plates_of_Albania (36 codes; "the old
//   1993 format is still valid"; 2011 format without regional abbreviations)
// - https://openvan.camp/en/license-plates/albania (same 36 codes; no longer issued, "still
//   on the road")
// No Albanian-language list was reachable online.
// What's out: diplomatic (CD, and TR + digits for the diplomatic service, a different shape
// from district plates), police (MB), army (MM), temporary (PRK), test (PROV), and series
// with Z (government).
// Map: the 36 districts (geoBoundaries ADM2, CC BY 2.5; one Korçë shape is labelled
// "Kuçovë" in the source and is renamed by location).
// Plausibility: 36 districts (rrethe, abolished as administrative units in 2015), one code
// each → 36.
const TABLE: [code: string, name: string][] = [
	['BC', 'Tropojë'],
	['BR', 'Berat'],
	['BZ', 'Bulqizë'],
	['DI', 'Dibër'],
	['DL', 'Delvinë'],
	['DR', 'Durrës'],
	['DV', 'Devoll'],
	['EL', 'Elbasan'],
	['ER', 'Kolonjë'],
	['FR', 'Fier'],
	['GJ', 'Gjirokastër'],
	['GR', 'Gramsh'],
	['HS', 'Has'],
	['KJ', 'Kavajë'],
	['KO', 'Korçë'],
	['KR', 'Krujë'],
	['KU', 'Kukës'],
	['KV', 'Kuçovë'],
	['LA', 'Kurbin'],
	['LB', 'Librazhd'],
	['LE', 'Lezhë'],
	['LU', 'Lushnjë'],
	['MA', 'Malësi e Madhe'],
	['MK', 'Mallakastër'],
	['MR', 'Mirditë'],
	['MT', 'Mat'],
	['PE', 'Peqin'],
	['PG', 'Pogradec'],
	['PR', 'Përmet'],
	['PU', 'Pukë'],
	['SH', 'Shkodër'],
	['SK', 'Skrapar'],
	['SR', 'Sarandë'],
	['TP', 'Tepelenë'],
	['TR', 'Tiranë'],
	['VL', 'Vlorë']
];

export const alRegions: Region[] = TABLE.map(([code, name]) => ({ code, name }));
