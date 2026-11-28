import type { Region } from './types';

// Turkish province codes. Checked 2026-11-28.
//
// Format: province number 01–81 + 1–3 letters + 2–5 digits, at most six letters and digits
// after the number ("34 ABC 123", "06 A 1234", "35 AB 123"). Serial letters never use
// Ç Ğ İ Ö Ş Ü, Q, W, X. The numbers follow the alphabetical order of 1962 (67 provinces);
// 68–81 were added with the provinces created 1989–1999.
//
// Sources:
// - https://tr.wikipedia.org/wiki/Türkiye_il_plaka_kodları (81 codes; 33 was İçel until 2002,
//   46 Maraş until 1973, 63 Urfa until 1984: same numbers, so nothing extra to collect)
// - https://en.wikipedia.org/wiki/Vehicle_registration_plates_of_Turkey (81 codes, formats,
//   excluded letters)
// What's out: police, gendarmerie, diplomatic (CC/CD), temporary, and other special series
// with their own letter groups.
// Map: 81 provinces (OpenStreetMap via geoBoundaries, CC BY-SA 2.0: the generated file is
// under the same licence).
// Plausibility: 81 provinces, one number each → 81.
const NAMES = [
	'Adana', 'Adıyaman', 'Afyonkarahisar', 'Ağrı', 'Amasya', 'Ankara', 'Antalya', 'Artvin', 'Aydın',
	'Balıkesir', 'Bilecik', 'Bingöl', 'Bitlis', 'Bolu', 'Burdur', 'Bursa', 'Çanakkale', 'Çankırı',
	'Çorum', 'Denizli', 'Diyarbakır', 'Edirne', 'Elazığ', 'Erzincan', 'Erzurum', 'Eskişehir',
	'Gaziantep', 'Giresun', 'Gümüşhane', 'Hakkâri', 'Hatay', 'Isparta', 'Mersin', 'İstanbul',
	'İzmir', 'Kars', 'Kastamonu', 'Kayseri', 'Kırklareli', 'Kırşehir', 'Kocaeli', 'Konya',
	'Kütahya', 'Malatya', 'Manisa', 'Kahramanmaraş', 'Mardin', 'Muğla', 'Muş', 'Nevşehir', 'Niğde',
	'Ordu', 'Rize', 'Sakarya', 'Samsun', 'Siirt', 'Sinop', 'Sivas', 'Tekirdağ', 'Tokat', 'Trabzon',
	'Tunceli', 'Şanlıurfa', 'Uşak', 'Van', 'Yozgat', 'Zonguldak', 'Aksaray', 'Bayburt', 'Karaman',
	'Kırıkkale', 'Batman', 'Şırnak', 'Bartın', 'Ardahan', 'Iğdır', 'Yalova', 'Karabük', 'Kilis',
	'Osmaniye', 'Düzce'
];

export const trRegions: Region[] = NAMES.map((name, i) => ({ code: String(i + 1).padStart(2, '0'), name }));
