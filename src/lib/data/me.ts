import type { Region } from './types';

// Montenegrin municipality codes. Checked 2026-11-28.
//
// Format (since 6 June 2008, when the Yugoslav-era plates were phased out): municipality
// code + coat of arms + two letters and three digits ("PG AB 123"). Serial letters never
// use I, O, Q, W, X, Y or Č Ć Š Đ Ž (personalised plates may). One code per municipality;
// the newer municipalities got their own: PT Petnjica, GS Gusinje, TZ Tuzi, ZT Zeta (their
// cars were registered under BA, PL and PG before).
//
// Sources:
// - https://en.wikipedia.org/wiki/Vehicle_registration_plates_of_Montenegro (25 codes with
//   the number of registered vehicles per code in 2025, so every code is in use, also the
//   smallest: ŠN Šavnik 484, PŽ Plužine 747, GS Gusinje 1,017)
// - https://sr.wikipedia.org/wiki/Регистарске_ознаке_у_Црној_Гори (same 25 codes)
// What's out: diplomatic (numbers only), police (P), army (V), temporary (RP), oldtimer (OT),
// taxi (TX), government (CG/MN serials keep the municipality code and count normally).
// Personalised plates keep the code but are not detected automatically; pick it by hand.
// Map: 23 municipalities of 2017 (OpenStreetMap via geoBoundaries, ODbL); Tuzi and Zeta
// were split from Podgorica later, so TZ and ZT are drawn in Podgorica's area.
// Plausibility: 25 municipalities, one code each → 25.
const TABLE: [code: string, name: string, area?: string][] = [
	['AN', 'Andrijevica'],
	['BA', 'Berane'],
	['BD', 'Budva'],
	['BP', 'Bijelo Polje'],
	['BR', 'Bar'],
	['CT', 'Cetinje'],
	['DG', 'Danilovgrad'],
	['GS', 'Gusinje'],
	['HN', 'Herceg Novi'],
	['KL', 'Kolašin'],
	['KO', 'Kotor'],
	['MK', 'Mojkovac'],
	['NK', 'Nikšić'],
	['PG', 'Podgorica'],
	['PL', 'Plav'],
	['PT', 'Petnjica'],
	['PŽ', 'Plužine'],
	['PV', 'Pljevlja'],
	['RO', 'Rožaje'],
	['ŠN', 'Šavnik'],
	['TV', 'Tivat'],
	['TZ', 'Tuzi', 'Podgorica'],
	['UL', 'Ulcinj'],
	['ZT', 'Zeta', 'Podgorica'],
	['ŽB', 'Žabljak']
];

export const meRegions: Region[] = TABLE.map(([code, name, area]) => (area ? { code, name, area } : { code, name }));
