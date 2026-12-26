import { CampaignWorld } from '../src/campaign/world';
import { Rng } from '../src/core/rng';
import { Terrain } from '../src/campaign/terrain';
import { Biome } from '../src/core/types';
import { autoResolve, partySize } from '../src/battle/autoResolve';
import { BattleSim, type BattleForce } from '../src/battle/battleSim';
import { applyBattleResult } from '../src/battle/aftermath';
import { priceOf, trade, cargoCap, cargoUsed, dailyEconomy } from '../src/economy/market';
import { dailyTroops, recruit, upgradeStack, sellPrisoners, recruitPrisoners, partyCap, dailyWage, grantBattleXp } from '../src/troops/party';
import { dailyDiplomacy, grantFief, playerOfferPeace, siegeAssault } from '../src/diplomacy/diplomacy';
import { serializeWorld, restoreWorld, saveToSlot, loadFromSlot, exportSaveJson, importSaveJson } from '../src/core/save';
import { localize, setLang, getLang } from '../src/ui/i18n';
import { GOODS } from '../data/goods';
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

console.log('smoke: KurdCastle M7');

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
check('15 initial parties (player + 3 bandits + 10 lords + caravan)', world.parties.length === 15);
check('player has 8 recruits', partySize(world.playerParty) === 8);
check('settlements on land', world.settlements.every((s) => !world.terrain.isWater(s.pos.x, s.pos.y)));
check('clock starts 1 Spring 1071', world.clock.dateLabel === '1 Spring 1071');
check('clock starts 08:00', world.clock.timeOfDay === '08:00');

const target = { ...world.settlements[3].pos };
const ordered = world.orderMove(world.player.partyId, target);
check('move order accepted (A* path found)', ordered);

let encounters = 0;
let guard = 0;
const startDay = world.clock.dayIndex;
const b0 = world.parties.find((p) => p.kind === 'bandit')!;
b0.pos = { x: world.playerParty.pos.x + 1, y: world.playerParty.pos.y };
b0.prevPos = { ...b0.pos };
b0.encounterCooldown = 0;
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
    troops: [{ troopId: 'looter', count: 12, xp: 0 }], prisoners: [], wounded: [], inventory: {},
    gold: 0, morale: 50, leaderName: 'T', aiState: 'patrol', aiTimer: 0, encounterCooldown: 0, speedCache: 0,
    personality: null, objective: null,
  };
}
const r1 = autoResolve(fakeParty(1), fakeParty(2), new Rng(7));
const r2 = autoResolve(fakeParty(1), fakeParty(2), new Rng(7));
check('auto-resolve deterministic', JSON.stringify(r1) === JSON.stringify(r2));

function forceFrom(p: Party, isPlayer: boolean): BattleForce {
  return {
    name: p.name,
    color: 0x9a3b3b,
    troops: p.troops.map((s) => ({ ...s })),
    leaderName: p.leaderName,
    tactics: 0,
    leadership: 1,
    isPlayer,
  };
}

const wb = new CampaignWorld(1071);
const banditB = wb.parties.find((p) => p.kind === 'bandit')!;
const fa = forceFrom(wb.playerParty, true);
const fb = forceFrom(banditB, false);

function runBattle(seed: number, ticks: number): { sim: BattleSim; sawRout: boolean } {
  const sim = new BattleSim(seed, fa, fb, Biome.Plains);
  sim.setOrder(0, 'inf', 'charge');
  sim.setOrder(0, 'arch', 'charge');
  sim.setOrder(0, 'cav', 'charge');
  let sawRout = false;
  for (let i = 0; i < ticks && sim.status === 'running'; i++) {
    sim.tick();
    if (!sawRout && sim.units.some((u) => u.state === 'rout')) sawRout = true;
  }
  return { sim, sawRout };
}

const run1 = runBattle(99, 6000);
const run2 = runBattle(99, 6000);
check('real-time battle resolves', run1.sim.status === 'ended');
check('battle deterministic', JSON.stringify(run1.sim.getResult()) === JSON.stringify(run2.sim.getResult()));
check('morale rout mechanics fire', run1.sawRout);
const resB = run1.sim.getResult()!;
const initA = fa.troops.reduce((a, s) => a + s.count, 0);
const initB = fb.troops.reduce((a, s) => a + s.count, 0);
const survA = resB.survivors[0].reduce((a, s) => a + s.count, 0);
const survB = resB.survivors[1].reduce((a, s) => a + s.count, 0);
check('survivors + losses = initial', survA + resB.losses[0] === initA && survB + resB.losses[1] === initB);
check('winner has survivors', (resB.winner === 0 ? survA : survB) > 0);

