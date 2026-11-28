import type { Region } from './types';

// British memory tags (current system, since September 2001). Checked 2026-11-28.
//
// Format: memory tag (2 letters) + age identifier (2 digits: 02, 03… for March, 51, 52… for
// September) + 3 random letters ("AB51 CDE"). The first letter is the region, the second the
// DVLA local office that issued it. The local offices closed by December 2013, but the tags
// are still issued by region (to dealers in the area), so every tag below is on the road.
//
// Sources:
// - https://en.wikipedia.org/wiki/Vehicle_registration_plates_of_the_United_Kingdom (memory
//   tag table: regions, offices, reserved tags; "the letters still represent a region")
// - https://webuyanycar.com/guides/car-ownership/uk-number-plate-area-codes (the same table
//   per office, as in DVLA leaflet INF104)
// What's out: MN (reserved for the Isle of Man, never issued); FO, FU, GW (not in the issue
// lists; F tags with O and U only "with approval"); X (personal export, not regional); I, Q,
// Z, J, T, U as first letters (never regional). Not covered: Northern Ireland's own system
// (3 letters with I or Z + digits) and the pre-2001 prefix/suffix plates with their different
// office codes (possible later collections).
// No map: DVLA areas have no published boundaries.
// Plausibility: 19 region letters × 23 second letters (A–Y without I, Q) = 437, minus MN,
// FO, FU, GW → 433.
const TABLE: [office: string, region: string, tags: string][] = [
	['Peterborough', 'Anglia', 'AA AB AC AD AE AF AG AH AJ AK AL AM AN'],
	['Norwich', 'Anglia', 'AO AP AR AS AT AU'],
	['Ipswich', 'Anglia', 'AV AW AX AY'],
	['Birmingham', 'Birmingham', 'BA BB BC BD BE BF BG BH BJ BK BL BM BN BO BP BR BS BT BU BV BW BX BY'],
	['Cardiff', 'Cymru', 'CA CB CC CD CE CF CG CH CJ CK CL CM CN CO'],
	['Swansea', 'Cymru', 'CP CR CS CT CU CV'],
	['Bangor', 'Cymru', 'CW CX CY'],
	['Chester', 'Deeside to Shrewsbury', 'DA DB DC DD DE DF DG DH DJ DK'],
	['Shrewsbury', 'Deeside to Shrewsbury', 'DL DM DN DO DP DR DS DT DU DV DW DX DY'],
	['Chelmsford', 'Essex', 'EA EB EC ED EE EF EG EH EJ EK EL EM EN EO EP ER ES ET EU EV EW EX EY'],
	['Nottingham', 'Forest and Fens', 'FA FB FC FD FE FF FG FH FJ FK FL FM FN FP'],
	['Lincoln', 'Forest and Fens', 'FR FS FT FV FW FX FY'],
	['Maidstone', 'Garden of England', 'GA GB GC GD GE GF GG GH GJ GK GL GM GN GO'],
	['Brighton', 'Garden of England', 'GP GR GS GT GU GV GX GY'],
	['Bournemouth', 'Hampshire and Dorset', 'HA HB HC HD HE HF HG HH HJ'],
	['Portsmouth', 'Hampshire and Dorset', 'HK HL HM HN HO HP HR HS HT HU HV HX HY'],
	['Isle of Wight', 'Hampshire and Dorset', 'HW'],
	['Luton / Borehamwood', 'K', 'KA KB KC KD KE KF KG KH KJ KK KL'],
	['Northampton', 'K', 'KM KN KO KP KR KS KT KU KV KW KX KY'],
	['Wimbledon', 'London', 'LA LB LC LD LE LF LG LH LJ'],
	['Stanmore / Borehamwood', 'London', 'LK LL LM LN LO LP LR LS LT'],
	['Sidcup', 'London', 'LU LV LW LX LY'],
	['Manchester', 'Manchester and Merseyside', 'MA MB MC MD ME MF MG MH MJ MK ML MM MO MP MR MS MT MU MV MW MX MY'],
	['Newcastle', 'North', 'NA NB NC ND NE NF NG NH NJ NK NL NM NN NO'],
	['Stockton', 'North', 'NP NR NS NT NU NV NW NX NY'],
	['Oxford', 'Oxford', 'OA OB OC OD OE OF OG OH OJ OK OL OM ON OO OP OR OS OT OU OV OW OX OY'],
	['Preston', 'Preston', 'PA PB PC PD PE PF PG PH PJ PK PL PM PN PO PP PR PS PT'],
	['Carlisle', 'Preston', 'PU PV PW PX PY'],
	['Reading', 'Reading', 'RA RB RC RD RE RF RG RH RJ RK RL RM RN RO RP RR RS RT RU RV RW RX RY'],
	['Glasgow', 'Scotland', 'SA SB SC SD SE SF SG SH SJ'],
	['Edinburgh', 'Scotland', 'SK SL SM SN SO'],
	['Dundee', 'Scotland', 'SP SR SS ST'],
	['Aberdeen', 'Scotland', 'SU SV SW'],
	['Inverness', 'Scotland', 'SX SY'],
	['Worcester', 'Severn Valley', 'VA VB VC VD VE VF VG VH VJ VK VL VM VN VO VP VR VS VT VU VV VW VX VY'],
	['Exeter', 'West of England', 'WA WB WC WD WE WF WG WH WJ'],
	['Truro', 'West of England', 'WK WL'],
	['Bristol', 'West of England', 'WM WN WO WP WR WS WT WU WV WW WX WY'],
	['Leeds', 'Yorkshire', 'YA YB YC YD YE YF YG YH YJ YK'],
	['Sheffield', 'Yorkshire', 'YL YM YN YO YP YR YS YT YU'],
	['Beverley', 'Yorkshire', 'YV YW YX YY']
];

export const gbRegions: Region[] = TABLE.flatMap(([office, region, tags]) =>
	tags.split(' ').map((code) => ({ code, name: region === 'K' || region === office ? office : `${office} (${region})` }))
);
