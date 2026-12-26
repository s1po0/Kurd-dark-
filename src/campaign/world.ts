import { GameClock } from '../core/clock';
import { Rng } from '../core/rng';
import { EventBus } from '../core/events';
import type { Party, Settlement, Faction, PlayerState, DipState, Vec2, TroopStack } from '../core/types';
import { Terrain, WORLD_SIZE } from './terrain';
import { findPath } from './pathfinding';
import { autoResolve, partyPower, partySize } from '../battle/autoResolve';
import { FACTIONS, SETTLEMENT_SEEDS, BANDIT_FACTION, PLAYER_FACTION, LORD_NAMES } from '../../data/factions';
import { troop } from '../../data/troops';
import { initMarket, dailyEconomy, caravanTrade } from '../economy/market';
import { dailyTroops } from '../troops/party';
import { initDiplomacy, dailyDiplomacy, lordHourly } from '../diplomacy/diplomacy';

export interface WorldEvents extends Record<string, unknown> {
  dayPassed: { dayIndex: number };
  hourPassed: { dayIndex: number; hour: number };
  encounter: { enemyId: number };
  log: { text: string };
  partyDestroyed: { id: number };
}

export interface LogEntry {
  day: number;
  text: string;
}

const ENCOUNTER_RADIUS = 1.6;

export class CampaignWorld {
  readonly seed: number;
  readonly rng: Rng;
  readonly clock = new GameClock();
  readonly events = new EventBus<WorldEvents>();

  terrain!: Terrain;
  parties: Party[] = [];
  settlements: Settlement[] = [];
  factions: Faction[] = [];
  relations: DipState[][] = [];
  factionGold: number[] = [];
  playerRelations: number[] = [];
  playerWars: boolean[] = [];
  playerWarDays: number[] = [];
  warDays: number[][] = [];
  truceUntil: number[][] = [];
  player!: PlayerState;
  log: LogEntry[] = [];
  pendingEncounter: { enemyId: number } | null = null;

  private lastHour = 0;
  private lastDay = 0;
  private nextPartyId = 0;
  private acc = 0;
  prevSpeed = 1;

  constructor(seed: number) {
    this.seed = seed;
    this.rng = new Rng(seed);
    this.newGame();
  }

