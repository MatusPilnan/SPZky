import type { Region } from './types';

// Croatian registration area codes. Checked 2026-11-28.
//
// Format (since 1992, EU band since 2016): area code + 3–4 digits + 1–2 letters
// ("ZG 123-AB", "ST 1234-A"); the coat of arms sits between code and number. Serial letters
// never use Q, W, X, Y. Plates of earlier forms stay valid (Pravilnik NN 130/2017, art. 55),
// and the codes have been the same since 1992, so there is no bonus collection.
//
// Sources:
// - Pravilnik o registraciji i označavanju vozila, NN 130/2017
//   https://narodne-novine.nn.hr/clanci/sluzbeni/full/2017_12_130_2993.html (the 34 codes
//   with their towns and municipalities, number format, validity of older plates)
// - https://en.wikipedia.org/wiki/Vehicle_registration_plates_of_Croatia (same 34 codes;
//   KN, SI, SP, TK were Yugoslav-era codes never used on Croatian plates; PS (Slatina) was
//   replaced by SL in 2005)
// What's out: PS (not issued since 2005; whether any PS plates are still on the road is not
// documented, so it's left out like other retired codes); Yugoslav-era codes; police
// (numbers only), army (HV), diplomatic, export (RH), green and red special plates, PV/PP.
// Personalised plates (code + 4–7 letters/digits) keep the area code but are not detected
// automatically; pick the area by hand.
// Map: 21 counties (OpenStreetMap via geoBoundaries, ODbL). Areas are not counties, so each
// code belongs to the county of its towns: DA spans Bjelovar-Bilogora (Daruvar, Grubišno
// Polje) and Požega-Slavonia (Lipik, Pakrac); ZG covers the City of Zagreb and Zagreb County.
// Plausibility: 34 registration areas (police administration offices), 21 counties, every
// county with at least one code → 34.
const TABLE: [code: string, name: string, areas: string][] = [
	['BJ', 'Bjelovar', 'Bjelovar-Bilogora'],
	['BM', 'Beli Manastir', 'Osijek-Baranja'],
	['ČK', 'Čakovec', 'Međimurje'],
	['DA', 'Daruvar', 'Bjelovar-Bilogora|Požega-Slavonia'],
	['DE', 'Delnice', 'Primorje-Gorski Kotar'],
	['DJ', 'Đakovo', 'Osijek-Baranja'],
	['DU', 'Dubrovnik', 'Dubrovnik-Neretva'],
	['GS', 'Gospić', 'Lika-Senj'],
	['IM', 'Imotski', 'Split-Dalmatia'],
	['KA', 'Karlovac', 'Karlovac'],
	['KC', 'Koprivnica', 'Koprivnica-Križevci'],
	['KR', 'Krapina', 'Krapina-Zagorje'],
	['KT', 'Kutina', 'Sisak-Moslavina'],
	['KŽ', 'Križevci', 'Koprivnica-Križevci'],
	['MA', 'Makarska', 'Split-Dalmatia'],
	['NA', 'Našice', 'Osijek-Baranja'],
	['NG', 'Nova Gradiška', 'Brod-Posavina'],
	['OG', 'Ogulin', 'Karlovac'],
	['OS', 'Osijek', 'Osijek-Baranja'],
	['PU', 'Pula', 'Istria'],
	['PŽ', 'Požega', 'Požega-Slavonia'],
	['RI', 'Rijeka', 'Primorje-Gorski Kotar'],
	['SB', 'Slavonski Brod', 'Brod-Posavina'],
	['SK', 'Sisak', 'Sisak-Moslavina'],
	['SL', 'Slatina', 'Virovitica-Podravina'],
	['ST', 'Split', 'Split-Dalmatia'],
	['ŠI', 'Šibenik', 'Šibenik-Knin'],
	['VK', 'Vinkovci', 'Vukovar-Syrmia'],
	['VT', 'Virovitica', 'Virovitica-Podravina'],
	['VU', 'Vukovar', 'Vukovar-Syrmia'],
	['VŽ', 'Varaždin', 'Varaždin'],
	['ZD', 'Zadar', 'Zadar County'],
	['ZG', 'Zagreb', 'City of Zagreb|Zagreb County'],
	['ŽU', 'Županja', 'Vukovar-Syrmia']
];

export const hrRegions: Region[] = TABLE.map(([code, name, areas]) => {
	const list = areas.split('|');
	return list.length > 1 ? { code, name, areas: list } : list[0] === name ? { code, name } : { code, name, area: list[0] };
});
