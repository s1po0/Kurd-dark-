export interface Vec2 {
  x: number;
  y: number;
}

export const enum Biome {
  Water = 0,
  Plains = 1,
  Farmland = 2,
  Forest = 3,
  Hills = 4,
  Mountains = 5,
  Snow = 6,
}

export type TroopCategory = 'infantry' | 'spearman' | 'archer' | 'cavalry' | 'horseArcher';

export interface TroopDef {
  id: string;
  name: string;
  nameKu: string;
  tier: 1 | 2 | 3 | 4;
  category: TroopCategory;
  culture: 'kurdish' | 'mesopotamian' | 'bandit';
  hp: number;
  meleeDmg: number;
  rangedDmg: number;
  armor: number;
  speed: number;
  wage: number;
  upgradeXp: number;
  upgrades: string[];
}

export interface TroopStack {
  troopId: string;
  count: number;
  xp: number;
}

export type PartyKind = 'player' | 'lord' | 'bandit' | 'caravan' | 'villager';

export interface Party {
  id: number;
  kind: PartyKind;
  name: string;
  factionId: number;
  pos: Vec2;
  prevPos: Vec2;
  target: Vec2 | null;
  path: Vec2[] | null;
  pathIndex: number;
  troops: TroopStack[];
  prisoners: TroopStack[];
  wounded: TroopStack[];
  inventory: Record<string, number>;
  gold: number;
  morale: number;
  leaderName: string;
  aiState: string;
  aiTimer: number;
  encounterCooldown: number;
  speedCache: number;
  personality: { aggression: number; honor: number; greed: number } | null;
  objective: { kind: 'raid' | 'siege'; sid: number; startDay: number; hours: number } | null;
}

export type SettlementKind = 'village' | 'castle' | 'town';

export interface Settlement {
  id: number;
  kind: SettlementKind;
  name: string;
  nameKu: string;
  pos: Vec2;
  factionId: number;
  prosperity: number;
  food: number;
  stocks: Record<string, number>;
  garrison: TroopStack[];
  recruitPool: TroopStack[];
  boundTo: number | null;
  produces: string;
  raidedUntilDay: number;
}

export interface Faction {
  id: number;
  name: string;
  nameKu: string;
  culture: 'kurdish' | 'mesopotamian' | 'bandit';
  color: number;
  capitalId: number;
  aggression: number;
  honor: number;
  greed: number;
}

export type DipState = 'peace' | 'war' | 'truce' | 'alliance';

export interface PlayerState {
  name: string;
  gold: number;
  renown: number;
  level: number;
  xp: number;
  attributes: { vigor: number; control: number; riding: number; charm: number };
  skills: { leadership: number; scouting: number; trade: number; tactics: number; medicine: number };
  skillXp: Record<string, number>;
  inventory: Record<string, number>;
  lastVictoryDay: number;
  vassalOf: number | null;
  mercenaryOf: number | null;
  partyId: number;
  factionId: number;
}
