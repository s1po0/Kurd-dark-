import { Rng } from '../core/rng';
import type { TroopStack, TroopCategory, Biome } from '../core/types';
import { troop } from '../../data/troops';
import { SpatialHash } from './spatialHash';
import { formationSlots, type Formation, type Order, type Group } from './formations';

export const FIELD_SIZE = 120;
const HALF = FIELD_SIZE / 2;
const TICK = 0.1;

export interface BattleForce {
  name: string;
  color: number;
  troops: TroopStack[];
  leaderName: string;
  tactics: number;
  leadership: number;
  isPlayer: boolean;
  /** Level of the hero who leads this force (1 if absent). */
  heroLevel?: number;
}

export interface BattleUnit {
  id: number;
  side: 0 | 1;
  troopId: string;
  category: TroopCategory;
  group: Group;
  x: number;
  z: number;
  hp: number;
  maxHp: number;
  morale: number;
  state: 'fight' | 'rout' | 'dead';
  target: number;
  cooldown: number;
  retarget: number;
  kills: number;
  isPlayer: boolean;
  slot: number;
  facing: number;
}

export type HeroWeapon = 'sword' | 'spear' | 'bow';

export const HERO_WEAPONS: Record<HeroWeapon, { range: number; arc: number; mul: number; cooldown: number; stamina: number }> = {
  sword: { range: 2.4, arc: 0.3, mul: 1.2, cooldown: 0.7, stamina: 16 },
  spear: { range: 3.3, arc: 0.75, mul: 1.1, cooldown: 1.0, stamina: 20 },
  bow: { range: 30, arc: 0.97, mul: 0.8, cooldown: 1.5, stamina: 24 },
};

export interface BattleFx {
  type: 'swing' | 'hit' | 'block' | 'die';
  attacker: number;
  target: number;
}

export interface GroupOrder {
  order: Order;
  formation: Formation;
  anchor: { x: number; z: number };
  facing: number;
}

export interface SideStats {
  alive: number;
  routed: number;
  dead: number;
  morale: number;
  total: number;
}

export interface BattleResult {
  winner: 0 | 1;
  survivors: [TroopStack[], TroopStack[]];
  losses: [number, number];
  kills: [Record<string, number>, Record<string, number>];
  playerKills: number;
}

const MATRIX: Record<TroopCategory, Record<TroopCategory, number>> = {
  infantry: { infantry: 1, spearman: 1, archer: 1.3, cavalry: 0.8, horseArcher: 1 },
  spearman: { infantry: 1, spearman: 1, archer: 1.1, cavalry: 1.6, horseArcher: 1.2 },
  archer: { infantry: 1.2, spearman: 0.9, archer: 1, cavalry: 0.7, horseArcher: 0.8 },
  cavalry: { infantry: 1.4, spearman: 0.7, archer: 1.5, cavalry: 1, horseArcher: 1.1 },
  horseArcher: { infantry: 1.1, spearman: 0.9, archer: 1, cavalry: 0.9, horseArcher: 1 },
};

function groupOf(cat: TroopCategory): Group {
  if (cat === 'archer') return 'arch';
  if (cat === 'cavalry' || cat === 'horseArcher') return 'cav';
  return 'inf';
}

function hashN(x: number, y: number, seed: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7 + seed * 0.017) * 43758.5453;
  return s - Math.floor(s);
}

