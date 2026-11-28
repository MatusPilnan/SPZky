import type { Region } from './types';

// Moldovan district codes of the 1992–2015 plates. Checked 2026-11-28.
//
// Plates since 1 March 2015 ("ABC 123") show no region; they go to the nationwide
// subcollection (md-2015). The older plates, district code + 2 letters + 3 digits
// ("C AB 123", "BL AB 123"; written without spaces since November 2011), are still valid and
// very common, so their codes are this collection (owner's decision 2026-11-28).
// Chișinău has two codes, C and K (K since 2009).
//
// Sources:
// - https://en.wikipedia.org/wiki/Vehicle_registration_plates_of_Moldova (codes with the
//   years of short-lived ones; Transnistrian codes "rarely issued", DB regularly)
// - https://openvan.camp/en/license-plates/moldova (same codes; old plates "still valid and
//   very common"; current format since 1 March 2015)
// No Romanian-language list was reachable online.
// What's out: codes that ended by 2003 and would only be on cars 23+ years old: CG, CN, CO,
// VL (districts until 1999), CU, LP, TG (counties 1999–2003); diplomatic and state series.
// Transnistrian codes (CC, GR, RB, SL, TS) are in: Moldova issued them, rarely.
// Map: 35 districts and municipalities + Gagauzia + Transnistria (UNHCR/OCHA via
// geoBoundaries, CC BY 3.0 IGO); the five Transnistrian codes share its area.
// Plausibility: 32 districts + Chișinău (2 codes), Bălți, Bender, Gagauzia, and the
// Transnistrian districts and Tiraspol (5) → 42.
const TABLE: [code: string, name: string, area: string][] = [
	['AN', 'Anenii Noi', 'Anenii Noi'],
	['BE', 'Bender', 'Bender'],
	['BL', 'Bălți', 'Balti'],
	['BR', 'Briceni', 'Briceni'],
	['BS', 'Basarabeasca', 'Basarabeasca'],
	['C', 'Chișinău', 'Chisinau'],
	['CC', 'Camenca', 'Transnistria'],
	['CH', 'Cahul', 'Cahul'],
	['CL', 'Călărași', 'Calarasi'],
	['CM', 'Cimișlia', 'Cimislia'],
	['CR', 'Criuleni', 'Criuleni'],
	['CS', 'Căușeni', 'Causeni'],
	['CT', 'Cantemir', 'Cantemir'],
	['DB', 'Dubăsari', 'Dubasari'],
	['DN', 'Dondușeni', 'Donduseni'],
	['DR', 'Drochia', 'Drochia'],
	['ED', 'Edineț', 'Edinet'],
	['FL', 'Fălești', 'Falesti'],
	['FR', 'Florești', 'Floresti'],
	['GE', 'Gagauzia', 'Gagauzia'],
	['GL', 'Glodeni', 'Glodeni'],
	['GR', 'Grigoriopol', 'Transnistria'],
	['HN', 'Hîncești', 'Hincesti'],
	['IL', 'Ialoveni', 'Ialoveni'],
	['K', 'Chișinău (since 2009)', 'Chisinau'],
	['LV', 'Leova', 'Leova'],
	['NS', 'Nisporeni', 'Nisporeni'],
	['OC', 'Ocnița', 'Ocnita'],
	['OR', 'Orhei', 'Orhei'],
	['RB', 'Rîbnița', 'Transnistria'],
	['RS', 'Rîșcani', 'Riscani'],
	['RZ', 'Rezina', 'Rezina'],
	['SD', 'Șoldănești', 'Soldanesti'],
	['SG', 'Sîngerei', 'Singerei'],
	['SL', 'Slobozia', 'Transnistria'],
	['SR', 'Soroca', 'Soroca'],
	['ST', 'Strășeni', 'Straseni'],
	['SV', 'Ștefan Vodă', 'Stefan Voda'],
	['TL', 'Telenești', 'Telenesti'],
	['TR', 'Taraclia', 'Taraclia'],
	['TS', 'Tiraspol', 'Transnistria'],
	['UN', 'Ungheni', 'Ungheni']
];

export const mdRegions: Region[] = TABLE.map(([code, name, area]) => (area === name ? { code, name } : { code, name, area }));
