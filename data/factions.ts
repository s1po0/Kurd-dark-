import type { Faction, SettlementKind, Vec2 } from '../src/core/types';

export const BANDIT_FACTION = 5;
export const PLAYER_FACTION = -1;

export const FACTIONS: Faction[] = [
  { id: 0, name: 'Shaddadids', nameKu: 'شەدادییان', culture: 'mesopotamian', color: 0xb03040, capitalId: 0, aggression: 0.8, honor: 0.5, greed: 0.7 },
  { id: 1, name: 'Marwanids', nameKu: 'مەروانییان', culture: 'mesopotamian', color: 0x3f8f4f, capitalId: 1, aggression: 0.3, honor: 0.7, greed: 0.8 },
  { id: 2, name: 'Hasanwayhids', nameKu: 'حەسەنوەییان', culture: 'kurdish', color: 0xc9a227, capitalId: 3, aggression: 0.6, honor: 0.8, greed: 0.4 },
  { id: 3, name: 'Annazids', nameKu: 'عەننازییان', culture: 'kurdish', color: 0x3a6ea5, capitalId: 2, aggression: 0.4, honor: 0.7, greed: 0.5 },
  { id: 4, name: 'Ayyubid Vanguard', nameKu: 'پێشڕەوی ئەییوبی', culture: 'mesopotamian', color: 0x2b2b30, capitalId: 4, aggression: 0.9, honor: 0.4, greed: 0.6 },
  { id: 5, name: 'Bandit Clans', nameKu: 'هۆزە چەتەکان', culture: 'bandit', color: 0x777777, capitalId: -1, aggression: 1, honor: 0, greed: 1 },
];

export interface SettlementSeed {
  name: string;
  nameKu: string;
  kind: SettlementKind;
  factionId: number;
  pos: Vec2;
  produces: string;
  boundTo: number | null;
}

export const SETTLEMENT_SEEDS: SettlementSeed[] = [
  { name: 'Dvin', nameKu: 'دڤین', kind: 'town', factionId: 0, pos: { x: 52, y: 58 }, produces: 'tools', boundTo: null },
  { name: 'Amed', nameKu: 'ئامەد', kind: 'town', factionId: 1, pos: { x: 60, y: 178 }, produces: 'cloth', boundTo: null },
  { name: 'Hulwan', nameKu: 'حەلوان', kind: 'town', factionId: 3, pos: { x: 178, y: 150 }, produces: 'ale', boundTo: null },
  { name: 'Shahrazur', nameKu: 'شارەزوور', kind: 'castle', factionId: 2, pos: { x: 150, y: 74 }, produces: 'taxes', boundTo: null },
  { name: 'Tikrit', nameKu: 'تکریت', kind: 'castle', factionId: 4, pos: { x: 96, y: 118 }, produces: 'taxes', boundTo: null },
  { name: 'Duhok', nameKu: 'دهۆک', kind: 'village', factionId: 0, pos: { x: 36, y: 96 }, produces: 'grain', boundTo: 0 },
  { name: 'Sindsor', nameKu: 'سندسۆر', kind: 'village', factionId: 1, pos: { x: 88, y: 196 }, produces: 'wool', boundTo: 1 },
  { name: 'Akre', nameKu: 'ئاکرێ', kind: 'village', factionId: 1, pos: { x: 34, y: 150 }, produces: 'iron', boundTo: 1 },
  { name: 'Zawita', nameKu: 'زاویتە', kind: 'village', factionId: 3, pos: { x: 196, y: 184 }, produces: 'grain', boundTo: 2 },
  { name: 'Barzan', nameKu: 'بارزان', kind: 'village', factionId: 2, pos: { x: 128, y: 44 }, produces: 'horses', boundTo: 3 },
  { name: 'Amadiya', nameKu: 'ئامێدی', kind: 'village', factionId: 4, pos: { x: 122, y: 142 }, produces: 'wool', boundTo: 4 },
];

export const ROAD_LINKS: [number, number][] = [
  [0, 5], [0, 4], [4, 1], [1, 6], [1, 7], [4, 10], [10, 2], [2, 8], [3, 9], [3, 4], [0, 3], [7, 3],
];

export const LORD_NAMES = [
  'Badr ibn Hasanwayh', 'Fadl ibn Muhammad', 'Abu al-Askar', 'Nasr ibn Ahmad',
  'Shirkuh', 'Asad al-Din', 'Ibrahim ibn Ali', 'Tahir ibn Abdallah',
  'Muzaffar al-Din', 'Qutb al-Din', 'Sokman ibn Artuq', 'Ilghazi ibn Artuq',
];

export const VILLAGE_NAMES_KU: Record<string, string> = {};
for (const s of SETTLEMENT_SEEDS) VILLAGE_NAMES_KU[s.name] = s.nameKu;
