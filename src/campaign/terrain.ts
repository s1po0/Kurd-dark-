import { Rng } from '../core/rng';
import { Biome, type Vec2 } from '../core/types';
import { SETTLEMENT_SEEDS, ROAD_LINKS } from '../../data/factions';

export const WORLD_SIZE = 240;
export const GRID = 129;
export const CELL = WORLD_SIZE / (GRID - 1);
export const HEIGHT_SCALE = 14;
export const WATER_LEVEL = 0.18;

function hash2(ix: number, iy: number, seed: number): number {
  let h = seed ^ Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function smooth(t: number): number {
  return t * t * (3 - 2 * t);
}

function valueNoise(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = smooth(x - ix);
  const fy = smooth(y - iy);
  const a = hash2(ix, iy, seed);
  const b = hash2(ix + 1, iy, seed);
  const c = hash2(ix, iy + 1, seed);
  const d = hash2(ix + 1, iy + 1, seed);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

function fbm(x: number, y: number, seed: number, octaves: number): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise(x * freq, y * freq, seed + i * 1013);
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}

export class Terrain {
  readonly heights = new Float32Array(GRID * GRID);
  readonly moisture = new Float32Array(GRID * GRID);
  readonly biome = new Uint8Array(GRID * GRID);
  readonly road = new Uint8Array(GRID * GRID);
  readonly ford = new Uint8Array(GRID * GRID);

  constructor(seed: number) {
    const warpSeed = seed ^ 0x5bd1e995;
    for (let gy = 0; gy < GRID; gy++) {
      for (let gx = 0; gx < GRID; gx++) {
        const nx = gx / (GRID - 1);
        const ny = gy / (GRID - 1);
        const wx = nx * 6 + fbm(nx * 3, ny * 3, warpSeed, 3) * 1.6;
        const wy = ny * 6 + fbm(nx * 3 + 7.3, ny * 3 + 2.1, warpSeed, 3) * 1.6;
        const base = fbm(wx, wy, seed, 5);
        const ridge = 1 - Math.abs(2 * fbm(wx * 1.7 + 11, wy * 1.7 + 5, seed ^ 0x9e37, 4) - 1);
        let h = base * 0.62 + ridge * ridge * 0.5;
        const edge = Math.min(nx, ny, 1 - nx, 1 - ny);
        h *= 0.55 + 0.45 * Math.min(1, edge * 5);
        const i = gy * GRID + gx;
        this.heights[i] = h;
        this.moisture[i] = fbm(nx * 4 + 31, ny * 4 + 17, seed ^ 0x1234, 4);
      }
    }
    this.carveRivers(seed);
    this.flattenSettlements();
    this.buildRoads();
    this.classify();
  }

  private carveRivers(seed: number): void {
    const rng = new Rng(seed ^ 0x77aa);
    for (let r = 0; r < 2; r++) {
      const vertical = r === 0;
      const phase = rng.range(0, Math.PI * 2);
      const amp = rng.range(14, 26);
      const mid = rng.range(70, 170);
      for (let t = 0; t < GRID; t++) {
        const across = mid + Math.sin(t * 0.09 + phase) * amp + Math.sin(t * 0.23 + phase * 2) * amp * 0.3;
        const gx = vertical ? Math.round(across / CELL) : t;
        const gy = vertical ? t : Math.round(across / CELL);
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const x = gx + dx;
            const y = gy + dy;
            if (x < 0 || y < 0 || x >= GRID || y >= GRID) continue;
            const i = y * GRID + x;
            const dist = Math.abs(dx) + Math.abs(dy);
            this.heights[i] = Math.min(this.heights[i], WATER_LEVEL - 0.03 + dist * 0.012);
          }
        }
      }
    }
  }

  private flattenSettlements(): void {
    for (const s of SETTLEMENT_SEEDS) {
      const cx = Math.round(s.pos.x / CELL);
      const cy = Math.round(s.pos.y / CELL);
      const radius = s.kind === 'village' ? 3 : 5;
      let sum = 0;
      let n = 0;
      for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
          const x = cx + dx;
          const y = cy + dy;
          if (x < 0 || y < 0 || x >= GRID || y >= GRID) continue;
          sum += this.heights[y * GRID + x];
          n++;
        }
      }
      const level = Math.max(0.26, Math.min(0.42, sum / Math.max(1, n)));
      for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
          const x = cx + dx;
          const y = cy + dy;
          if (x < 0 || y < 0 || x >= GRID || y >= GRID) continue;
          const d = Math.sqrt(dx * dx + dy * dy) / radius;
          const i = y * GRID + x;
          const t = smooth(Math.min(1, Math.max(0, (1 - d) * 1.6)));
          this.heights[i] = this.heights[i] * (1 - t) + level * t;
          this.moisture[i] = Math.max(this.moisture[i], 0.5);
        }
      }
    }
  }

  private buildRoads(): void {
    for (const [a, b] of ROAD_LINKS) {
      const pa = SETTLEMENT_SEEDS[a].pos;
      const pb = SETTLEMENT_SEEDS[b].pos;
      let x0 = Math.round(pa.x / CELL);
      let y0 = Math.round(pa.y / CELL);
      const x1 = Math.round(pb.x / CELL);
      const y1 = Math.round(pb.y / CELL);
      const dx = Math.abs(x1 - x0);
      const dy = -Math.abs(y1 - y0);
      const sx = x0 < x1 ? 1 : -1;
      const sy = y0 < y1 ? 1 : -1;
      let err = dx + dy;
      for (;;) {
        if (x0 >= 0 && y0 >= 0 && x0 < GRID && y0 < GRID) {
          const i = y0 * GRID + x0;
          this.road[i] = 1;
          if (this.heights[i] < WATER_LEVEL) this.ford[i] = 1;
        }
        if (x0 === x1 && y0 === y1) break;
        const e2 = 2 * err;
        if (e2 >= dy) {
          err += dy;
          x0 += sx;
        }
        if (e2 <= dx) {
          err += dx;
          y0 += sy;
        }
      }
    }
  }

  private classify(): void {
    for (let i = 0; i < GRID * GRID; i++) {
      const h = this.heights[i];
      const m = this.moisture[i];
      let b: Biome;
      if (h < WATER_LEVEL && !this.ford[i]) b = Biome.Water;
      else if (h >= 0.88) b = Biome.Snow;
      else if (h >= 0.7) b = Biome.Mountains;
      else if (h >= 0.45 && m >= 0.45 && h < 0.62) b = Biome.Forest;
      else if (h >= 0.45) b = Biome.Hills;
      else if (m >= 0.5) b = Biome.Farmland;
      else b = Biome.Plains;
      this.biome[i] = b;
    }
  }

  cellIndex(x: number, y: number): number {
    const gx = Math.max(0, Math.min(GRID - 1, Math.round(x / CELL)));
    const gy = Math.max(0, Math.min(GRID - 1, Math.round(y / CELL)));
    return gy * GRID + gx;
  }

  heightAt(x: number, y: number): number {
    const fx = Math.max(0, Math.min(GRID - 1.001, x / CELL));
    const fy = Math.max(0, Math.min(GRID - 1.001, y / CELL));
    const x0 = Math.floor(fx);
    const y0 = Math.floor(fy);
    const tx = fx - x0;
    const ty = fy - y0;
    const i = y0 * GRID + x0;
    const h00 = this.heights[i];
    const h10 = this.heights[i + 1];
    const h01 = this.heights[i + GRID];
    const h11 = this.heights[i + GRID + 1];
    return (h00 * (1 - tx) + h10 * tx) * (1 - ty) + (h01 * (1 - tx) + h11 * tx) * ty;
  }

  worldHeight(x: number, y: number): number {
    return this.heightAt(x, y) * HEIGHT_SCALE;
  }

  biomeAt(x: number, y: number): Biome {
    return this.biome[this.cellIndex(x, y)] as Biome;
  }

  isWater(x: number, y: number): boolean {
    return this.biomeAt(x, y) === Biome.Water;
  }

  moveCost(x: number, y: number): number {
    const i = this.cellIndex(x, y);
    if (this.road[i]) return this.ford[i] ? 1.2 : 0.75;
    switch (this.biome[i] as Biome) {
      case Biome.Water: return Infinity;
      case Biome.Forest: return 1.6;
      case Biome.Hills: return 1.4;
      case Biome.Mountains: return 2.2;
      case Biome.Snow: return 2.6;
      default: return 1.0;
    }
  }

  randomLandPoint(rng: Rng, near?: Vec2, radius = 40): Vec2 {
    for (let tries = 0; tries < 60; tries++) {
      const x = near ? near.x + rng.range(-radius, radius) : rng.range(8, WORLD_SIZE - 8);
      const y = near ? near.y + rng.range(-radius, radius) : rng.range(8, WORLD_SIZE - 8);
      if (x < 4 || y < 4 || x > WORLD_SIZE - 4 || y > WORLD_SIZE - 4) continue;
      if (!this.isWater(x, y)) return { x, y };
    }
    return { x: WORLD_SIZE / 2, y: WORLD_SIZE / 2 };
  }
}