function vnoise(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const a = hashN(ix, iy, seed);
  const b = hashN(ix + 1, iy, seed);
  const c = hashN(ix, iy + 1, seed);
  const d = hashN(ix + 1, iy + 1, seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

export function battleHeight(x: number, z: number, seed: number, biome: Biome): number {
  const amp = biome === 3 ? 1.2 : biome === 4 ? 2.5 : biome === 5 ? 3.5 : biome === 2 ? 0.4 : 0.6;
  return (vnoise(x * 0.06, z * 0.06, seed) * 0.7 + vnoise(x * 0.15, z * 0.15, seed + 7) * 0.3) * amp;
}

export class BattleSim {
  readonly rng: Rng;
  readonly seed: number;
  readonly biome: Biome;
  readonly forces: [BattleForce, BattleForce];
  units: BattleUnit[] = [];
  orders: [Record<Group, GroupOrder>, Record<Group, GroupOrder>];
  status: 'running' | 'ended' = 'running';
  time = 0;
  /** `aim` is the direction the player looks (radians, 0 = +z). */
  playerInput: { mx: number; mz: number; attack: boolean; block: boolean; aim?: number; weapon?: HeroWeapon } = { mx: 0, mz: 0, attack: false, block: false };
  /** Events for the view and sound layers; drained every frame, never read by the sim. */
  fx: BattleFx[] = [];
  /** Hero stamina, 0..100. Attacks spend it; it refills over time. */
  stamina = 100;
  private heroDamageMul = 1.3;
  playerUnitId = -1;

  private hash = new SpatialHash(2);
  private queryBuf: number[] = [];
  private result: BattleResult | null = null;
  private aiCharged = [false, false];

  constructor(seed: number, a: BattleForce, b: BattleForce, biome: Biome) {
    this.seed = seed;
    this.rng = new Rng(seed);
    this.biome = biome;
    this.forces = [a, b];

    const mkOrders = (side: 0 | 1): Record<Group, GroupOrder> => {
      const z = side === 0 ? -45 : 45;
      const facing = side === 0 ? 0 : Math.PI;
      return {
        inf: { order: 'hold', formation: 'line', anchor: { x: 0, z }, facing },
        arch: { order: 'hold', formation: 'loose', anchor: { x: 0, z: z + (side === 0 ? -8 : 8) }, facing },
        cav: { order: 'hold', formation: 'loose', anchor: { x: side === 0 ? -30 : 30, z: z + (side === 0 ? -4 : 4) }, facing },
      };
    };
    this.orders = [mkOrders(0), mkOrders(1)];

    let id = 0;
    for (const side of [0, 1] as const) {
      const force = this.forces[side];
      const groupCounts: Record<Group, number> = { inf: 0, arch: 0, cav: 0 };
      const list: { troopId: string; cat: TroopCategory; group: Group }[] = [];
      for (const s of force.troops) {
        const t = troop(s.troopId);
        for (let i = 0; i < s.count; i++) {
          const g = groupOf(t.category);
          list.push({ troopId: s.troopId, cat: t.category, group: g });
          groupCounts[g]++;
        }
      }
      const slotIdx: Record<Group, number> = { inf: 0, arch: 0, cav: 0 };
      const slots: Record<Group, { x: number; z: number }[]> = {
        inf: formationSlots(groupCounts.inf, this.orders[side].inf.formation, this.orders[side].inf.anchor, this.orders[side].inf.facing),
        arch: formationSlots(groupCounts.arch, this.orders[side].arch.formation, this.orders[side].arch.anchor, this.orders[side].arch.facing),
        cav: formationSlots(groupCounts.cav, this.orders[side].cav.formation, this.orders[side].cav.anchor, this.orders[side].cav.facing),
      };
      const baseMorale = 50 + force.leadership * 0.5 + force.tactics * 2;
      for (const u of list) {
        const t = troop(u.troopId);
        const si = slotIdx[u.group]++;
        const slot = slots[u.group][si] ?? { x: 0, z: side === 0 ? -45 : 45 };
        const isPlayer = side === 0 && force.isPlayer && id === 0;
        const level = force.heroLevel ?? 1;
        const hpMul = isPlayer ? 1.5 + (level - 1) * 0.12 : 1;
        if (isPlayer) this.heroDamageMul = 1.3 + (level - 1) * 0.08;
        this.units.push({
          id: id++,
          side,
          troopId: u.troopId,
          category: u.cat,
          group: u.group,
          x: slot.x + this.rng.range(-0.3, 0.3),
          z: slot.z + this.rng.range(-0.3, 0.3),
          hp: t.hp * hpMul,
          maxHp: t.hp * hpMul,
          morale: baseMorale + this.rng.range(-5, 5),
          state: 'fight',
          target: -1,
          cooldown: this.rng.range(0, 1),
          retarget: this.rng.range(0, 1),
          kills: 0,
          isPlayer,
          slot: si,
          facing: this.orders[side][u.group].facing,
        });
        if (isPlayer) this.playerUnitId = this.units.length - 1;
      }
    }
  }

  heightAt(x: number, z: number): number {
    return battleHeight(x, z, this.seed, this.biome);
  }

  setOrder(side: 0 | 1, group: Group, order: Order): void {
    const o = this.orders[side][group];
    o.order = order;
    if (order === 'advance') {
      o.anchor = { x: o.anchor.x, z: o.anchor.z + (side === 0 ? 10 : -10) };
    }
    if (order === 'hold' || order === 'advance') {
      this.reslot(side, group);
    }
  }

  setFormation(side: 0 | 1, group: Group, formation: Formation): void {
    this.orders[side][group].formation = formation;
    this.reslot(side, group);
  }

  private reslot(side: 0 | 1, group: Group): void {
    const o = this.orders[side][group];
    const members = this.units.filter((u) => u.side === side && u.group === group && u.state === 'fight');
    const slots = formationSlots(members.length, o.formation, o.anchor, o.facing);
    members.forEach((u, i) => {
      u.slot = i;
      const s = slots[i];
      if (s) {
        u.x = u.x * 0.5 + s.x * 0.5;
        u.z = u.z * 0.5 + s.z * 0.5;
      }
    });
  }

  sideStats(side: 0 | 1): SideStats {
    let alive = 0;
    let routed = 0;
    let dead = 0;
    let morale = 0;
    let total = 0;
    for (const u of this.units) {
      if (u.side !== side) continue;
      total++;
      if (u.state === 'dead') dead++;
      else if (u.state === 'rout') routed++;
      else {
        alive++;
        morale += u.morale;
      }
    }
    return { alive, routed, dead, morale: alive > 0 ? morale / alive : 0, total };
  }

  tick(dt: number = TICK): void {
    if (this.status === 'ended') return;
    this.time += dt;

    for (const side of [0, 1] as const) {
      if (!this.aiCharged[side] && !this.forces[side].isPlayer && this.time > 8) {
        this.aiCharged[side] = true;
        for (const g of ['inf', 'arch', 'cav'] as Group[]) this.orders[side][g].order = 'charge';
      }
    }

    this.hash.rebuild(this.units.map((u) => ({ x: u.x, z: u.z, alive: u.state !== 'dead' })));

    const collapse = [false, false];
    for (const side of [0, 1] as const) {
      const s = this.sideStats(side);
      if (s.total > 0 && (s.dead + s.routed) / s.total > 0.4) collapse[side] = true;
    }

    for (const u of this.units) {
      if (u.state === 'dead') continue;
      const t = troop(u.troopId);
      if (collapse[u.side] && u.state === 'fight') u.morale -= 1.5 * dt;

      if (u.state === 'rout') {
        const edge = u.side === 0 ? -HALF - 5 : HALF + 5;
        const dz = edge - u.z;
        const d = Math.abs(dz) || 1;
        u.z += (dz / d) * t.speed * 1.2 * dt;
        u.facing = dz > 0 ? 0 : Math.PI;
        if (Math.abs(u.z) > HALF + 4) u.state = 'dead';
        continue;
      }

      u.cooldown -= dt;
      u.retarget -= dt;

      if (u.isPlayer) {
        this.tickPlayer(u, t.speed, dt);
      } else {
        this.tickAi(u, t.speed, dt);
      }

      if (u.morale < 25) {
        u.state = 'rout';
        continue;
      }
    }

    this.checkEnd();
  }

  private tickPlayer(u: BattleUnit, speed: number, dt: number): void {
    const inp = this.playerInput;
    const sp = speed * (inp.block ? 0.5 : 1);
    if (inp.block && inp.aim !== undefined) u.facing = inp.aim;
    const len = Math.hypot(inp.mx, inp.mz);
    if (len > 0.01) {
      u.x += (inp.mx / len) * sp * dt;
      u.z += (inp.mz / len) * sp * dt;
      if (!inp.block) u.facing = Math.atan2(inp.mx, inp.mz);
    }
    u.x = Math.max(-HALF, Math.min(HALF, u.x));
    u.z = Math.max(-HALF, Math.min(HALF, u.z));
    this.stamina = Math.min(100, this.stamina + dt * (inp.block ? 8 : 22));
    const w = HERO_WEAPONS[inp.weapon ?? 'sword'];
    if (inp.attack && u.cooldown <= 0 && this.stamina >= w.stamina) {
      // Strike the closest enemy in front of where the player looks.
      const aim = inp.aim ?? u.facing;
      const target = this.frontEnemy(u, aim, w.range, w.arc);
      u.facing = aim;
      u.cooldown = w.cooldown;
      this.stamina -= w.stamina;
      if (target >= 0) {
        const foe = this.units[target];
        u.facing = Math.atan2(foe.x - u.x, foe.z - u.z);
        this.attack(u, foe, inp.weapon === 'bow' ? Math.hypot(foe.x - u.x, foe.z - u.z) : 0);
      } else this.emit('swing', u.id, -1);
    }
    if (u.retarget <= 0) {
      u.target = this.nearestEnemy(u, 35);
      u.retarget = 1;
    }
  }

  private tickAi(u: BattleUnit, speed: number, dt: number): void {
    const order = this.orders[u.side][u.group];
    const ranged = u.category === 'archer' || u.category === 'horseArcher';
    const attackRange = ranged ? 28 : 1.7;
    const aggro = order.order === 'charge' ? FIELD_SIZE * 2 : ranged ? 35 : 24;

    if (u.retarget <= 0 || u.target < 0 || this.units[u.target].state === 'dead') {
      u.target = this.nearestEnemy(u, aggro);
      u.retarget = 1;
    }

    let destX: number | null = null;
    let destZ: number | null = null;

    if (order.order === 'retreat') {
      destX = u.x;
      destZ = u.side === 0 ? -HALF : HALF;
    } else if (order.order === 'follow' && this.playerUnitId >= 0 && u.side === 0) {
      const p = this.units[this.playerUnitId];
      const a = (u.slot / 8) * Math.PI * 2;
      destX = p.x + Math.cos(a) * 3;
      destZ = p.z + Math.sin(a) * 3;
    } else if (u.target >= 0 && (order.order === 'charge' || order.order === 'advance')) {
      const e = this.units[u.target];
      const d = Math.hypot(e.x - u.x, e.z - u.z);
      if (d > attackRange * 0.9) {
        destX = e.x;
        destZ = e.z;
      }
      u.facing = Math.atan2(e.x - u.x, e.z - u.z);
    } else if (order.order === 'hold' || order.order === 'advance') {
      const o = this.orders[u.side][u.group];
      const slots = formationSlots(this.countGroup(u.side, u.group), o.formation, o.anchor, o.facing);
      const s = slots[u.slot];
      if (s && Math.hypot(s.x - u.x, s.z - u.z) > 1.2) {
        destX = s.x;
        destZ = s.z;
      }
      if (u.target >= 0) {
        const e = this.units[u.target];
        u.facing = Math.atan2(e.x - u.x, e.z - u.z);
      }
    } else if (u.target >= 0) {
      const e = this.units[u.target];
      const d = Math.hypot(e.x - u.x, e.z - u.z);
      if (d > attackRange * 0.9) {
        destX = e.x;
        destZ = e.z;
      }
      u.facing = Math.atan2(e.x - u.x, e.z - u.z);
    }

    if (destX !== null && destZ !== null) {
      const dx = destX - u.x;
      const dz = destZ - u.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.3) {
        const slope = Math.abs(this.heightAt(u.x + dx / d, u.z + dz / d) - this.heightAt(u.x, u.z));
        const terrainMul = 1 / (1 + slope * 0.8);
        const step = Math.min(d, speed * terrainMul * dt);
        u.x += (dx / d) * step;
        u.z += (dz / d) * step;
      }
    }

    const near = this.hash.query(u.x, u.z, 1.2, this.queryBuf);
    for (const i of near) {
      const o = this.units[i];
      if (o.id === u.id || o.state === 'dead') continue;
      const dx = u.x - o.x;
      const dz = u.z - o.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.9 && d > 0.001) {
        const push = (0.9 - d) * 0.5;
        u.x += (dx / d) * push;
        u.z += (dz / d) * push;
      }
    }

    u.x = Math.max(-HALF, Math.min(HALF, u.x));
    u.z = Math.max(-HALF, Math.min(HALF, u.z));

    if (u.target >= 0 && u.cooldown <= 0) {
      const e = this.units[u.target];
      const d = Math.hypot(e.x - u.x, e.z - u.z);
      if (d <= attackRange && e.state !== 'dead') {
        this.attack(u, e, d);
        u.cooldown = ranged ? (u.troopId.includes('crossbow') || u.troopId.includes('arbalest') ? 3 : 2) : 1.2;
      }
    }
  }

  private countGroup(side: 0 | 1, group: Group): number {
    let n = 0;
    for (const u of this.units) if (u.side === side && u.group === group && u.state === 'fight') n++;
    return n;
  }

  private nearestEnemy(u: BattleUnit, range: number): number {
    let best = -1;
    let bestD = range;
    const near = this.hash.query(u.x, u.z, range, this.queryBuf);
    for (const i of near) {
      const e = this.units[i];
      if (e.side === u.side || e.state !== 'fight') continue;
      const d = Math.hypot(e.x - u.x, e.z - u.z);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  }

  private frontEnemy(u: BattleUnit, aim: number, range: number, arc: number): number {
    let best = -1;
    let bestD = range;
    for (const o of this.units) {
      if (o.side === u.side || o.state === 'dead') continue;
      const dx = o.x - u.x;
      const dz = o.z - u.z;
      const d = Math.hypot(dx, dz);
      if (d >= bestD || (dx * Math.sin(aim) + dz * Math.cos(aim)) < d * arc) continue;
      best = o.id;
      bestD = d;
    }
    return best;
  }

  private emit(type: BattleFx['type'], attacker: number, target: number): void {
    this.fx.push({ type, attacker, target });
    if (this.fx.length > 64) this.fx.shift();
  }

  private attack(a: BattleUnit, d: BattleUnit, dist: number): void {
    const at = troop(a.troopId);
    const dt2 = troop(d.troopId);
    const weapon = a.isPlayer ? HERO_WEAPONS[this.playerInput.weapon ?? 'sword'] : null;
    const ranged = a.isPlayer ? this.playerInput.weapon === 'bow' : at.rangedDmg > 0 && dist > 3;
    const skillA = at.tier * 3 + (a.isPlayer ? 4 : 0);
    const skillD = dt2.tier * 3;
    const shield = dt2.category === 'infantry' || dt2.category === 'spearman' ? 0.15 : 0;
    const rangePenalty = ranged ? Math.max(0, dist - 15) * 0.004 : 0;
    const crossbow = a.troopId.includes('crossbow') || a.troopId.includes('arbalest') ? 0.1 : 0;
    const hitChance = Math.max(0.15, Math.min(0.95, 0.55 + (skillA - skillD) * 0.02 - shield - rangePenalty + crossbow));
    if (!this.rng.chance(hitChance)) {
      this.emit('swing', a.id, d.id);
      return;
    }

    const base = ranged ? Math.max(at.rangedDmg, at.meleeDmg) : at.meleeDmg;
    const matrix = MATRIX[a.category][d.category];
    // A raised shield only covers the front.
    const facingFoe = (a.x - d.x) * Math.sin(d.facing) + (a.z - d.z) * Math.cos(d.facing) > 0;
    const blocked = d.isPlayer && this.playerInput.block && facingFoe;
    const blockMul = blocked ? 0.25 : 1;
    const dmg = base * matrix * (1 - dt2.armor / (dt2.armor + 40)) * this.rng.range(0.85, 1.15) * blockMul * (weapon ? this.heroDamageMul * weapon.mul : 1);
    d.hp -= dmg;
    this.emit(blocked ? 'block' : 'hit', a.id, d.id);
    if (!ranged && !blocked && d.hp > 0) {
      const dx = d.x - a.x;
      const dz = d.z - a.z;
      const len = Math.hypot(dx, dz) || 1;
      d.x = Math.max(-HALF, Math.min(HALF, d.x + (dx / len) * 0.25));
      d.z = Math.max(-HALF, Math.min(HALF, d.z + (dz / len) * 0.25));
    }
    if (d.hp <= 0) {
      this.emit('die', a.id, d.id);
      d.state = 'dead';
      a.kills++;
      a.morale = Math.min(100, a.morale + 1);
      const near = this.hash.query(d.x, d.z, 5, this.queryBuf);
      for (const i of near) {
        const o = this.units[i];
        if (o.side === d.side && o.state === 'fight') o.morale -= 2;
      }
    }
  }

  private checkEnd(): void {
    for (const side of [0, 1] as const) {
      const s = this.sideStats(side);
      const engaged = s.alive + s.routed;
      if (s.alive === 0 || (engaged > 0 && s.routed / engaged > 0.7)) {
        this.finish(side === 0 ? 1 : 0);
        return;
      }
    }
    if (this.time > 600) {
      const a = this.sideStats(0);
      const b = this.sideStats(1);
      this.finish(a.alive >= b.alive ? 0 : 1);
    }
  }

  private finish(winner: 0 | 1): void {
    this.status = 'ended';
    const survivors: [TroopStack[], TroopStack[]] = [[], []];
    const losses: [number, number] = [0, 0];
    const kills: [Record<string, number>, Record<string, number>] = [{}, {}];
    for (const side of [0, 1] as const) {
      const map = new Map<string, number>();
      for (const u of this.units) {
        if (u.side !== side) continue;
        if (u.kills > 0) kills[side][u.troopId] = (kills[side][u.troopId] ?? 0) + u.kills;
        if (u.state === 'fight') map.set(u.troopId, (map.get(u.troopId) ?? 0) + 1);
        else losses[side]++;
      }
      for (const [tid, count] of map) survivors[side].push({ troopId: tid, count, xp: 0 });
    }
    const pk = this.playerUnitId >= 0 ? this.units[this.playerUnitId].kills : 0;
    this.result = { winner, survivors, losses, kills, playerKills: pk };
  }

  getResult(): BattleResult | null {
    return this.result;
  }
}
