import type { Region } from './types';

// Italian province codes of the provincial plates (until 1994). Checked 2026-11-28.
//
// Plates since January 1994 ("AB 123 CD") show no province; they go to the nationwide
// subcollection (it-1994). The province sticker some of them carry on the right band
// (optional, DPR 495/1992 art. 260, the owner's province of residence) is not part of the
// registration and is not collected. The provincial plates a car kept are still valid
// (Italian plates stay with the vehicle; "se un'auto le ha conservate, può ancora circolare"
// for the black plates), so their codes are this collection (owner's decision 2026-11-28).
// Formats: until 1976 code + up to 6 digits ("MI 123456"), from 1976 code + 6 characters with
// one letter somewhere ("Roma X74306", "MI 98A365"). Rome wrote "Roma" in full; typed as
// ROMA or RM, stored as RM.
//
// Sources:
// - https://it.wikipedia.org/wiki/Sigle_automobilistiche_italiane (codes and when each was
//   used: FO and PS until 1999, BI KR LC LO PO RN VB VV issued January–February 1994 just
//   before the national series; BT, MB, FM, CI, VS, OG, OT, SU only ever on the sticker)
// - https://it.wikipedia.org/wiki/Targhe_automobilistiche_italiane (formats, "Roma")
// - https://en.wikipedia.org/wiki/Vehicle_registration_plates_of_Italy
// What's out: codes only on stickers (FC, PU, BT, MB, FM, CI, VS, OG, OT, SU); codes of
// before 1951 (GI, CU, CG, FU, AU, PL, ZA: only on pre-war cars); special series (EE, CD,
// military, police).
// Map: the 107 provinces of today (ISTAT via geoBoundaries, CC BY 3.0). Provinces created
// later belong to the code their towns had: Monza → MI, Fermo → AP, Barletta-Andria-Trani →
// BA and FG, Sud Sardegna → CA; FO and PS are today's Forlì-Cesena and Pesaro e Urbino.
// Plausibility: 95 provinces of 1993 + the 8 of January 1994 → 103 codes.
const TABLE: [code: string, name: string, areas?: string][] = [
	['AG', 'Agrigento'],
	['AL', 'Alessandria'],
	['AN', 'Ancona'],
	['AO', 'Aosta'],
	['AP', 'Ascoli Piceno', 'Ascoli Piceno|Fermo'],
	['AQ', "L'Aquila"],
	['AR', 'Arezzo'],
	['AT', 'Asti'],
	['AV', 'Avellino'],
	['BA', 'Bari', 'Bari|Barletta-Andria-Trani'],
	['BG', 'Bergamo'],
	['BI', 'Biella'],
	['BL', 'Belluno'],
	['BN', 'Benevento'],
	['BO', 'Bologna'],
	['BR', 'Brindisi'],
	['BS', 'Brescia'],
	['BZ', 'Bolzano'],
	['CA', 'Cagliari', 'Cagliari|Sud Sardegna'],
	['CB', 'Campobasso'],
	['CE', 'Caserta'],
	['CH', 'Chieti'],
	['CL', 'Caltanissetta'],
	['CN', 'Cuneo'],
	['CO', 'Como'],
	['CR', 'Cremona'],
	['CS', 'Cosenza'],
	['CT', 'Catania'],
	['CZ', 'Catanzaro'],
	['EN', 'Enna'],
	['FE', 'Ferrara'],
	['FG', 'Foggia', 'Foggia|Barletta-Andria-Trani'],
	['FI', 'Firenze'],
	['FO', 'Forlì', 'Forlì-Cesena'],
	['FR', 'Frosinone'],
	['GE', 'Genova'],
	['GO', 'Gorizia'],
	['GR', 'Grosseto'],
	['IM', 'Imperia'],
	['IS', 'Isernia'],
	['KR', 'Crotone'],
	['LC', 'Lecco'],
	['LE', 'Lecce'],
	['LI', 'Livorno'],
	['LO', 'Lodi'],
	['LT', 'Latina'],
	['LU', 'Lucca'],
	['MC', 'Macerata'],
	['ME', 'Messina'],
	['MI', 'Milano', 'Milano|Monza e Brianza'],
	['MN', 'Mantova'],
	['MO', 'Modena'],
	['MS', 'Massa-Carrara'],
	['MT', 'Matera'],
	['NA', 'Napoli'],
	['NO', 'Novara'],
	['NU', 'Nuoro'],
	['OR', 'Oristano'],
	['PA', 'Palermo'],
	['PC', 'Piacenza'],
	['PD', 'Padova'],
	['PE', 'Pescara'],
	['PG', 'Perugia'],
	['PI', 'Pisa'],
	['PN', 'Pordenone'],
	['PO', 'Prato'],
	['PR', 'Parma'],
	['PS', 'Pesaro', 'Pesaro e Urbino'],
	['PT', 'Pistoia'],
	['PV', 'Pavia'],
	['PZ', 'Potenza'],
	['RA', 'Ravenna'],
	['RC', 'Reggio Calabria'],
	['RE', 'Reggio Emilia'],
	['RG', 'Ragusa'],
	['RI', 'Rieti'],
	['RM', 'Roma'],
	['RN', 'Rimini'],
	['RO', 'Rovigo'],
	['SA', 'Salerno'],
	['SI', 'Siena'],
	['SO', 'Sondrio'],
	['SP', 'La Spezia'],
	['SR', 'Siracusa'],
	['SS', 'Sassari'],
	['SV', 'Savona'],
	['TA', 'Taranto'],
	['TE', 'Teramo'],
	['TN', 'Trento'],
	['TO', 'Torino'],
	['TP', 'Trapani'],
	['TR', 'Terni'],
	['TS', 'Trieste'],
	['TV', 'Treviso'],
	['UD', 'Udine'],
	['VA', 'Varese'],
	['VB', 'Verbano-Cusio-Ossola'],
	['VC', 'Vercelli'],
	['VE', 'Venezia'],
	['VI', 'Vicenza'],
	['VR', 'Verona'],
	['VT', 'Viterbo'],
	['VV', 'Vibo Valentia']
];

export const itRegions: Region[] = TABLE.map(([code, name, areas]) => {
	if (!areas) return { code, name };
	const list = areas.split('|');
	return list.length > 1 ? { code, name, areas: list } : { code, name, area: list[0] };
});
