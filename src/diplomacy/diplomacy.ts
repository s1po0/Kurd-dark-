import type { CampaignWorld } from '../campaign/world';
import type { Party, Settlement, TroopStack } from '../core/types';
import { autoResolve, partyPower, partySize } from '../battle/autoResolve';
import { BANDIT_FACTION, PLAYER_FACTION } from '../../data/factions';

export interface Personality {
  aggression: number;
  honor: number;
  greed: number;
}

export interface Objective {
  kind: 'raid' | 'siege';
  sid: number;
  startDay: number;
  hours: number;
}

export function initDiplomacy(world: CampaignWorld): void {
  const n = world.factions.length;
  world.playerRelations = world.factions.map(() => 0);
  world.playerWars = world.factions.map(() => false);
  world.playerWarDays = world.factions.map(() => 0);
  world.warDays = Array.from({ length: n }, () => Array<number>(n).fill(0));
  world.truceUntil = Array.from({ length: n }, () => Array<number>(n).fill(-1));
}

export function declareWar(world: CampaignWorld, a: number, b: number): void {
  world.setRelation(a, b, 'war');
  world.warDays[a][b] = 0;
  world.warDays[b][a] = 0;
  world.addLog(`${world.factions[a].name} declare war on ${world.factions[b].name}!`);
}

export function playerDeclareWar(world: CampaignWorld, f: number): void {
  world.playerWars[f] = true;
  world.playerWarDays[f] = 0;
  world.playerRelations[f] = Math.max(-100, world.playerRelations[f] - 40);
  world.addLog(`You declare war on ${world.factions[f].name}!`);
}

export function playerOfferPeace(world: CampaignWorld, f: number): boolean {
  const acceptable = world.playerWarDays[f] > 30 || world.playerRelations[f] > -50;
  if (acceptable) {
    world.playerWars[f] = false;
    world.playerRelations[f] = Math.min(100, world.playerRelations[f] + 10);
    world.addLog(`${world.factions[f].name} accept peace with you.`);
  } else {
    world.addLog(`${world.factions[f].name} reject your peace offer.`);
  }
  return acceptable;
}

export function dailyDiplomacy(world: CampaignWorld): void {
  const n = world.factions.length;
  const day = world.clock.dayIndex;
  for (let i = 0; i < n; i++) {
    if (i === BANDIT_FACTION) continue;
    for (let j = i + 1; j < n; j++) {
      if (j === BANDIT_FACTION) continue;
      const rel = world.relations[i][j];
      if (rel === 'war') {
        world.warDays[i][j]++;
        world.warDays[j][i]++;
        if (world.warDays[i][j] > 90 && world.rng.chance(0.1)) {
          world.setRelation(i, j, 'truce');
          world.truceUntil[i][j] = day + 30;
          world.truceUntil[j][i] = day + 30;
          world.warDays[i][j] = 0;
          world.warDays[j][i] = 0;
          world.addLog(`${world.factions[i].name} and ${world.factions[j].name} sign a 30-day truce.`);
        }
      } else if (rel === 'truce') {
        if (day >= world.truceUntil[i][j]) {
          world.setRelation(i, j, 'peace');
          world.addLog(`Truce ends: ${world.factions[i].name} and ${world.factions[j].name} at peace.`);
        }
      } else if (rel === 'peace') {
        const heat = (world.factions[i].aggression + world.factions[j].aggression) / 2;
        if (world.rng.chance(0.015 * heat)) declareWar(world, i, j);
      }
    }
  }

  for (let f = 0; f < n; f++) {
    if (world.playerWars[f]) world.playerWarDays[f]++;
  }

  const merc = world.player.mercenaryOf;
  if (merc !== null) {
    const pay = 20 + Math.floor(world.player.renown / 10);
    if (world.factionGold[merc] >= pay) {
      world.factionGold[merc] -= pay;
      world.player.gold += pay;
    } else {
      world.player.mercenaryOf = null;
      world.addLog(`${world.factions[merc].name} cannot pay your contract. You are free again.`);
    }
  }
  const liege = world.player.vassalOf;
  if (liege !== null) {
    world.playerRelations[liege] = Math.min(100, world.playerRelations[liege] + 0.2);
  }
}