const simP = new BattleSim(5, fa, fb, Biome.Plains);
const pu = simP.units[simP.playerUnitId];
const px0 = pu.x;
const pz0 = pu.z;
simP.playerInput.mx = 1;
simP.playerInput.mz = 0;
for (let i = 0; i < 20; i++) simP.tick();
check('player direct control moves unit', Math.abs(pu.x - px0) > 1 || Math.abs(pu.z - pz0) > 1);

const wa = new CampaignWorld(1071);
const ea = wa.parties.find((p) => p.kind === 'bandit')!;
const simA = new BattleSim(99, forceFrom(wa.playerParty, true), forceFrom(ea, false), Biome.Plains);
for (const g of ['inf', 'arch', 'cav'] as const) simA.setOrder(0, g, 'charge');
let nA = 0;
while (simA.status === 'running' && nA++ < 6000) simA.tick();
const resA = simA.getResult()!;
const goldBefore = wa.player.gold;
const sum = applyBattleResult(wa, ea, resA);
const survAfter = resA.survivors[0].reduce((a, s) => a + s.count, 0);
check('aftermath applies survivors to party', partySize(wa.playerParty) === survAfter);
check('aftermath summary consistent', sum.playerLosses === resA.losses[0] && sum.enemyLosses === resA.losses[1]);
check('aftermath gold/renown move correctly', sum.playerWon ? wa.player.gold > goldBefore && wa.player.renown > 0 : wa.player.renown === 0);

const we = new CampaignWorld(1071);
const grainVillage = we.settlements.find((s) => s.produces === 'grain')!;
const someTown = we.settlements.find((s) => s.kind === 'town')!;
check('prices within clamp', GOODS.every((g) => {
  const p = priceOf(grainVillage, g.id);
  return p >= g.base * 0.4 && p <= g.base * 2.5;
}));
let gd = 0;
while (we.clock.dayIndex < 30 && gd++ < 2000) {
  we.advanceGameMinutes(60);
  if (we.pendingEncounter) we.resolveEncounter('fight');
}
check('grain cheaper in producing village than town', priceOf(grainVillage, 'grain') < priceOf(someTown, 'grain'));
check('faction taxes accumulate', we.factionGold[1] > 500);
grainVillage.stocks.grain = 60;
const pBefore = priceOf(grainVillage, 'grain');
we.player.gold = 500;
const gold0 = we.player.gold;
const rb = trade(we, grainVillage.id, 'grain', 5);
check('buy works (gold down, inventory up)', rb.ok && we.player.gold < gold0 && (we.player.inventory.grain ?? 0) === 5);
check('buying raises local price', priceOf(grainVillage, 'grain') >= pBefore);
we.player.gold = 100000;
trade(we, grainVillage.id, 'grain', cargoCap(we) + 50);
check('cargo cap enforced', cargoUsed(we) <= cargoCap(we));
const invBeforeSell = we.player.inventory.grain ?? 0;
const rs2 = trade(we, grainVillage.id, 'grain', -3);
check('sell works (gold up, inventory down)', rs2.ok && (we.player.inventory.grain ?? 0) === invBeforeSell - 3);
const starved = we.settlements[0];
starved.food = -10;
const pros0 = starved.prosperity;
dailyEconomy(we);
check('starvation decays prosperity', starved.prosperity < pros0);
const caravan = we.parties.find((p) => p.kind === 'caravan');
check('caravan traded or carries goods', !caravan || caravan.gold !== 800 || Object.values(caravan.inventory).some((n) => n > 0));

check('battle records kills per troop', typeof resB.kills[0] === 'object' && typeof resB.kills[1] === 'object');
const wx = new CampaignWorld(1071);
grantBattleXp(wx, { tribal_recruit: 3 }, true);
check('xp grant formula (kills+survived+victory)', wx.playerParty.troops[0].xp > 0 && wx.player.xp > 0);

