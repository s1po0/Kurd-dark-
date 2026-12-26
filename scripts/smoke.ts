import { CampaignWorld } from '../src/campaign/world';
import { Rng } from '../src/core/rng';
import { Terrain } from '../src/campaign/terrain';
import { Biome } from '../src/core/types';
import { autoResolve, partySize } from '../src/battle/autoResolve';
import type { Party } from '../src/core/types';

let failures = 0;
function check(name: string, cond: boolean): void {
  if (cond) {
    console.log(`  PASS  ${name}`);
  } else {
    failures++;
    console.error(`  FAIL  ${name}`);
  }
}

console.log('smoke: KurdCastle M1');

const rng = new Rng(42);
const a = [rng.next(), rng.next(), rng.next()];
const rng2 = new Rng(42);
const b = [rng2.next(), rng2.next(), rng2.next()];
check('RNG deterministic', a.every((v, i) => v === b[i]));
const state = rng.getState();
const c = rng.next();
rng.setState(state);
check('RNG state save/restore', rng.next() === c);

const t1 = new Terrain(1071);
const t2 = new Terrain(1071);
let terrainSame = true;
for (let i = 0; i < t1.heights.length; i += 97) {
  if (t1.heights[i] !== t2.heights[i]) terrainSame = false;
}
check('terrain deterministic', terrainSame);

const counts = new Map<Biome, number>();
for (let i = 0; i < t1.biome.length; i++) {
  const bm = t1.biome[i] as Biome;
  counts.set(bm, (counts.get(bm) ?? 0) + 1);
}
check('biome diversity (water/plains/mountains exist)',
  (counts.get(Biome.Water) ?? 0) > 50 &&
  (counts.get(Biome.Plains) ?? 0) + (counts.get(Biome.Farmland) ?? 0) > 500 &&
  (counts.get(Biome.Mountains) ?? 0) > 100);

const world = new CampaignWorld(1071);
check('11 settlements', world.settlements.length === 11);
check('7 initial parties', world.parties.length === 7);
check('player has 8 recruits', partySize(world.playerParty) === 8);
check('settlements on land', world.settlements.every((s) => !world.terrain.isWater(s.pos.x, s.pos.y)));
check('clock starts 1 Spring 1071', world.clock.dateLabel === '1 Spring 1071');

const target = { ...world.settlements[3].pos };
const ordered = world.orderMove(world.player.partyId, target);
check('move order accepted (A* path found)', ordered);

let encounters = 0;
let guard = 0;
const startDay = world.clock.dayIndex;
while (world.clock.dayIndex < startDay + 30 && guard++ < 4000) {
  world.advanceGameMinutes(30);
  if (world.pendingEncounter) {
    encounters++;
    world.resolveEncounter('fight');
  }
}
check('30 game-days simulated', world.clock.dayIndex >= startDay + 30);
check('encounters fired during sim', encounters > 0);
check('no NaN positions', world.parties.every((p) => Number.isFinite(p.pos.x) && Number.isFinite(p.pos.y)));
check('AI parties moved', world.parties.some((p) => p.kind !== 'player' && (p.pos.x !== p.prevPos.x || p.pos.y !== p.prevPos.y || p.target !== null)));
check('village recruit pools refreshed', world.settlements.some((s) => s.kind === 'village' && s.recruitPool.length > 0));

const w2 = new CampaignWorld(1071);
const dest = { ...w2.settlements[0].pos };
w2.orderMove(w2.player.partyId, dest);
let moved = false;
for (let i = 0; i < 60 * 24 * 12 && !moved; i++) {
  w2.stepMinute();
  if (w2.pendingEncounter) w2.resolveEncounter('flee');
  if (Math.hypot(w2.playerParty.pos.x - dest.x, w2.playerParty.pos.y - dest.y) < 2.5) moved = true;
}
check('player party reaches ordered destination', moved);

const w3 = new CampaignWorld(1071);
const bandit = w3.parties.find((p) => p.kind === 'bandit')!;
bandit.pos = { x: w3.playerParty.pos.x + 0.5, y: w3.playerParty.pos.y };
bandit.prevPos = { ...bandit.pos };
bandit.encounterCooldown = 0;
w3.stepMinute();
check('contact triggers pending encounter', w3.pendingEncounter !== null && w3.pendingEncounter.enemyId === bandit.id);
const res = w3.resolveEncounter('fight');
check('encounter resolves with outcome', res.outcome === 'victory' || res.outcome === 'defeat');

function fakeParty(id: number): Party {
  return {
    id, kind: 'bandit', name: 'Test', factionId: 5,
    pos: { x: 0, y: 0 }, prevPos: { x: 0, y: 0 }, target: null, path: null, pathIndex: 0,
    troops: [{ troopId: 'looter', count: 12, xp: 0 }], prisoners: [],
    gold: 0, morale: 50, leaderName: 'T', aiState: 'patrol', aiTimer: 0, encounterCooldown: 0, speedCache: 0,
  };
}
const r1 = autoResolve(fakeParty(1), fakeParty(2), new Rng(7));
const r2 = autoResolve(fakeParty(1), fakeParty(2), new Rng(7));
check('auto-resolve deterministic', JSON.stringify(r1) === JSON.stringify(r2));

if (failures > 0) {
  console.error(`smoke: ${failures} failure(s)`);
  process.exit(1);
}
console.log('smoke: ALL PASS');
