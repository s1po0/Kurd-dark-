export class SpatialHash {
  private cells = new Map<number, number[]>();
  constructor(private cellSize: number) {}

  private key(x: number, z: number): number {
    const cx = Math.floor(x / this.cellSize) + 512;
    const cz = Math.floor(z / this.cellSize) + 512;
    return cz * 1024 + cx;
  }

  rebuild(points: { x: number; z: number; alive: boolean }[]): void {
    this.cells.clear();
    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      if (!p.alive) continue;
      const k = this.key(p.x, p.z);
      let arr = this.cells.get(k);
      if (!arr) {
        arr = [];
        this.cells.set(k, arr);
      }
      arr.push(i);
    }
  }

  query(x: number, z: number, radius: number, out: number[]): number[] {
    out.length = 0;
    const r = Math.ceil(radius / this.cellSize);
    const cx = Math.floor(x / this.cellSize);
    const cz = Math.floor(z / this.cellSize);
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        const arr = this.cells.get((cz + dz + 512) * 1024 + (cx + dx + 512));
        if (arr) for (const i of arr) out.push(i);
      }
    }
    return out;
  }
}