const wu = new CampaignWorld(1071);
wu.player.gold = 500;
wu.playerParty.troops[0].xp = 200;
const ru = upgradeStack(wu, 'tribal_recruit', 'mountain_spearman');
check('upgrade applies with xp+gold', ru.ok && wu.playerParty.troops[0].troopId === 'mountain_spearman' && wu.player.gold === 475);
check('upgrade blocked without xp', !upgradeStack(wu, 'mountain_spearman', 'zagros_guard').ok);

const wr = new CampaignWorld(1071);
wr.player.gold = 500;
wr.settlements[9].recruitPool = [{ troopId: 'tribal_recruit', count: 6, xp: 0 }];
const rr = recruit(wr, 9, 'tribal_recruit', 2);
check('recruit works (pool down, troops up)', rr.ok && partySize(wr.playerParty) === 10);
wr.playerParty.troops[0].count = partyCap(wr);
const rr2 = recruit(wr, 9, 'tribal_recruit', 1);
check('recruit blocked at party cap', !rr2.ok && rr2.reason === 'cap');

const ww = new CampaignWorld(1071);
ww.player.gold = 1000;
const wage = dailyWage(ww.playerParty);
dailyTroops(ww);
check('wages paid daily', ww.player.gold === 1000 - wage);
ww.player.gold = 0;
const m0 = ww.playerParty.morale;
dailyTroops(ww);
check('unpaid wages + no food hurt morale', ww.playerParty.morale < m0);
ww.playerParty.troops[0].count = 40;
ww.playerParty.morale = 20;
dailyTroops(ww);
check('low morale causes desertion', ww.playerParty.troops[0].count === 38);
ww.playerParty.wounded = [{ troopId: 'tribal_recruit', count: 10, xp: 0 }];
ww.playerParty.troops[0].count = 10;
ww.playerParty.morale = 60;
ww.player.gold = 1000;
const beforeHeal = partySize(ww.playerParty);
dailyTroops(ww);
check('wounded recover into troops', partySize(ww.playerParty) === beforeHeal + 2 && ww.playerParty.wounded[0].count === 8);
ww.playerParty.prisoners = [{ troopId: 'looter', count: 4, xp: 0 }];
const g0 = ww.player.gold;
const sold = sellPrisoners(ww);
check('sell prisoners for gold', sold === 72 && ww.player.gold === g0 + 72 && ww.playerParty.prisoners.length === 0);
ww.playerParty.prisoners = [{ troopId: 'looter', count: 4, xp: 0 }];
ww.playerParty.morale = 60;
const m1 = ww.playerParty.morale;
const rp = recruitPrisoners(ww, 'looter', 2);
check('recruit bandit prisoners (morale -5)', rp.ok && ww.playerParty.morale === m1 - 5);

const wl = new CampaignWorld(1071);
check('10 AI lords spawned', wl.parties.filter((p) => p.kind === 'lord').length === 10);
check('lords have personalities', wl.parties.filter((p) => p.kind === 'lord').every((p) => p.personality !== null));
let ld = 0;
while (wl.clock.dayIndex < 90 && ld++ < 4000) {
  wl.advanceGameMinutes(60);
  if (wl.pendingEncounter) wl.resolveEncounter('flee');
}
check('AI diplomacy: wars declared over 90 days', wl.log.some((l) => l.text.includes('declare war')));
check('lords acted (raid/siege/engage/recruit states seen)', wl.log.some((l) => l.text.includes('raided') || l.text.includes('siege') || l.text.includes('captured')) || wl.parties.some((p) => p.kind === 'lord' && p.aiState !== 'patrol'));

const wrd = new CampaignWorld(1071);
const raider = wrd.parties.find((p) => p.kind === 'lord' && p.factionId === 0)!;
const targetVillage = wrd.settlements.find((s) => s.factionId === 4 && s.kind === 'village')!;
raider.objective = { kind: 'raid', sid: targetVillage.id, startDay: 0, hours: 0 };
raider.pos = { x: targetVillage.pos.x + 1, y: targetVillage.pos.y };
raider.prevPos = { ...raider.pos };
const prosBefore = targetVillage.prosperity;
for (let i = 0; i < 7; i++) wrd.advanceGameMinutes(60);
check('raid damages village prosperity', targetVillage.prosperity <= prosBefore - 150 && targetVillage.raidedUntilDay >= wrd.clock.dayIndex);

