export type Formation = 'line' | 'shieldwall' | 'loose' | 'circle';
export type Order = 'hold' | 'charge' | 'advance' | 'retreat' | 'follow';
export type Group = 'inf' | 'arch' | 'cav';

export interface Anchor {
  x: number;
  z: number;
}

export function formationSlots(count: number, formation: Formation, anchor: Anchor, facing: number, spacing = 1.6): Anchor[] {
  const slots: Anchor[] = [];
  const cos = Math.cos(facing);
  const sin = Math.sin(facing);
  const place = (forward: number, right: number) => {
    slots.push({
      x: anchor.x + forward * sin + right * cos,
      z: anchor.z + forward * cos - right * sin,
    });
  };

  if (formation === 'circle') {
    const r = Math.max(2, (count * spacing) / (2 * Math.PI));
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      place(Math.cos(a) * r, Math.sin(a) * r);
    }
    return slots;
  }

  const sp = formation === 'shieldwall' ? spacing * 0.6 : formation === 'loose' ? spacing * 1.8 : spacing;
  const cols = Math.max(1, Math.ceil(Math.sqrt(count * (formation === 'line' ? 3 : 1.5))));
  for (let i = 0; i < count; i++) {
    const row = Math.floor(i / cols);
    const col = i % cols;
    const rowCount = Math.min(cols, count - row * cols);
    place(-row * sp, (col - (rowCount - 1) / 2) * sp);
  }
  return slots;
}
