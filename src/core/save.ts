import { CampaignWorld, type LogEntry } from '../campaign/world';
import type { Party, Settlement, PlayerState, DipState } from './types';
import { DEFAULT_APPEARANCE, type CharacterAppearance } from './appearance';

export const SAVE_VERSION = 2;
export const AUTOSAVE_SLOT = 3;
export const MANUAL_SLOTS = [0, 1, 2];

export interface SaveData {
  schemaVersion: number;
  seed: number;
  clock: { totalMinutes: number; speed: number };
  rngState: number;
  player: PlayerState;
  parties: Party[];
  settlements: Settlement[];
  relations: DipState[][];
  factionGold: number[];
  playerRelations: number[];
  playerWars: boolean[];
  playerWarDays: number[];
  warDays: number[][];
  truceUntil: number[][];
  log: LogEntry[];
  pendingEncounter: { enemyId: number } | null;
  prevSpeed: number;
  appearance: CharacterAppearance;
}

export function serializeWorld(w: CampaignWorld, appearance: CharacterAppearance = DEFAULT_APPEARANCE): SaveData {
  return {
    schemaVersion: SAVE_VERSION,
    appearance: { ...appearance },
    seed: w.seed,
    clock: w.clock.serialize(),
    rngState: w.rng.getState(),
    player: JSON.parse(JSON.stringify(w.player)),
    parties: JSON.parse(JSON.stringify(w.parties)),
    settlements: JSON.parse(JSON.stringify(w.settlements)),
    relations: w.relations.map((r) => [...r]),
    factionGold: [...w.factionGold],
    playerRelations: [...w.playerRelations],
    playerWars: [...w.playerWars],
    playerWarDays: [...w.playerWarDays],
    warDays: w.warDays.map((r) => [...r]),
    truceUntil: w.truceUntil.map((r) => [...r]),
    log: w.log.slice(-40),
    pendingEncounter: w.pendingEncounter ? { ...w.pendingEncounter } : null,
    prevSpeed: w.prevSpeed,
  };
}

export function restoreWorld(data: SaveData): CampaignWorld {
  const w = new CampaignWorld(data.seed);
  w.clock.restore(data.clock);
  w.rng.setState(data.rngState);
  w.player = JSON.parse(JSON.stringify(data.player));
  w.parties = JSON.parse(JSON.stringify(data.parties));
  w.settlements = JSON.parse(JSON.stringify(data.settlements));
  w.relations = data.relations.map((r) => [...r]);
  w.factionGold = [...data.factionGold];
  w.playerRelations = [...data.playerRelations];
  w.playerWars = [...data.playerWars];
  w.playerWarDays = [...data.playerWarDays];
  w.warDays = data.warDays.map((r) => [...r]);
  w.truceUntil = data.truceUntil.map((r) => [...r]);
  w.log = [...data.log];
  w.pendingEncounter = data.pendingEncounter ? { ...data.pendingEncounter } : null;
  w.prevSpeed = data.prevSpeed;
  w.syncClockBoundaries();
  return w;
}

const slotKey = (slot: number) => `kurdcastle_save_${slot}`;

function storage(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function saveToSlot(slot: number, w: CampaignWorld, appearance: CharacterAppearance = DEFAULT_APPEARANCE): boolean {
  const s = storage();
  if (!s) return false;
  try {
    s.setItem(slotKey(slot), JSON.stringify(serializeWorld(w, appearance)));
    return true;
  } catch {
    return false;
  }
}

function migrate(data: SaveData): SaveData | null {
  if (data.schemaVersion === 1) {
    return { ...data, schemaVersion: SAVE_VERSION, appearance: { ...DEFAULT_APPEARANCE } };
  }
  if (data.schemaVersion === SAVE_VERSION) {
    return { ...data, appearance: data.appearance ?? { ...DEFAULT_APPEARANCE } };
  }
  return null;
}

export function loadFromSlot(slot: number): SaveData | null {
  const s = storage();
  if (!s) return null;
  try {
    const raw = s.getItem(slotKey(slot));
    if (!raw) return null;
    return migrate(JSON.parse(raw) as SaveData);
  } catch {
    return null;
  }
}

export function slotInfo(slot: number): { day: number; gold: number; date: string } | null {
  const data = loadFromSlot(slot);
  if (!data) return null;
  const day = Math.floor(data.clock.totalMinutes / 1440) + 1;
  return { day, gold: Math.floor(data.player.gold), date: `Day ${day}` };
}

export function exportSaveJson(w: CampaignWorld, appearance: CharacterAppearance = DEFAULT_APPEARANCE): string {
  return JSON.stringify(serializeWorld(w, appearance));
}

export function importSaveJson(json: string): SaveData | null {
  try {
    const data = JSON.parse(json) as SaveData;
    if (typeof data.seed !== 'number' || !Array.isArray(data.parties)) return null;
    return migrate(data);
  } catch {
    return null;
  }
}
