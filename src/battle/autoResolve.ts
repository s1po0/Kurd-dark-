import type { Party, TroopStack } from '../core/types';
import type { Rng } from '../core/rng';
import { troop } from '../../data/troops';

export interface AutoResolveResult {
  winnerId: number;
  loserId: number;
  winnerLosses: number;
  loserLosses: number;
  lootGold: number;
  prisoners: TroopStack[];
  renownDelta: number;
}

export function partySize(p: Party): number {
  let n = 0;
  for (const s of p.troops) n += s.count;
  return n;
}

export function partyPower(p: Party, tactics = 0): number {
  let power = 0;
  for (const s of p.troops) {
    const t = troop(s.troopId);
    power += t.tier * t.tier * s.count;
  }
  return power * (1 + tactics * 0.03);
}

function applyLosses(p: Party, fraction: number, rng: Rng): number {
  let lost = 0;
  for (const s of p.troops) {
    const n = Math.min(s.count, Math.round(s.count * fraction * rng.range(0.8, 1.2)));
    s.count -= n;
    lost += n;
  }
  p.troops = p.troops.filter((s) => s.count > 0);
  return lost;
}

export function autoResolve(a: Party, b: Party, rng: Rng, tacticsA = 0, tacticsB = 0): AutoResolveResult {
  const pa = partyPower(a, tacticsA);
  const pb = partyPower(b, tacticsB);
  const aWins = rng.next() < pa / (pa + pb || 1);
  const winner = aWins ? a : b;
  const loser = aWins ? b : a;

  const winnerLosses = applyLosses(winner, rng.range(0.1, 0.35), rng);
  const loserLosses = applyLosses(loser, rng.range(0.4, 0.8), rng);
  for (const s of winner.troops) s.xp += 30;
  for (const s of loser.troops) s.xp += 10;

  let wageSum = 0;
  for (const s of loser.troops) wageSum += troop(s.troopId).wage * s.count;
  wageSum += loserLosses * 4;
  const lootGold = Math.round(wageSum * 3 * rng.range(0.8, 1.3) * 0.35);

  const prisoners: TroopStack[] = [];
  const captured = Math.floor(loserLosses * 0.25);
  if (captured > 0 && loser.troops.length > 0) {
    const src = loser.troops[0];
    prisoners.push({ troopId: src.troopId, count: Math.min(captured, src.count + captured), xp: 0 });
  }

  winner.gold += lootGold;
  const renownDelta = winner.kind === 'player' ? 10 + Math.floor(partySize(loser) / 2) : 0;

  return {
    winnerId: winner.id,
    loserId: loser.id,
    winnerLosses,
    loserLosses,
    lootGold,
    prisoners,
    renownDelta,
  };
}
