import type { Region } from './types';

// North Macedonian registration area codes. Checked 2026-11-28.
//
// Format since 20 February 2012: area code + 4 digits + 2 letters ("SK 1234 AB"), NMK in
// the band since 2019 (MK before). The 1993–2012 plates with 3 digits ("SK 123-AB") are
// still on the road (with an NMK sticker), so both lengths are detected. Serial letters
// never use Q, W, X, Y. Codes were added in batches: 2012 (GE KA KI KO KP RA SU), 2013 (BE
// DE NE RE SN VI, then VV), 2015 (DB DK KR MB MK PS VA), 2019 (DH KS), 2020 (PE).
// ŠT (Štip until 2012, now ST) still appears on 1993–2012 plates; typed as ŠT it matches ST
// through the diacritic fold, so it counts as Štip, not as a code of its own.
//
// Sources:
// - https://en.wikipedia.org/wiki/Vehicle_registration_plates_of_North_Macedonia (34 codes
//   with the municipalities each covers and the date of each batch; ŠT → ST and TV → VE)
// - https://openvan.camp/en/license-plates/north-macedonia (same 34 codes; ŠT plates of
//   1993–2012 still seen)
// No Macedonian-language list was reachable online; en.wikipedia cites the official
// "Правилник за регистрационите подрачја за возилата и нивни ознаки".
// What's out: TV (Titov Veles, replaced by VE in 1996), diplomatic (CC/CD), police, dealer
// (ПРОБА), and the temporary residents' variant counts under its area as usual.
// Map: 84 municipalities (EuroGeographics via geoBoundaries, CC BY 4.0) grouped into the 34
// registration areas (scripts/data/mk-municipality-areas.json, from the en.wikipedia list;
// the Skopje city municipalities and Kičevo's 2013 merger partners added by hand).
// Plausibility: 34 areas (registration offices) for 80 municipalities + the City of Skopje.
const TABLE: [code: string, name: string][] = [
	['BE', 'Berovo'],
	['BT', 'Bitola'],
	['DB', 'Debar'],
	['DE', 'Delčevo'],
	['DH', 'Demir Hisar'],
	['DK', 'Demir Kapija'],
	['GE', 'Gevgelija'],
	['GV', 'Gostivar'],
	['KA', 'Kavadarci'],
	['KI', 'Kičevo'],
	['KO', 'Kočani'],
	['KP', 'Kriva Palanka'],
	['KR', 'Kratovo'],
	['KS', 'Kruševo'],
	['KU', 'Kumanovo'],
	['MB', 'Makedonski Brod'],
	['MK', 'Makedonska Kamenica'],
	['NE', 'Negotino'],
	['OH', 'Ohrid'],
	['PE', 'Pehčevo'],
	['PP', 'Prilep'],
	['PS', 'Probištip'],
	['RA', 'Radoviš'],
	['RE', 'Resen'],
	['SK', 'Skopje'],
	['SN', 'Sveti Nikole'],
	['SR', 'Strumica'],
	['ST', 'Štip'],
	['SU', 'Struga'],
	['TE', 'Tetovo'],
	['VA', 'Valandovo'],
	['VE', 'Veles'],
	['VI', 'Vinica'],
	['VV', 'Vevčani']
];

export const mkRegions: Region[] = TABLE.map(([code, name]) => ({ code, name }));
