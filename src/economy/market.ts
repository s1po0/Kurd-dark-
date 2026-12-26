import type { CampaignWorld } from '../campaign/world';
import type { Settlement } from '../core/types';
import { GOODS, GOOD_BY_ID } from '../../data/goods';
import { partySize } from '../battle/autoResolve';

const SEASON_FACTOR = [1, 1.1, 1.2, 0.5];

export function population(s: Settlement): number {
  return s.prosperity * 2;
}

export function productionOf(s: Settlement, goodId: string): number {
  if (s.produces !== goodId) return 0;
  return s.kind === 'town' ? s.prosperity / 40 : s.prosperity / 50;
}

export function consumptionOf(s: Settlement, goodId: string): number {
  return population(s) * GOOD_BY_ID[goodId].consPerCapita;
}

export function initMarket(settlements: Settlement[]): void {
  for (const s of settlements) {
    s.stocks = {};
    for (const g of GOODS) {
      s.stocks[g.id] = consumptionOf(s, g.id) * 1.5 + productionOf(s, g.id) * 3;
    }
  }
}

export function priceOf(s: Settlement, goodId: string): number {
  const g = GOOD_BY_ID[goodId];
  const demand = consumptionOf(s, goodId);
  const supply = s.stocks[goodId] ?? 0;
  const raw = g.base * (1 + 0.6 * ((demand - supply) / (demand + supply + 1)));
  return Math.round(Math.max(g.base * 0.4, Math.min(g.base * 2.5, raw)));
}

export function cargoUsed(world: CampaignWorld): number {
  let n = 0;
  for (const k of Object.keys(world.player.inventory)) n += world.player.inventory[k];
  return n;
}

export function cargoCap(world: CampaignWorld): number {
  return 20 + partySize(world.playerParty) * 2;
}

export interface TradeResult {
  ok: boolean;
  reason?: string;
  total: number;
}

export function trade(world: CampaignWorld, settlementId: number, goodId: string, qty: number): TradeResult {
  const s = world.settlements[settlementId];
  if (!s || qty === 0) return { ok: false, reason: 'invalid', total: 0 };
  const price = priceOf(s, goodId);
  const have = world.player.inventory[goodId] ?? 0;

  if (qty > 0) {
    const affordable = Math.floor(world.player.gold / price);
    const space = cargoCap(world) - cargoUsed(world);
    const available = Math.floor(s.stocks[goodId] ?? 0);
    const n = Math.min(qty, affordable, space, available);
    if (n <= 0) {
      return { ok: false, reason: affordable <= 0 ? 'gold' : space <= 0 ? 'cargo' : 'stock', total: 0 };
    }
    const total = n * price;
    world.player.gold -= total;
    world.player.inventory[goodId] = have + n;
    s.stocks[goodId] = Math.max(0, (s.stocks[goodId] ?? 0) - n);
    world.player.skillXp.trade = (world.player.skillXp.trade ?? 0) + n;
    return { ok: true, total };
  }

  const n = Math.min(-qty, have);
  if (n <= 0) return { ok: false, reason: 'inventory', total: 0 };
  const total = Math.floor(n * price * 0.95);
  world.player.gold += total;
  world.player.inventory[goodId] = have - n;
  s.stocks[goodId] = (s.stocks[goodId] ?? 0) + n;
  world.player.skillXp.trade = (world.player.skillXp.trade ?? 0) + n;
  return { ok: true, total };
}

export function dailyEconomy(world: CampaignWorld): void {
  const season = SEASON_FACTOR[Math.floor(world.clock.month / 3)];
  for (const s of world.settlements) {
    const pop = population(s);
    s.food += (s.prosperity / 50) * season - pop / 100;
    if (s.food < 0) {
      s.prosperity = Math.max(0, s.prosperity - 5);
      for (const g of s.garrison) g.count = Math.floor(g.count * 0.98);
      s.garrison = s.garrison.filter((g) => g.count > 0);
      s.food = 0;
    } else {
      const atPeace = true;
      const raided = world.clock.dayIndex < s.raidedUntilDay;
      s.prosperity = Math.max(0, Math.min(1000, s.prosperity + 2 + (atPeace ? 1 : 0) - (raided ? 4 : 0)));
    }

    const rate = s.kind === 'town' ? 0.12 : s.kind === 'castle' ? 0.08 : 0.05;
    if (s.factionId >= 0 && s.factionId < world.factionGold.length) {
      world.factionGold[s.factionId] += s.prosperity * rate;
    } else if (s.factionId === -1) {
      world.player.gold += s.prosperity * rate;
    }

    for (const g of GOODS) {
      const delta = productionOf(s, g.id) - consumptionOf(s, g.id);
      const demand = consumptionOf(s, g.id);
      s.stocks[g.id] = Math.max(0, Math.min(demand * 6, (s.stocks[g.id] ?? 0) + delta));
    }
  }
}

export function caravanTrade(world: CampaignWorld, partyId: number, settlementId: number): void {
  const p = world.partyById(partyId);
  const s = world.settlements[settlementId];
  if (!p || !s) return;
  const inv = p.inventory;

  for (const gid of Object.keys(inv)) {
    const n = inv[gid];
    if (n <= 0) continue;
    if (priceOf(s, gid) > GOOD_BY_ID[gid].base * 1.15) {
      p.gold += Math.floor(n * priceOf(s, gid) * 0.95);
      s.stocks[gid] = (s.stocks[gid] ?? 0) + n;
      inv[gid] = 0;
    }
  }
  let cargo = Object.values(inv).reduce((a, b) => a + b, 0);
  for (const g of GOODS) {
    if (cargo >= 40) break;
    if (priceOf(s, g.id) < g.base * 0.85) {
      const n = Math.min(40 - cargo, Math.floor(p.gold / priceOf(s, g.id)), Math.floor(s.stocks[g.id] ?? 0));
      if (n <= 0) continue;
      p.gold -= n * priceOf(s, g.id);
      s.stocks[g.id] = Math.max(0, (s.stocks[g.id] ?? 0) - n);
      inv[g.id] = (inv[g.id] ?? 0) + n;
      cargo += n;
    }
  }
}
