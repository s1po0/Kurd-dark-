import type { CampaignWorld } from '../campaign/world';
import type { Party } from '../core/types';
import type { BattleResult, BattleForce } from './battleSim';
import { troop } from '../../data/troops';
import { grantBattleXp } from '../troops/party';

export function forceFromParty(p: Party, color: number, isPlayer: boolean, tactics = 0, leadership = 1): BattleForce {
  return {
    name: p.name,
    color,
    troops: p.troops.map((s) => ({ ...s })),
    leaderName: p.leaderName,
    tactics,
    leadership,
    isPlayer,
  };
}

export interface AftermathSummary {
  playerWon: boolean;
  loot: number;
  renown: number;
  playerLosses: number;
  enemyLosses: number;
  prisoners: number;
  heroXp: number;
  heroLevel: number;
  levelUp: boolean;
}

export function applyBattleResult(world: CampaignWorld, enemy: Party, result: BattleResult): AftermathSummary {
  const player = world.playerParty;
  const playerWon = result.winner === 0;
  const heroXp = result.playerKills * 25 + (playerWon ? 60 : 10);
  const levelBefore = world.player.level;
  world.player.xp += heroXp;
  while (world.player.xp >= world.player.level * 100) {
    world.player.xp -= world.player.level * 100;
    world.player.level++;
  }
  const levelUp = world.player.level > levelBefore;
  if (levelUp) world.addLog(`You reached level ${world.player.level}!`);

  player.troops = result.survivors[0];
  enemy.troops = result.survivors[1];
  grantBattleXp(world, result.kills[0], playerWon);
  const woundedCount = Math.floor(result.losses[0] * 0.3);
  if (woundedCount > 0) {
    const tid = player.troops[0]?.troopId ?? 'tribal_recruit';
    const existing = player.wounded.find((s) => s.troopId === tid);
    if (existing) existing.count += woundedCount;
    else player.wounded.push({ troopId: tid, count: woundedCount, xp: 0 });
  }

  let wageSum = 0;
  for (const s of enemy.troops) wageSum += troop(s.troopId).wage * s.count;
  wageSum += result.losses[1] * 4;
  const loot = playerWon ? Math.round(wageSum * 3 * world.rng.range(0.8, 1.3) * 0.35) : 0;
  const renown = playerWon ? 10 + Math.floor(result.losses[1] / 2) : -5;

  let prisoners = 0;
  if (playerWon) {
    prisoners = Math.floor(result.losses[1] * 0.25);
    if (prisoners > 0 && enemy.troops.length > 0) {
      const tid = enemy.troops[0].troopId;
      const existing = player.prisoners.find((s) => s.troopId === tid);
      if (existing) existing.count += prisoners;
      else player.prisoners.push({ troopId: tid, count: prisoners, xp: 0 });
    }
    world.player.gold += loot;
    world.player.renown += renown;
    player.morale = Math.min(100, player.morale + 4);
    world.player.lastVictoryDay = world.clock.dayIndex;
    world.addLog(`Victory over ${enemy.name}! Loot ${loot} gold, +${renown} renown, ${prisoners} prisoners. You lost ${result.losses[0]}.`);
    if (enemy.troops.length === 0) world.destroyParty(enemy.id);
    else {
      enemy.encounterCooldown = 240;
      const away = world.terrain.randomLandPoint(world.rng, enemy.pos, 25);
      world.orderMove(enemy.id, away);
    }
  } else {
    world.player.renown = Math.max(0, world.player.renown + renown);
    player.morale = Math.max(0, player.morale - 6);
    world.addLog(`Defeated by ${enemy.name}. You lost ${result.losses[0]} troops, −5 renown.`);
    player.encounterCooldown = 240;
    const away = world.terrain.randomLandPoint(world.rng, player.pos, 15);
    world.orderMove(player.id, away);
    enemy.encounterCooldown = 240;
  }

  return {
    playerWon,
    loot,
    heroXp,
    heroLevel: world.player.level,
    levelUp,
    renown,
    playerLosses: result.losses[0],
    enemyLosses: result.losses[1],
    prisoners,
  };
}