function garrisonPower(s: Settlement): number {
  let p = 0;
  for (const g of s.garrison) {
    const tier = g.troopId.includes('guard') || g.troopId.includes('sergeant') ? 3 : 2;
    p += tier * tier * g.count;
  }
  return p * (s.kind === 'village' ? 1 : 1.5);
}

function enemyOf(world: CampaignWorld, p: Party, s: Settlement): boolean {
  if (s.factionId === p.factionId) return false;
  if (s.factionId === PLAYER_FACTION) return world.playerWars[p.factionId];
  if (p.factionId === PLAYER_FACTION) return world.playerWars[s.factionId];
  return world.relations[p.factionId][s.factionId] === 'war';
}

export function lordHourly(world: CampaignWorld, p: Party): void {
  const meta = p.personality;
  if (!meta) return;
  const myPower = partyPower(p);
  const size = partySize(p);
  const day = world.clock.dayIndex;

  if (p.objective) {
    const s = world.settlements[p.objective.sid];
    const d = Math.hypot(s.pos.x - p.pos.x, s.pos.y - p.pos.y);
    if (p.objective.kind === 'raid') {
      if (d < 2.5) {
        p.objective.hours++;
        if (p.objective.hours >= 6) {
          const before = s.prosperity;
          s.prosperity = Math.max(0, s.prosperity - 150);
          p.gold += Math.floor(before * 0.4);
          s.raidedUntilDay = day + 3;
          if (s.factionId === PLAYER_FACTION) {
            world.playerRelations[p.factionId] = Math.max(-100, world.playerRelations[p.factionId] - 20);
          }
          world.addLog(`${p.name} raided ${s.name}! Prosperity −150.`);
          p.objective = null;
          p.aiState = 'patrol';
        }
      } else {
        world.orderMove(p.id, { ...s.pos });
      }
      return;
    }
    if (day - p.objective.startDay >= 2) {
      siegeAssault(world, p, s);
      return;
    }
    if (d > 3) world.orderMove(p.id, { ...s.pos });
    p.aiState = 'siege';
    return;
  }

  let bestValue = 0.2;
  let bestAct = 'patrol';
  let bestSid = -1;
  let bestPid = -1;

  const targetSize = 40 + meta.aggression * 60;
  if (size < targetSize) {
    for (const s of world.settlements) {
      if (s.factionId !== p.factionId || s.kind === 'village') continue;
      const d = Math.hypot(s.pos.x - p.pos.x, s.pos.y - p.pos.y);
      if (d < 3 && world.factionGold[p.factionId] > 200) {
        const value = 0.6 + meta.greed * 0.2;
        if (value > bestValue) {
          bestValue = value;
          bestAct = 'recruit';
          bestSid = s.id;
        }
      }
    }
  }

  for (const s of world.settlements) {
    if (!enemyOf(world, p, s)) continue;
    const d = Math.hypot(s.pos.x - p.pos.x, s.pos.y - p.pos.y);
    if (d > 120) continue;
    const gp = garrisonPower(s);
    const risk = gp / Math.max(1, myPower);
    if (s.kind === 'village') {
      const value = s.prosperity * 0.01 + s.prosperity * 0.4 * 0.002 - d * 0.02 - risk * 2 * (1 - meta.aggression);
      if (value > bestValue) {
        bestValue = value;
        bestAct = 'raid';
        bestSid = s.id;
      }
    } else if (myPower >= 2 * gp) {
      const value = (s.prosperity * 0.01 + 20) * 1.5 - d * 0.02 - risk * (1 - meta.aggression);
      if (value > bestValue) {
        bestValue = value;
        bestAct = 'siege';
        bestSid = s.id;
      }
    }
  }

  for (const other of world.parties) {
    if (other.id === p.id || !world.hostile(p, other)) continue;
    const d = Math.hypot(other.pos.x - p.pos.x, other.pos.y - p.pos.y);
    if (d > 12) continue;
    if (myPower > partyPower(other) * 1.1) {
      const value = 1 + meta.aggression - d * 0.05;
      if (value > bestValue) {
        bestValue = value;
        bestAct = 'engage';
        bestPid = other.id;
      }
    }
  }

  if (bestAct === 'recruit') {
    const cost = 150;
    world.factionGold[p.factionId] -= cost;
    const culture = world.factions[p.factionId].culture;
    const tid = culture === 'kurdish' ? 'mountain_spearman' : 'spear_levy';
    const existing = p.troops.find((t) => t.troopId === tid);
    if (existing) existing.count += 10;
    else p.troops.push({ troopId: tid, count: 10, xp: 0 });
    p.aiState = 'recruit';
    return;
  }
  if (bestAct === 'raid') {
    p.objective = { kind: 'raid', sid: bestSid, startDay: day, hours: 0 };
    p.aiState = 'raid';
    world.orderMove(p.id, { ...world.settlements[bestSid].pos });
    return;
  }
  if (bestAct === 'siege') {
    p.objective = { kind: 'siege', sid: bestSid, startDay: day, hours: 0 };
    p.aiState = 'siege';
    world.orderMove(p.id, { ...world.settlements[bestSid].pos });
    world.addLog(`${p.name} begins siege of ${world.settlements[bestSid].name}.`);
    return;
  }
  if (bestAct === 'engage') {
    p.aiState = 'engage';
    world.orderMove(p.id, { ...world.parties.find((x) => x.id === bestPid)!.pos });
    return;
  }

  p.aiState = 'patrol';
  if (!p.target) {
    let nearestEnemy: Settlement | null = null;
    let nearestD = Infinity;
    for (const s of world.settlements) {
      if (!enemyOf(world, p, s)) continue;
      const d = Math.hypot(s.pos.x - p.pos.x, s.pos.y - p.pos.y);
      if (d < nearestD) {
        nearestD = d;
        nearestEnemy = s;
      }
    }
    if (nearestEnemy && meta.aggression > 0.4) {
      world.orderMove(p.id, { ...nearestEnemy.pos });
      p.aiState = 'advance';
      return;
    }
    const own = world.settlements.filter((s) => s.factionId === p.factionId);
    if (own.length > 0) {
      p.aiTimer = (p.aiTimer + 1) % own.length;
      world.orderMove(p.id, { ...own[p.aiTimer].pos });
    }
  }
}

