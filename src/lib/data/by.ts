import type { Region } from './types';

// Belarusian region digits. Checked 2026-11-28.
//
// Format since 2004: the region is a single digit at the end of the plate (cars "1234 AB-7",
// electric cars "E123 AB-7" since July 2020, trucks and buses "AB 1234-7", trailers
// "A1234 B-7"). Series letters are the 12 that look alike in Cyrillic and Latin
// (A B E I K M H O P C T X); normalizePlate maps the Cyrillic ones.
// Minsk city has 7 and, since the 7 series ran out, 8: announced by the Minsk traffic police
// in March 2025 for passenger cars (about 10,000 "AA" plates made); 8 was already on Minsk
// transit plates since 2010–2011.
//
// Sources:
// - https://ru.wikipedia.org/wiki/Регистрационные_знаки_транспортных_средств_в_Белоруссии
//   (formats, region digits 1–8 with "7, 8" for Minsk, 0 for the army and border guards)
// - https://en.wikipedia.org/wiki/Vehicle_registration_plates_of_Belarus (same digits, reserve
//   code 8 for Minsk announced 4 March 2025)
// - https://belta.by/regions/view/vladeltsam-legkovushek-v-minske-skoro-budut-vydavat-nomera-s-vosmym-regionom-701419-2025/
//   (BelTA, March 2025: code 8 for Minsk passenger cars)
// What's out: 0 (army, border guards, internal troops), diplomatic, transit-only series.
// Older plates (1992–2004, region in the series letters, e.g. "1234 MK") are still used but
// not covered: possibly a bonus collection later.
// Map: 6 regions + Minsk city (geoBoundaries/CIESIN, CC BY 3.0).
// Plausibility: 6 regions + Minsk city (two digits) → 8.
const TABLE: [code: string, name: string, area?: string][] = [
	['1', 'Brest'],
	['2', 'Vitebsk'],
	['3', 'Gomel'],
	['4', 'Grodno'],
	['5', 'Minsk Region'],
	['6', 'Mogilev'],
	['7', 'Minsk City'],
	['8', 'Minsk City (since 2025)', 'Minsk City']
];

export const byRegions: Region[] = TABLE.map(([code, name, area]) => (area ? { code, name, area } : { code, name }));
