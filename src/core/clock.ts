export const MINUTES_PER_HOUR = 60;
export const HOURS_PER_DAY = 24;
export const DAYS_PER_MONTH = 30;
export const MONTHS_PER_YEAR = 12;
export const MINUTES_PER_DAY = MINUTES_PER_HOUR * HOURS_PER_DAY;

export const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'] as const;
export type Season = (typeof SEASONS)[number];

export const START_YEAR = 1071;

export class GameClock {
  // campaign opens at 08:00 so the first view is morning light, not midnight
  totalMinutes = 8 * MINUTES_PER_HOUR;
  speed = 1;

  get minute(): number {
    return Math.floor(this.totalMinutes) % MINUTES_PER_HOUR;
  }
  get hour(): number {
    return Math.floor(this.totalMinutes / MINUTES_PER_HOUR) % HOURS_PER_DAY;
  }
  get day(): number {
    return Math.floor(this.totalMinutes / MINUTES_PER_DAY) % DAYS_PER_MONTH + 1;
  }
  get month(): number {
    return Math.floor(this.totalMinutes / (MINUTES_PER_DAY * DAYS_PER_MONTH)) % MONTHS_PER_YEAR;
  }
  get year(): number {
    return START_YEAR + Math.floor(this.totalMinutes / (MINUTES_PER_DAY * DAYS_PER_MONTH * MONTHS_PER_YEAR));
  }
  get season(): Season {
    return SEASONS[Math.floor(this.month / 3)];
  }
  get dayIndex(): number {
    return Math.floor(this.totalMinutes / MINUTES_PER_DAY);
  }
  get timeOfDay(): string {
    return `${String(this.hour).padStart(2, '0')}:${String(this.minute).padStart(2, '0')}`;
  }
  get dateLabel(): string {
    return `${this.day} ${SEASONS[this.month]} ${this.year}`;
  }

  advanceRealSeconds(dt: number): number {
    const gameMinutes = dt * this.speed;
    this.totalMinutes += gameMinutes;
    return gameMinutes;
  }

  advanceGameMinutes(minutes: number): void {
    this.totalMinutes += minutes;
  }

  serialize(): { totalMinutes: number; speed: number } {
    return { totalMinutes: this.totalMinutes, speed: this.speed };
  }

  restore(data: { totalMinutes: number; speed: number }): void {
    this.totalMinutes = data.totalMinutes;
    this.speed = data.speed;
  }
}