export function siegeAssault(world: CampaignWorld, attacker: Party, s: Settlement): void {
  const defender: Party = {
    id: -1,
    kind: 'lord',
    name: `${s.name} garrison`,
    factionId: s.factionId,
    pos: { ...s.pos },
    prevPos: { ...s.pos },
    target: null,
    path: null,
    pathIndex: 0,
    troops: s.garrison.map((g) => ({ ...g })),
    prisoners: [],
    wounded: [],
    inventory: {},
    gold: 0,
    morale: 60,
    leaderName: 'Castellan',
    aiState: 'defend',
    aiTimer: 0,
    encounterCooldown: 0,
    speedCache: 0,
    personality: null,
    objective: null,
  };
  const result = autoResolve(attacker, defender, world.rng, 0, 17);
  attacker.objective = null;
  if (result.winnerId === attacker.id) {
    const oldOwner = s.factionId;
    s.factionId = attacker.factionId;
    const half: TroopStack[] = [];
    for (const t of attacker.troops) {
      const leave = Math.floor(t.count / 2);
      if (leave > 0) {
        half.push({ troopId: t.troopId, count: leave, xp: 0 });
        t.count -= leave;
      }
    }
    attacker.troops = attacker.troops.filter((t) => t.count > 0);
    s.garrison = half.length > 0 ? half : [{ troopId: 'tribal_recruit', count: 10, xp: 0 }];
    world.addLog(`${attacker.name} captured ${s.name}!`);
    if (oldOwner === PLAYER_FACTION) {
      world.addLog(`You lost your fief ${s.name}!`);
    }
  } else {
    world.addLog(`${s.name} repelled ${attacker.name}'s assault.`);
    const away = world.terrain.randomLandPoint(world.rng, attacker.pos, 20);
    world.orderMove(attacker.id, away);
  }
  attacker.aiState = 'patrol';
}

export function grantFief(world: CampaignWorld, liege: number): Settlement | null {
  const candidates = world.settlements.filter((s) => s.factionId === liege && s.kind === 'village');
  if (candidates.length === 0) return null;
  const s = candidates[0];
  s.factionId = PLAYER_FACTION;
  world.playerRelations[liege] = Math.min(100, world.playerRelations[liege] + 10);
  world.addLog(`${world.factions[liege].name} grant you the fief of ${s.name}!`);
  return s;
}