  private newGame(): void {
    this.terrain = new Terrain(this.seed);
    this.factions = FACTIONS.map((f) => ({ ...f }));

    const n = this.factions.length;
    this.relations = Array.from({ length: n }, () => Array<DipState>(n).fill('peace'));
    for (let i = 0; i < n; i++) this.relations[i][i] = 'peace';
    this.setRelation(0, 4, 'war');
    this.setRelation(1, 2, 'truce');
    for (let i = 0; i < n; i++) {
      if (i !== BANDIT_FACTION) this.setRelation(i, BANDIT_FACTION, 'war');
    }
    initDiplomacy(this);

    this.settlements = SETTLEMENT_SEEDS.map((s, i) => ({
      id: i,
      kind: s.kind,
      name: s.name,
      nameKu: s.nameKu,
      pos: { ...s.pos },
      factionId: s.factionId,
      prosperity: s.kind === 'village' ? 300 : s.kind === 'castle' ? 400 : 600,
      food: 200,
      stocks: {},
      garrison: this.makeGarrison(s.kind, s.factionId),
      recruitPool: [],
      boundTo: s.boundTo,
      produces: s.produces,
      raidedUntilDay: -1,
    }));

    initMarket(this.settlements);
    this.factionGold = this.factions.map(() => 500);

    this.player = {
      name: 'Lord Sipan',
      gold: 100,
      renown: 0,
      level: 1,
      xp: 0,
      attributes: { vigor: 5, control: 5, riding: 5, charm: 5 },
      skills: { leadership: 1, scouting: 1, trade: 0, tactics: 0, medicine: 0 },
      skillXp: {},
      inventory: {},
      lastVictoryDay: -100,
      vassalOf: null,
      mercenaryOf: null,
      partyId: 0,
      factionId: PLAYER_FACTION,
    };

    const start = this.settlements[9].pos;
    this.addParty({
      kind: 'player',
      name: 'Sipan\'s Warband',
      factionId: PLAYER_FACTION,
      pos: { x: start.x + 4, y: start.y + 4 },
      troops: [{ troopId: 'tribal_recruit', count: 8, xp: 0 }],
      leaderName: this.player.name,
      gold: 0,
      morale: 50,
    });

    for (let i = 0; i < 3; i++) {
      const pos = this.terrain.randomLandPoint(this.rng, { x: 120, y: 120 }, 90);
      this.addParty({
        kind: 'bandit',
        name: 'Looter Pack',
        factionId: BANDIT_FACTION,
        pos,
        troops: [{ troopId: 'looter', count: this.rng.int(10, 14), xp: 0 }],
        leaderName: 'Bandit Chief',
        gold: this.rng.int(20, 60),
        morale: 45,
      });
    }

    const lordPlan: [number, string, number][] = [
      [0, LORD_NAMES[1], 0], [0, LORD_NAMES[8], 0],
      [1, LORD_NAMES[3], 1], [1, LORD_NAMES[9], 1],
      [2, LORD_NAMES[0], 3], [2, LORD_NAMES[10], 3],
      [3, LORD_NAMES[2], 2], [3, LORD_NAMES[11], 2],
      [4, LORD_NAMES[4], 4], [4, LORD_NAMES[5], 4],
    ];
    for (const [f, name, cap] of lordPlan) {
      const culture = this.factions[f].culture;
      const troops: TroopStack[] = culture === 'kurdish'
        ? [
          { troopId: 'mountain_spearman', count: this.rng.int(16, 24), xp: 0 },
          { troopId: 'mountain_archer', count: this.rng.int(8, 14), xp: 0 },
          { troopId: 'steppe_rider', count: this.rng.int(4, 8), xp: 0 },
        ]
        : [
          { troopId: 'spear_levy', count: this.rng.int(18, 26), xp: 0 },
          { troopId: 'bowman', count: this.rng.int(10, 16), xp: 0 },
          { troopId: 'ghulam_rider', count: this.rng.int(4, 8), xp: 0 },
        ];
      const base = this.factions[f];
      this.createLord(f, name, { ...this.settlements[cap].pos }, troops, {
        aggression: Math.max(0, Math.min(1, base.aggression + this.rng.range(-0.2, 0.2))),
        honor: Math.max(0, Math.min(1, base.honor + this.rng.range(-0.2, 0.2))),
        greed: Math.max(0, Math.min(1, base.greed + this.rng.range(-0.2, 0.2))),
      });
    }
    this.addParty({
      kind: 'caravan',
      name: 'Marwanid Caravan',
      factionId: 1,
      pos: { ...this.settlements[1].pos },
      troops: [{ troopId: 'city_levy', count: 12, xp: 0 }],
      leaderName: 'Merchant Nasr',
      gold: 800,
      morale: 55,
    });

    this.addLog('Year 1071. You ride out from Barzan with 8 tribal recruits. The Zagros await.');
  }

  private makeGarrison(kind: string, factionId: number): TroopStack[] {
    const culture = factionId === PLAYER_FACTION ? 'kurdish' : this.factions[factionId]?.culture === 'kurdish' ? 'kurdish' : 'mesopotamian';
    const base = culture === 'kurdish' ? 'tribal_recruit' : 'city_levy';
    const mid = culture === 'kurdish' ? 'mountain_spearman' : 'spear_levy';
    if (kind === 'village') return [{ troopId: base, count: 20, xp: 0 }];
    if (kind === 'castle') return [
      { troopId: mid, count: 60, xp: 0 },
      { troopId: culture === 'kurdish' ? 'mountain_archer' : 'bowman', count: 40, xp: 0 },
    ];
    return [
      { troopId: mid, count: 100, xp: 0 },
      { troopId: culture === 'kurdish' ? 'mountain_archer' : 'bowman', count: 80, xp: 0 },
    ];
  }

