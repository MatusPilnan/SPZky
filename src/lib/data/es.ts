import type { Region } from './types';

// Spanish province codes of the provincial plates (until 18 September 2000). Checked
// 2026-11-28.
//
// Plates since 18 September 2000 ("1234 BCD") show no province; they go to the nationwide
// subcollection (es-2000). Provincial plates stay on the car unless the owner asks for a new
// one (allowed when the province differs from the residence; DGT), and the DGT keeps the
// original ones on historic vehicles, so their codes are this collection (owner's decision
// 2026-11-28). Formats: 1971–2000 code + 4 digits + 1–2 letters ("M-1234-AB"), before 1971
// code + up to 6 digits ("M-123456").
//
// Sources:
// - https://es.wikipedia.org/wiki/Matrículas_automovilísticas_de_España (codes, renames:
//   GE → GI 1992, PM → IB 1996, OR → OU 1998; LO kept until 2000, LR/AS/CB never used;
//   formats and excluded letters)
// - https://www.dgt.es/nuestros-servicios/tu-vehiculo/matricular-un-vehiculo/rematricular-un-vehiculo-con-matricula-antigua/
//   (DGT: re-registering an old-format plate is optional, when the province differs)
// What's out: SH (Sahara, until 1976), pre-1926 three-letter codes, TG (Guinea), special
// series (state, army, diplomatic, trailers' own series).
// The pre-rename codes GE, OR and PM are in: they ended 1992–1998 but stay on those cars
// (rarer than the rest).
// Map: 52 provinces (INE via geoBoundaries, INE data licence, attribution); GE/GI, OR/OU and
// PM/IB share their province.
// Plausibility: 50 provinces + Ceuta + Melilla → 52 codes, + GE, OR, PM → 55.
const TABLE: [code: string, name: string, area?: string][] = [
	['A', 'Alicante'],
	['AB', 'Albacete'],
	['AL', 'Almería', 'Almeria'],
	['AV', 'Ávila', 'Avila'],
	['B', 'Barcelona'],
	['BA', 'Badajoz'],
	['BI', 'Vizcaya', 'Bizkaia'],
	['BU', 'Burgos'],
	['C', 'La Coruña', 'Coruna'],
	['CA', 'Cádiz', 'Cadiz'],
	['CC', 'Cáceres', 'Caceres'],
	['CE', 'Ceuta'],
	['CO', 'Córdoba', 'Cordoba'],
	['CR', 'Ciudad Real'],
	['CS', 'Castellón', 'Castellon'],
	['CU', 'Cuenca'],
	['GC', 'Las Palmas', 'Palmas, Las'],
	['GE', 'Gerona (until 1992)', 'Girona'],
	['GI', 'Gerona', 'Girona'],
	['GR', 'Granada'],
	['GU', 'Guadalajara'],
	['H', 'Huelva'],
	['HU', 'Huesca'],
	['IB', 'Baleares', 'Balears, Illes'],
	['J', 'Jaén', 'Jaen'],
	['L', 'Lérida', 'Lleida'],
	['LE', 'León', 'Leon'],
	['LO', 'La Rioja', 'Rioja, La'],
	['LU', 'Lugo'],
	['M', 'Madrid'],
	['MA', 'Málaga', 'Malaga'],
	['ML', 'Melilla'],
	['MU', 'Murcia'],
	['NA', 'Navarra'],
	['O', 'Asturias'],
	['OR', 'Orense (until 1998)', 'Ourense'],
	['OU', 'Orense', 'Ourense'],
	['P', 'Palencia'],
	['PM', 'Baleares (until 1996)', 'Balears, Illes'],
	['PO', 'Pontevedra'],
	['S', 'Cantabria'],
	['SA', 'Salamanca'],
	['SE', 'Sevilla'],
	['SG', 'Segovia'],
	['SO', 'Soria'],
	['SS', 'Guipúzcoa', 'Gipuzkoa'],
	['T', 'Tarragona'],
	['TE', 'Teruel'],
	['TF', 'Santa Cruz de Tenerife'],
	['TO', 'Toledo'],
	['V', 'Valencia'],
	['VA', 'Valladolid'],
	['VI', 'Álava', 'Alava'],
	['Z', 'Zaragoza'],
	['ZA', 'Zamora']
];

export const esRegions: Region[] = TABLE.map(([code, name, area]) => (area ? { code, name, area } : { code, name }));
