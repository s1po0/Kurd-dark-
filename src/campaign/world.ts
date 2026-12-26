import { GameClock } from '../core/clock';
import { Rng } from '../core/rng';
import { EventBus } from '../core/events';
import type { Party, Settlement, Faction, PlayerState, DipState } from '../core/types';

export interface WorldEvents extends Record<string, unknown> {
  dayPassed: { dayIndex: number };
  hourPassed: { dayIndex: number; hour: number };
  encounter: { partyA: number; partyB: number };
}

export class CampaignWorld {
  readonly seed: number;
  readonly rng: Rng;
  readonly clock = new GameClock();
  readonly events = new EventBus<WorldEvents>();

  parties: Party[] = [];
  settlements: Settlement[] = [];
  factions: Faction[] = [];
  relations: DipState[][] = [];
  player!: PlayerState;

  private lastHour = 0;
  private lastDay = 0;

  constructor(seed: number) {
    this.seed = seed;
    this.rng = new Rng(seed);
  }

  tickRealSeconds(dt: number): void {
    this.clock.advanceRealSeconds(dt);
    this.runBoundaries();
  }

  advanceGameMinutes(minutes: number): void {
    this.clock.advanceGameMinutes(minutes);
    this.runBoundaries();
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

  protected onHour(): void {}
  protected onDay(): void {}

  get playerParty(): Party {
    return this.parties[this.player.partyId];
  }
}