  private addParty(init: Omit<Party, 'id' | 'prevPos' | 'target' | 'path' | 'pathIndex' | 'prisoners' | 'wounded' | 'inventory' | 'aiState' | 'aiTimer' | 'encounterCooldown' | 'speedCache' | 'personality' | 'objective'>): Party {
    const p: Party = {
      ...init,
      id: this.nextPartyId++,
      prevPos: { ...init.pos },
      target: null,
      path: null,
      pathIndex: 0,
      prisoners: [],
      wounded: [],
      inventory: {},
      aiState: 'patrol',
      aiTimer: 0,
      encounterCooldown: 0,
      speedCache: 0,
      personality: null,
      objective: null,
    };
    this.parties.push(p);
    return p;
  }

  createLord(factionId: number, leaderName: string, pos: Vec2, troops: TroopStack[], personality: { aggression: number; honor: number; greed: number }): Party {
    const p = this.addParty({
      kind: 'lord',
      name: leaderName,
      factionId,
      pos,
      troops,
      leaderName,
      gold: 300,
      morale: 60,
    });
    p.personality = personality;
    return p;
  }

  get playerParty(): Party {
    return this.parties.find((p) => p.id === this.player.partyId)!;
  }

  partyById(id: number): Party | undefined {
    return this.parties.find((p) => p.id === id);
  }

  setRelation(a: number, b: number, state: DipState): void {
    this.relations[a][b] = state;
    this.relations[b][a] = state;
  }

  hostile(a: Party, b: Party): boolean {
    if (a.id === b.id) return false;
    if (a.factionId === BANDIT_FACTION || b.factionId === BANDIT_FACTION) return true;
    if (a.factionId === PLAYER_FACTION || b.factionId === PLAYER_FACTION) {
      const other = a.factionId === PLAYER_FACTION ? b.factionId : a.factionId;
      if (other === BANDIT_FACTION) return true;
      if (this.playerWars[other]) return true;
      const liege = this.player.vassalOf ?? this.player.mercenaryOf;
      if (liege !== null) return this.relations[liege][other] === 'war';
      return false;
    }
    return this.relations[a.factionId][b.factionId] === 'war';
  }

  addLog(text: string): void {
    this.log.push({ day: this.clock.dayIndex + 1, text });
    if (this.log.length > 40) this.log.shift();
    this.events.emit('log', { text });
  }

  orderMove(partyId: number, target: Vec2): boolean {
    const p = this.partyById(partyId);
    if (!p) return false;
    const path = findPath(this.terrain, p.pos, target);
    if (!path) return false;
    p.path = path;
    p.pathIndex = 0;
    p.target = path[path.length - 1];
    return true;
  }

  partySpeed(p: Party): number {
    const size = partySize(p);
    if (size === 0) return 3.2;
    let cav = 0;
    for (const s of p.troops) {
      const t = troop(s.troopId);
      if (t.category === 'cavalry' || t.category === 'horseArcher') cav += s.count;
    }
    const cost = this.terrain.moveCost(p.pos.x, p.pos.y);
    const terrainFactor = cost === Infinity ? 0 : 1 / cost;
    const sizeFactor = 1 / (1 + size / 120);
    const moraleFactor = 0.7 + 0.3 * (p.morale / 100);
    const scoutBonus = p.kind === 'player' ? 1 + this.player.skills.scouting * 0.02 : 1;
    return (3.2 + 0.6 * (cav / size)) * terrainFactor * sizeFactor * moraleFactor * scoutBonus;
  }

  visionRange(): number {
    return 6 + this.player.skills.scouting * 0.8;
  }

  tickRealSeconds(dt: number): void {
    if (this.pendingEncounter) return;
    this.acc += dt * this.clock.speed;
    let steps = 0;
    while (this.acc >= 1 && steps < 600) {
      this.acc -= 1;
      this.stepMinute();
      steps++;
      if (this.pendingEncounter) {
        this.acc = 0;
        break;
      }
    }
  }

