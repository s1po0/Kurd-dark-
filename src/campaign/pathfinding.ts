import type { Vec2 } from '../core/types';
import { Terrain, GRID, CELL } from './terrain';

class MinHeap {
  private items: { idx: number; f: number }[] = [];

  get size(): number {
    return this.items.length;
  }

  push(idx: number, f: number): void {
    const a = this.items;
    a.push({ idx, f });
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p].f <= a[i].f) break;
      [a[p], a[i]] = [a[i], a[p]];
      i = p;
    }
  }

  pop(): number {
    const a = this.items;
    const top = a[0];
    const last = a.pop()!;
    if (a.length > 0) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && a[l].f < a[m].f) m = l;
        if (r < a.length && a[r].f < a[m].f) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]];
        i = m;
      }
    }
    return top.idx;
  }
}

const DIRS = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, 1.4142], [1, -1, 1.4142], [-1, 1, 1.4142], [-1, -1, 1.4142],
] as const;

export function findPath(terrain: Terrain, from: Vec2, to: Vec2): Vec2[] | null {
  const sx = Math.max(0, Math.min(GRID - 1, Math.round(from.x / CELL)));
  const sy = Math.max(0, Math.min(GRID - 1, Math.round(from.y / CELL)));
  let tx = Math.max(0, Math.min(GRID - 1, Math.round(to.x / CELL)));
  let ty = Math.max(0, Math.min(GRID - 1, Math.round(to.y / CELL)));

  if (terrain.moveCost(tx * CELL, ty * CELL) === Infinity) {
    let best = -1;
    let bestD = Infinity;
    for (let dy = -6; dy <= 6; dy++) {
      for (let dx = -6; dx <= 6; dx++) {
        const x = tx + dx;
        const y = ty + dy;
        if (x < 0 || y < 0 || x >= GRID || y >= GRID) continue;
        if (terrain.moveCost(x * CELL, y * CELL) === Infinity) continue;
        const d = dx * dx + dy * dy;
        if (d < bestD) {
          bestD = d;
          best = y * GRID + x;
        }
      }
    }
    if (best < 0) return null;
    tx = best % GRID;
    ty = Math.floor(best / GRID);
  }

  const start = sy * GRID + sx;
  const goal = ty * GRID + tx;
  if (start === goal) return [{ x: to.x, y: to.y }];

  const g = new Float32Array(GRID * GRID).fill(Infinity);
  const came = new Int32Array(GRID * GRID).fill(-1);
  const closed = new Uint8Array(GRID * GRID);
  const heap = new MinHeap();
  g[start] = 0;
  heap.push(start, 0);
  let expanded = 0;

  while (heap.size > 0 && expanded < 24000) {
    const cur = heap.pop();
    if (closed[cur]) continue;
    closed[cur] = 1;
    expanded++;
    if (cur === goal) break;
    const cx = cur % GRID;
    const cy = Math.floor(cur / GRID);
    for (const [dx, dy, mult] of DIRS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= GRID || ny >= GRID) continue;
      const ni = ny * GRID + nx;
      if (closed[ni]) continue;
      const cost = terrain.moveCost(nx * CELL, ny * CELL);
      if (cost === Infinity) continue;
      if (dx !== 0 && dy !== 0) {
        if (terrain.moveCost((cx + dx) * CELL, cy * CELL) === Infinity) continue;
        if (terrain.moveCost(cx * CELL, (cy + dy) * CELL) === Infinity) continue;
      }
      const ng = g[cur] + cost * mult;
      if (ng < g[ni]) {
        g[ni] = ng;
        came[ni] = cur;
        const h = Math.max(Math.abs(nx - tx), Math.abs(ny - ty)) + 0.4142 * Math.min(Math.abs(nx - tx), Math.abs(ny - ty));
        heap.push(ni, ng + h);
      }
    }
  }

  if (came[goal] === -1 && goal !== start) return null;

  const cells: number[] = [];
  let cur = goal;
  while (cur !== -1) {
    cells.push(cur);
    cur = came[cur];
  }
  cells.reverse();

  const path: Vec2[] = [];
  for (let i = 1; i < cells.length; i++) {
    const c = cells[i];
    path.push({ x: (c % GRID) * CELL, y: Math.floor(c / GRID) * CELL });
  }
  if (path.length > 0) path[path.length - 1] = { x: tx * CELL, y: ty * CELL };
  else path.push({ x: tx * CELL, y: ty * CELL });
  return path;
}