const wsg = new CampaignWorld(1071);
const besieger = wsg.parties.find((p) => p.kind === 'lord' && p.factionId === 0)!;
for (const t of besieger.troops) t.count *= 40;
const castle = wsg.settlements.find((s) => s.factionId === 4 && s.kind === 'castle')!;
siegeAssault(wsg, besieger, castle);
check('overwhelming siege captures settlement', castle.factionId === 0 && wsg.log.some((l) => l.text.includes('captured')));

const wmc = new CampaignWorld(1071);
wmc.player.mercenaryOf = 1;
wmc.factionGold[1] = 1000;
const mg0 = wmc.player.gold;
dailyDiplomacy(wmc);
check('mercenary contract pays daily', wmc.player.gold > mg0);

const wff = new CampaignWorld(1071);
wff.player.vassalOf = 2;
wff.player.renown = 250;
wff.playerRelations[2] = 40;
const fief = grantFief(wff, 2);
check('fief granted to player', fief !== null && fief.factionId === -1);
const fg0 = wff.player.gold;
dailyEconomy(wff);
check('player fief pays taxes', wff.player.gold > fg0);

const whs = new CampaignWorld(1071);
whs.playerWars[0] = true;
const lord0 = whs.parties.find((p) => p.kind === 'lord' && p.factionId === 0)!;
check('player war makes lords hostile', whs.hostile(whs.playerParty, lord0));
whs.playerWars[3] = true;
whs.playerWarDays[3] = 40;
check('peace offer accepted after long war', playerOfferPeace(whs, 3) && !whs.playerWars[3]);

const wsv = new CampaignWorld(1071);
wsv.advanceGameMinutes(60 * 24 * 5);
const save = serializeWorld(wsv);
const wrs = restoreWorld(save);
wsv.advanceGameMinutes(60 * 24 * 3);
wrs.advanceGameMinutes(60 * 24 * 3);
check('save/restore roundtrip identical sim', JSON.stringify(serializeWorld(wsv)) === JSON.stringify(serializeWorld(wrs)));
const json = exportSaveJson(wsv);
const imported = importSaveJson(json);
check('export/import save json', imported !== null && imported.seed === wsv.seed);
check('import rejects bad json', importSaveJson('{bad') === null && importSaveJson('{"schemaVersion":99}') === null);
const v1 = JSON.parse(json) as Record<string, unknown>;
v1.schemaVersion = 1;
delete v1.appearance;
const migrated = importSaveJson(JSON.stringify(v1));
check('v1 save migrates to v2 with default appearance', migrated !== null && migrated.schemaVersion === 2 && migrated.appearance.gender === 'male');
check('slot storage safe without localStorage', saveToSlot(0, wsv) === false && loadFromSlot(0) === null);

setLang('ku');
check('ku translation: menu', localize('Save Game') === 'پاشەکەوتکردن');
check('ku translation: battle', localize('Charge') === 'هێرش' && localize('Victory!') === 'سەرکەوتن!');
check('ku leaves element ids intact', localize('id="rp-tribal_recruit-1"') === 'id="rp-tribal_recruit-1"');
check('ku leaves css intact', localize('linear-gradient(#1a1410f2,#1a1410cc)') === 'linear-gradient(#1a1410f2,#1a1410cc)');
setLang('en');
check('language switch back to en', getLang() === 'en' && localize('Save Game') === 'Save Game');

const wlong = new CampaignWorld(1071);
let ld2 = 0;
while (wlong.clock.dayIndex < 180 && ld2++ < 9000) {
  wlong.advanceGameMinutes(60);
  if (wlong.pendingEncounter) wlong.resolveEncounter('flee');
}
check('180-day session stable', wlong.clock.dayIndex >= 180);
check('parties bounded (<=40)', wlong.parties.length <= 40);
check('prosperity in [0,1000]', wlong.settlements.every((s) => s.prosperity >= 0 && s.prosperity <= 1000));
check('gold finite everywhere', Number.isFinite(wlong.player.gold) && wlong.factionGold.every((g) => Number.isFinite(g)));
check('bandit packs respawn', wlong.parties.filter((p) => p.kind === 'bandit').length >= 1);
check('town/castle recruit pools (tier 2)', wlong.settlements.some((s) => s.kind !== 'village' && s.recruitPool.length > 0));

if (failures > 0) {
  console.error(`smoke: ${failures} failure(s)`);
  process.exit(1);
}
console.log('smoke: ALL PASS');