  get interpolation(): number {
    return Math.max(0, Math.min(1, this.acc));
  }

  syncClockBoundaries(): void {
    this.lastHour = Math.floor(this.clock.totalMinutes / 60);
    this.lastDay = this.clock.dayIndex;
    this.acc = 0;
  }

  advanceGameMinutes(minutes: number): void {
    for (let i = 0; i < minutes; i++) {
      if (this.pendingEncounter) break;
      this.stepMinute();
    }
  }

  stepMinute(): void {
    if (this.pendingEncounter) return;
    for (const p of this.parties) {
      p.prevPos = { ...p.pos };
      if (p.encounterCooldown > 0) p.encounterCooldown--;
      this.moveParty(p);
    }
    this.checkEncounters();
    this.clock.advanceGameMinutes(1);
    this.runBoundaries();
  }

  private moveParty(p: Party): void {
    if (!p.path || p.pathIndex >= p.path.length) {
      p.target = null;
      return;
    }
    const speedPerMin = this.partySpeed(p) / 60;
    let remaining = speedPerMin;
    while (remaining > 0 && p.pathIndex < p.path.length) {
      const wp = p.path[p.pathIndex];
      const dx = wp.x - p.pos.x;
      const dy = wp.y - p.pos.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= remaining || dist < 0.05) {
        p.pos.x = wp.x;
        p.pos.y = wp.y;
        remaining -= dist;
        p.pathIndex++;
      } else {
        p.pos.x += (dx / dist) * remaining;
        p.pos.y += (dy / dist) * remaining;
        remaining = 0;
      }
    }
    if (p.pathIndex >= p.path.length) {
      p.path = null;
      p.target = null;
    }
    p.pos.x = Math.max(1, Math.min(WORLD_SIZE - 1, p.pos.x));
    p.pos.y = Math.max(1, Math.min(WORLD_SIZE - 1, p.pos.y));
  }

  private checkEncounters(): void {
    for (let i = 0; i < this.parties.length; i++) {
      const a = this.parties[i];
      if (a.encounterCooldown > 0 || partySize(a) === 0) continue;
      for (let j = i + 1; j < this.parties.length; j++) {
        const b = this.parties[j];
        if (b.encounterCooldown > 0 || partySize(b) === 0) continue;
        if (!this.hostile(a, b)) continue;
        const d = Math.hypot(a.pos.x - b.pos.x, a.pos.y - b.pos.y);
        if (d > ENCOUNTER_RADIUS) continue;
        if (a.kind === 'player' || b.kind === 'player') {
          const enemy = a.kind === 'player' ? b : a;
          this.pendingEncounter = { enemyId: enemy.id };
          this.prevSpeed = this.clock.speed;
          this.clock.speed = 0;
          this.events.emit('encounter', { enemyId: enemy.id });
          return;
        }
        this.resolveAiBattle(a, b);
        return;
      }
    }
  }

  private resolveAiBattle(a: Party, b: Party): void {
    const result = autoResolve(a, b, this.rng);
    const winner = this.partyById(result.winnerId)!;
    const loser = this.partyById(result.loserId)!;
    this.addLog(`${winner.name} defeated ${loser.name} (${result.loserLosses} lost).`);
    loser.encounterCooldown = 240;
    winner.encounterCooldown = 120;
    if (partySize(loser) === 0) this.destroyParty(loser.id);
    else {
      const away = this.terrain.randomLandPoint(this.rng, loser.pos, 20);
      this.orderMove(loser.id, away);
    }
  }

  destroyParty(id: number): void {
    const idx = this.parties.findIndex((p) => p.id === id);
    if (idx >= 0) {
      this.parties.splice(idx, 1);
      this.events.emit('partyDestroyed', { id });
    }
  }

  resolveEncounter(choice: 'fight' | 'flee'): { outcome: string; loot: number } {
    if (!this.pendingEncounter) return { outcome: 'none', loot: 0 };
    const enemy = this.partyById(this.pendingEncounter.enemyId);
    const player = this.playerParty;
    this.pendingEncounter = null;
    if (!enemy) {
      this.clock.speed = this.prevSpeed || 1;
      return { outcome: 'gone', loot: 0 };
    }

    if (choice === 'flee') {
      const ps = this.partySpeed(player);
      const es = this.partySpeed(enemy);
      if (ps > es * 1.15) {
        const dx = player.pos.x - enemy.pos.x;
        const dy = player.pos.y - enemy.pos.y;
        const d = Math.hypot(dx, dy) || 1;
        const dest = this.terrain.randomLandPoint(this.rng, { x: player.pos.x + (dx / d) * 6, y: player.pos.y + (dy / d) * 6 }, 3);
        this.orderMove(player.id, dest);
        player.encounterCooldown = 120;
        enemy.encounterCooldown = 120;
        this.clock.speed = this.prevSpeed || 1;
        this.addLog(`You outran ${enemy.name}.`);
        return { outcome: 'escaped', loot: 0 };
      }
      player.morale = Math.max(0, player.morale - 10);
      this.addLog(`${enemy.name} caught you! Forced battle, morale −10.`);
    }

    const result = autoResolve(player, enemy, this.rng, this.player.skills.tactics, 0);
    const playerWon = result.winnerId === player.id;
    if (playerWon) {
      this.player.gold += result.lootGold;
      this.player.renown += result.renownDelta;
      for (const pr of result.prisoners) {
        const existing = player.prisoners.find((s) => s.troopId === pr.troopId);
        if (existing) existing.count += pr.count;
        else player.prisoners.push(pr);
      }
      player.morale = Math.min(100, player.morale + 4);
      this.player.lastVictoryDay = this.clock.dayIndex;
      this.addLog(`Victory over ${enemy.name}! Loot ${result.lootGold} gold, +${result.renownDelta} renown. You lost ${result.winnerLosses} troops.`);
      if (partySize(enemy) === 0) this.destroyParty(enemy.id);
      else {
        enemy.encounterCooldown = 240;
        const away = this.terrain.randomLandPoint(this.rng, enemy.pos, 25);
        this.orderMove(enemy.id, away);
      }
    } else {
      player.morale = Math.max(0, player.morale - 6);
      this.player.renown = Math.max(0, this.player.renown - 5);
      this.addLog(`Defeated by ${enemy.name}. You lost ${result.loserLosses} troops, −5 renown.`);
      player.encounterCooldown = 240;
      const away = this.terrain.randomLandPoint(this.rng, player.pos, 15);
      this.orderMove(player.id, away);
      if (partySize(enemy) > 0) enemy.encounterCooldown = 240;
    }
    this.clock.speed = this.prevSpeed || 1;
    return { outcome: playerWon ? 'victory' : 'defeat', loot: playerWon ? result.lootGold : 0 };
  }

  private runBoundaries(): void {
    const hourKey = Math.floor(this.clock.totalMinutes / 60);
    while (this.lastHour < hourKey) {
      this.lastHour++;
      this.onHour();
      this.events.emit('hourPassed', { dayIndex: Math.floor(this.lastHour / 24), hour: this.lastHour % 24 });
    }
    const dayKey = this.clock.dayIndex;
    while (this.lastDay < dayKey) {
      this.lastDay++;
      this.onDay();
      this.events.emit('dayPassed', { dayIndex: this.lastDay });
    }
  }

  private onHour(): void {
    for (const p of this.parties) {
      if (p.kind === 'player') continue;
      this.updateAi(p);
    }
  }

  private updateAi(p: Party): void {
    const player = this.playerParty;
    const myPower = partyPower(p);
    const playerPowerV = partyPower(player, this.player.skills.tactics);
    const dPlayer = Math.hypot(p.pos.x - player.pos.x, p.pos.y - player.pos.y);

    if (p.kind === 'bandit') {
      if (dPlayer < 12 && myPower > playerPowerV * 0.7) {
        p.aiState = 'chase';
        this.orderMove(p.id, { ...player.pos });
        return;
      }
      if (dPlayer < 8 && myPower < playerPowerV * 0.5) {
        p.aiState = 'flee';
        const away = { x: p.pos.x + (p.pos.x - player.pos.x), y: p.pos.y + (p.pos.y - player.pos.y) };
        this.orderMove(p.id, this.terrain.randomLandPoint(this.rng, away, 6));
        return;
      }
      if (!p.target) {
        p.aiState = 'patrol';
        this.orderMove(p.id, this.terrain.randomLandPoint(this.rng, p.pos, 35));
      }
      return;
    }

    if (p.kind === 'caravan') {
      for (const other of this.parties) {
        if (other.id === p.id || !this.hostile(p, other)) continue;
        const d = Math.hypot(p.pos.x - other.pos.x, p.pos.y - other.pos.y);
        if (d < 7) {
          p.aiState = 'flee';
          const away = { x: p.pos.x + (p.pos.x - other.pos.x) * 2, y: p.pos.y + (p.pos.y - other.pos.y) * 2 };
          this.orderMove(p.id, this.terrain.randomLandPoint(this.rng, away, 5));
          return;
        }
      }
      if (!p.target) {
        for (const s of this.settlements) {
          if (Math.hypot(s.pos.x - p.pos.x, s.pos.y - p.pos.y) < 4) {
            caravanTrade(this, p.id, s.id);
            break;
          }
        }
        const route = [1, 4, 0];
        p.aiTimer = (p.aiTimer + 1) % route.length;
        this.orderMove(p.id, { ...this.settlements[route[p.aiTimer]].pos });
        p.aiState = 'trade';
      }
      return;
    }

    if (p.kind === 'lord') {
      lordHourly(this, p);
    }
  }

  private onDay(): void {
    dailyEconomy(this);
    dailyTroops(this);
    dailyDiplomacy(this);
    for (const s of this.settlements) {
      if (s.kind === 'village') {
        const culture = this.factions[s.factionId].culture;
        const id = culture === 'kurdish' ? 'tribal_recruit' : 'city_levy';
        const add = this.rng.int(2, 4);
        const existing = s.recruitPool.find((r) => r.troopId === id);
        const current = existing ? existing.count : 0;
        const total = Math.min(12, current + add);
        if (existing) existing.count = total;
        else s.recruitPool.push({ troopId: id, count: total, xp: 0 });
      } else {
        const culture = this.factions[s.factionId]?.culture === 'kurdish' ? 'kurdish' : 'mesopotamian';
        const id = culture === 'kurdish' ? 'mountain_spearman' : 'spear_levy';
        const existing = s.recruitPool.find((r) => r.troopId === id);
        const current = existing ? existing.count : 0;
        const total = Math.min(8, current + this.rng.int(1, 2));
        if (existing) existing.count = total;
        else s.recruitPool.push({ troopId: id, count: total, xp: 0 });
      }
    }
    if (this.clock.dayIndex % 7 === 0) {
      const bandits = this.parties.filter((p) => p.kind === 'bandit').length;
      if (bandits < 4) {
        const pos = this.terrain.randomLandPoint(this.rng, { x: 120, y: 120 }, 90);
        const size = Math.min(30, 8 + this.rng.int(0, 4) + Math.floor(this.player.renown / 50));
        this.addParty({
          kind: 'bandit',
          name: 'Looter Pack',
          factionId: BANDIT_FACTION,
          pos,
          troops: [{ troopId: 'looter', count: size, xp: 0 }],
          leaderName: 'Bandit Chief',
          gold: this.rng.int(20, 60),
          morale: 45,
        });
        this.addLog('Fresh bandit packs roam the roads.');
      }
    }
  }
}
