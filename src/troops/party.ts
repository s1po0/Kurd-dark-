import type { CampaignWorld } from '../campaign/world';
import type { Party, TroopStack } from '../core/types';
import { troop } from '../../data/troops';
import { partySize } from '../battle/autoResolve';

const FOOD_GOODS = ['grain', 'fish', 'ale'];

export function partyCap(world: CampaignWorld): number {
  return 20 + world.player.skills.leadership * 5 + Math.floor(world.player.renown / 50);
}

export function stackCount(stacks: TroopStack[]): number {
  let n = 0;
  for (const s of stacks) n += s.count;
  return n;
}

export function effectiveSize(p: Party): number {
  return partySize(p) + 0.5 * stackCount(p.prisoners) + 0.5 * stackCount(p.wounded);
}

export function dailyWage(p: Party): number {
  let w = 0;
  for (const s of p.troops) w += troop(s.troopId).wage * s.count;
  return w;
}

function mergeInto(stacks: TroopStack[], troopId: string, n: number): void {
  const existing = stacks.find((s) => s.troopId === troopId);
  if (existing) existing.count += n;
  else stacks.push({ troopId, count: n, xp: 0 });
}

export function dailyTroops(world: CampaignWorld): void {
  const p = world.playerParty;
  const wage = dailyWage(p);
  if (world.player.gold >= wage) {
    world.player.gold -= wage;
  } else {
    p.morale -= 8;
    world.addLog(`Cannot pay wages (${wage} gold). Morale −8.`);
  }

  const size = partySize(p);
  const foodNeed = Math.max(1, Math.ceil(size / 10));
  let foodAvailable = 0;
  for (const g of FOOD_GOODS) foodAvailable += world.player.inventory[g] ?? 0;
  if (foodAvailable >= foodNeed) {
    let left = foodNeed;
    for (const g of FOOD_GOODS) {
      const have = world.player.inventory[g] ?? 0;
      const take = Math.min(have, left);
      if (take > 0) {
        world.player.inventory[g] = have - take;
        left -= take;
      }
      if (left <= 0) break;
    }
    p.morale += 6;
  } else {
    p.morale -= 8;
  }

  if (world.clock.dayIndex - world.player.lastVictoryDay <= 7) p.morale += 4;
  p.morale += world.player.skills.leadership * 0.5;

  const excess = effectiveSize(p) - partyCap(world);
  if (excess > 0) p.morale -= Math.ceil(excess);
  p.morale = Math.max(0, Math.min(100, p.morale));

  if (p.morale < 30 && size > 0) {
    let deserted = 0;
    for (const s of p.troops) {
      const n = Math.floor(s.count * 0.05);
      if (n > 0) {
        s.count -= n;
        deserted += n;
      }
    }
    p.troops = p.troops.filter((s) => s.count > 0);
    if (deserted > 0) world.addLog(`${deserted} troops deserted in the night (morale ${Math.round(p.morale)}).`);
  }

  const rate = 0.2 + world.player.skills.medicine * 0.02;
  for (const s of p.wounded) {
    const healed = Math.floor(s.count * rate);
    if (healed > 0) {
      s.count -= healed;
      mergeInto(p.troops, s.troopId, healed);
    }
  }
  p.wounded = p.wounded.filter((s) => s.count > 0);
}

export interface ActionResult {
  ok: boolean;
  reason?: string;
}

export function recruit(world: CampaignWorld, settlementId: number, troopId: string, n: number): ActionResult {
  const s = world.settlements[settlementId];
  const p = world.playerParty;
  if (!s) return { ok: false, reason: 'settlement' };
  const pool = s.recruitPool.find((r) => r.troopId === troopId);
  if (!pool || pool.count <= 0) return { ok: false, reason: 'pool' };
  const def = troop(troopId);
  const cost = def.tier * 12 * n;
  if (world.player.gold < cost) return { ok: false, reason: 'gold' };
  if (effectiveSize(p) + n > partyCap(world)) return { ok: false, reason: 'cap' };
  const take = Math.min(n, pool.count);
  pool.count -= take;
  s.recruitPool = s.recruitPool.filter((r) => r.count > 0);
  mergeInto(p.troops, troopId, take);
  world.player.gold -= def.tier * 12 * take;
  world.addLog(`Recruited ${take} ${def.name} at ${s.name}.`);
  return { ok: true };
}

export function upgradeStack(world: CampaignWorld, troopId: string, targetId: string): ActionResult {
  const p = world.playerParty;
  const s = p.troops.find((x) => x.troopId === troopId);
  if (!s) return { ok: false, reason: 'stack' };
  const def = troop(troopId);
  if (!def.upgrades.includes(targetId)) return { ok: false, reason: 'tree' };
  if (s.xp < def.upgradeXp) return { ok: false, reason: 'xp' };
  const cost = def.tier * 25;
  if (world.player.gold < cost) return { ok: false, reason: 'gold' };
  world.player.gold -= cost;
  s.troopId = targetId;
  s.xp = 0;
  world.addLog(`${s.count} troops upgraded to ${troop(targetId).name}.`);
  return { ok: true };
}

export function sellPrisoners(world: CampaignWorld): number {
  const p = world.playerParty;
  let gold = 0;
  for (const s of p.prisoners) gold += troop(s.troopId).tier * 18 * s.count;
  if (gold > 0) {
    world.player.gold += gold;
    world.addLog(`Sold prisoners for ${gold} gold.`);
  }
  p.prisoners = [];
  return gold;
}

export function recruitPrisoners(world: CampaignWorld, troopId: string, n: number): ActionResult {
  const p = world.playerParty;
  const s = p.prisoners.find((x) => x.troopId === troopId);
  if (!s) return { ok: false, reason: 'prisoners' };
  const def = troop(troopId);
  if (def.culture !== 'bandit') return { ok: false, reason: 'culture' };
  if (effectiveSize(p) + n > partyCap(world)) return { ok: false, reason: 'cap' };
  const take = Math.min(n, s.count);
  s.count -= take;
  p.prisoners = p.prisoners.filter((x) => x.count > 0);
  mergeInto(p.troops, troopId, take);
  p.morale = Math.max(0, p.morale - 5);
  world.addLog(`Took ${take} ${def.name} prisoners into the warband (morale −5).`);
  return { ok: true };
}

export function grantBattleXp(world: CampaignWorld, kills: Record<string, number>, won: boolean): void {
  const p = world.playerParty;
  for (const s of p.troops) {
    const k = kills[s.troopId] ?? 0;
    const gained = (k * 15 + s.count * 10 + (won ? s.count * 20 : 0)) / s.count;
    s.xp += gained;
  }
  world.player.xp += Math.floor(Object.values(kills).reduce((a, b) => a + b, 0) * 15 * 0.2 + (won ? 50 : 10));
}
