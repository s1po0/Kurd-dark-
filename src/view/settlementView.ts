import * as THREE from 'three';
import type { Settlement } from '../core/types';
import { Terrain } from '../campaign/terrain';
import { worldToScene } from './terrainMesh';
import { FACTIONS } from '../../data/factions';
import { box, cyl, cone, gableRoof, mergeParts } from './geometry';
import { Flag } from './flags';
import { basicPbrMaterial, loadWorldSets } from './pbr';

export interface SettlementViews {
  groups: THREE.Group[];
  flags: Flag[];
}

const WHITE = 0xffffff;
const BEAM = 0x5a432c;
const DOOR = 0x3a2c1e;
const ROOF_DARK_TINT = 0x9a7a66;

type BucketKey = 'slate' | 'brick' | 'plaster' | 'wood' | 'roof' | 'dark';
type Buckets = Record<BucketKey, THREE.BufferGeometry[]>;

function newBuckets(): Buckets {
  return { slate: [], brick: [], plaster: [], wood: [], roof: [], dark: [] };
}

function house(b: Buckets, w: number, h: number, d: number, plaster: boolean, roofTint: number) {
  b.slate.push(box(w, h * 0.3, d, 0, h * 0.15, 0, WHITE));
  const wallKey: BucketKey = plaster ? 'plaster' : 'wood';
  b[wallKey].push(box(w * 0.96, h * 0.7, d * 0.96, 0, h * 0.3 + h * 0.35, 0, WHITE));
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    b.wood.push(box(0.09, h * 0.7, 0.09, sx * w * 0.44, h * 0.65, sz * d * 0.44, BEAM));
  }
  b.wood.push(box(w * 0.98, 0.08, 0.08, 0, h * 0.62, d * 0.47, BEAM));
  b.wood.push(box(w * 0.98, 0.08, 0.08, 0, h * 0.62, -d * 0.47, BEAM));
  b.roof.push(gableRoof(w + 0.5, d + 0.5, h * 0.55, roofTint).translate(0, h, 0));
  b.dark.push(box(0.5, 0.85, 0.07, 0, 0.45, d * 0.48 + 0.02, DOOR));
  b.dark.push(box(0.28, 0.3, 0.06, -w * 0.26, h * 0.62, d * 0.48 + 0.02, 0x2a2418));
  b.dark.push(box(0.28, 0.3, 0.06, w * 0.26, h * 0.62, d * 0.48 + 0.02, 0x2a2418));
}

function crenellatedWall(b: Buckets, w: number, h: number, d: number) {
  b.slate.push(box(w, h, d, 0, h / 2, 0, WHITE));
  const alongX = w >= d;
  const len = alongX ? w : d;
  const n = Math.floor(len / 1.3);
  for (let i = 0; i <= n; i++) {
    const t = -len / 2 + (i / n) * len;
    b.slate.push(alongX
      ? box(0.65, 0.5, d + 0.06, t, h + 0.25, 0, WHITE)
      : box(w + 0.06, 0.5, 0.65, 0, h + 0.25, t, WHITE));
    b.slate.push(alongX
      ? box(0.5, 0.22, d + 0.22, t, h - 0.12, 0, WHITE)
      : box(w + 0.22, 0.22, 0.5, 0, h - 0.12, t, WHITE));
    if (i % 2 === 0) {
      b.dark.push(alongX
        ? box(0.09, 0.55, d + 0.04, t, h * 0.62, 0, 0x1a1610)
        : box(w + 0.04, 0.55, 0.09, 0, h * 0.62, t, 0x1a1610));
    }
  }
  const buttN = Math.floor(len / 4);
  for (let i = 0; i <= buttN; i++) {
    const t = -len / 2 + (i / Math.max(1, buttN)) * len;
    b.slate.push(alongX
      ? box(0.55, h * 0.8, d + 0.5, t, h * 0.4, 0, WHITE)
      : box(w + 0.5, h * 0.8, 0.55, 0, h * 0.4, t, WHITE));
  }
}

function tower(b: Buckets, r: number, h: number, roofed: boolean) {
  b.slate.push(cyl(r, r * 1.15, h, 12, 0, h / 2, 0, WHITE));
  b.slate.push(cyl(r * 1.12, r * 1.12, 0.35, 12, 0, h + 0.17, 0, WHITE));
  if (roofed) {
    b.roof.push(cone(r * 1.25, h * 0.38, 12, 0, h + 0.35 + h * 0.19, 0, ROOF_DARK_TINT));
  } else {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      b.slate.push(box(0.5, 0.45, 0.3, Math.cos(a) * r * 1.05, h + 0.55, Math.sin(a) * r * 1.05, WHITE, -a));
    }
  }
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.4;
    b.dark.push(box(0.08, 0.6, 0.1, Math.cos(a) * r * 1.02, h * 0.6, Math.sin(a) * r * 1.02, 0x1a1610, -a));
  }
}

function well(b: Buckets) {
  b.slate.push(cyl(0.55, 0.6, 0.7, 10, 0, 0.35, 0, WHITE));
  b.wood.push(box(0.08, 1.1, 0.08, -0.5, 0.9, 0, BEAM));
  b.wood.push(box(0.08, 1.1, 0.08, 0.5, 0.9, 0, BEAM));
  b.roof.push(gableRoof(1.4, 1.0, 0.5, WHITE).translate(0, 1.45, 0));
}

function gatehouse(b: Buckets, z: number, gateW: number, r = 1.0, th = 4.6) {
  for (const sx of [-1, 1]) {
    const tb = newBuckets();
    tower(tb, r, th, false);
    (Object.keys(tb) as BucketKey[]).forEach((k) => {
      for (const g of tb[k]) {
        g.translate(sx * gateW, 0, z);
        b[k].push(g);
      }
    });
  }
  b.slate.push(box(gateW * 2 + 1.6, 1.1, 1.3, 0, th - 0.6, z, WHITE));
  b.dark.push(box(gateW * 1.5, th * 0.6, 0.3, 0, th * 0.3, z + 0.55, DOOR));
}

function place(b: Buckets, src: Buckets, x: number, z: number, rot = 0) {
  (Object.keys(src) as BucketKey[]).forEach((k) => {
    for (const g of src[k]) {
      if (rot) g.rotateY(rot);
      g.translate(x, 0, z);
      b[k].push(g);
    }
  });
}

export function buildSettlementViews(settlements: Settlement[], terrain: Terrain): SettlementViews {
  const groups: THREE.Group[] = [];
  const flags: Flag[] = [];

  const mats = {} as Record<BucketKey, ReturnType<typeof basicPbrMaterial>>;
  (['slate', 'brick', 'plaster', 'wood', 'roof', 'dark'] as BucketKey[]).forEach((k) => {
    mats[k] = basicPbrMaterial();
  });
  loadWorldSets().then((s) => {
    mats.slate.apply(s.slate);
    mats.brick.apply(s.brick);
    mats.plaster.apply(s.plaster);
    mats.wood.apply(s.wood);
    mats.roof.apply(s.roof);
    mats.dark.apply(s.wood);
  }).catch(() => {});

  for (const s of settlements) {
    const group = new THREE.Group();
    const color = FACTIONS[s.factionId]?.color ?? 0x888888;
    const b = newBuckets();

    if (s.kind === 'village') {
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + 0.3;
        const r = 3 + (i % 2) * 1.2;
        const hb = newBuckets();
        house(hb, 1.9, 1.5 + (i % 3) * 0.25, 1.7, i % 2 === 0, i % 3 === 0 ? ROOF_DARK_TINT : WHITE);
        const rot = a + Math.PI / 2;
        const px = Math.cos(a) * r;
        const pz = Math.sin(a) * r;
        (Object.keys(hb) as BucketKey[]).forEach((k) => {
          for (const g of hb[k]) {
            g.rotateY(rot);
            g.translate(px, 0, pz);
            b[k].push(g);
          }
        });
      }
      well(b);
      b.wood.push(cyl(0.7, 0.8, 0.9, 8, 4.8, 0.45, 1.5, 0xc9a94f));
      b.wood.push(cyl(0.6, 0.7, 0.8, 8, 5.4, 0.4, 2.6, 0xbfa045));
      const flag = new Flag(color, 1.5, 0.95, s.id * 2.1);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 3.6, 5), new THREE.MeshStandardMaterial({ color: BEAM }));
      pole.position.set(-1.5, 1.8, -1.5);
      flag.mesh.position.set(-1.5 + 0.8, 3.2, -1.5);
      group.add(pole, flag.mesh);
      flags.push(flag);
    } else if (s.kind === 'castle') {
      const size = 11;
      const outer = 15;
      house(b, 6, 8, 6, false, ROOF_DARK_TINT);
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        b.brick.push(cyl(0.8, 0.95, 10, 10, sx * 3, 5, sz * 3, WHITE));
        b.roof.push(cone(1.05, 2.2, 10, sx * 3, 11.1, sz * 3, ROOF_DARK_TINT));
      }
      const hall = newBuckets();
      house(hall, 4.5, 3.4, 7, false, ROOF_DARK_TINT);
      place(b, hall, 6.5, -4.5, Math.PI / 2);
      const chapel = newBuckets();
      house(chapel, 3, 2.6, 4.5, true, WHITE);
      place(b, chapel, -6.5, 5, Math.PI / 2);
      crenellatedWallAt(b, size * 2, 5.5, 1.2, 0, -size);
      crenellatedWallAt(b, size * 2, 5.5, 1.2, 0, size);
      crenellatedWallAt(b, 1.2, 5.5, size * 2, -size, 0);
      crenellatedWallAt(b, 1.2, 5.5, size * 2, size, 0);
      for (const [x, z] of [[-size, -size], [size, -size], [-size, size], [size, size]]) {
        const tb = newBuckets();
        tower(tb, 2.2, 9.5, true);
        place(b, tb, x, z);
      }
      for (const [x, z] of [[0, -size], [-size, 0], [size, 0]]) {
        const tb = newBuckets();
        tower(tb, 1.6, 7.5, true);
        place(b, tb, x, z);
      }
      gatehouse(b, size, 2.2, 1.6, 7.5);
      crenellatedWallAt(b, outer * 2, 3.2, 0.9, 0, -outer);
      crenellatedWallAt(b, outer * 2, 3.2, 0.9, 0, outer);
      crenellatedWallAt(b, 0.9, 3.2, outer * 2, -outer, 0);
      crenellatedWallAt(b, 0.9, 3.2, outer * 2, outer, 0);
      for (const [x, z] of [[-outer, -outer], [outer, -outer], [-outer, outer], [outer, outer]]) {
        const tb = newBuckets();
        tower(tb, 1.5, 6, true);
        place(b, tb, x, z);
      }
      gatehouse(b, outer, 2.4, 1.3, 5.5);
      for (const [x, z, rot] of [[-12.5, 0, Math.PI / 2], [12.5, 0, Math.PI / 2], [0, -12.5, 0]]) {
        const hb = newBuckets();
        house(hb, 2.2, 2, 3.4, false, ROOF_DARK_TINT);
        place(b, hb, x, z, rot);
      }
      const stables = newBuckets();
      house(stables, 3, 2.2, 4.5, false, ROOF_DARK_TINT);
      place(b, stables, -7, -7, 0.5);
      const stables2 = newBuckets();
      house(stables2, 3, 2.2, 4.5, false, ROOF_DARK_TINT);
      place(b, stables2, 7, 7, 0.5);
      const wb = newBuckets();
      well(wb);
      place(b, wb, -5, -6);
      const flag = new Flag(color, 2.6, 1.5, s.id * 2.1);
      flag.mesh.position.set(1.3, 12.6, 0);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.4, 5), new THREE.MeshStandardMaterial({ color: BEAM }));
      pole.position.set(0, 11.2, 0);
      group.add(pole, flag.mesh);
      flags.push(flag);
    } else {
      const size = 9.5;
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2 + 0.2;
        const r = 3.4 + (i % 3) * 1.7;
        const hb = newBuckets();
        house(hb, 2 + (i % 2) * 0.5, 1.8 + (i % 4) * 0.35, 1.9, i % 3 !== 0, i % 4 === 0 ? ROOF_DARK_TINT : WHITE);
        const rot = a + Math.PI / 2;
        const px = Math.cos(a) * r;
        const pz = Math.sin(a) * r;
        (Object.keys(hb) as BucketKey[]).forEach((k) => {
          for (const g of hb[k]) {
            g.rotateY(rot);
            g.translate(px, 0, pz);
            b[k].push(g);
          }
        });
      }
      house(b, 4.4, 3.6, 4.4, false, ROOF_DARK_TINT);
      crenellatedWallAt(b, size * 2, 3.2, 0.9, 0, -size);
      crenellatedWallAt(b, size * 2, 3.2, 0.9, 0, size);
      crenellatedWallAt(b, 0.9, 3.2, size * 2, -size, 0);
      crenellatedWallAt(b, 0.9, 3.2, size * 2, size, 0);
      for (const [x, z] of [[-size, -size], [size, -size], [-size, size], [size, size]]) {
        const tb = newBuckets();
        tower(tb, 1.35, 5.8, true);
        (Object.keys(tb) as BucketKey[]).forEach((k) => {
          for (const g of tb[k]) {
            g.translate(x, 0, z);
            b[k].push(g);
          }
        });
      }
      gatehouse(b, size, 1.6);
      for (let i = 0; i < 3; i++) {
        b.wood.push(box(1.6, 0.9, 1.2, 5.5 - i * 2.2, 0.45, 5.8, BEAM));
        b.roof.push(box(1.9, 0.08, 1.5, 5.5 - i * 2.2, 1.5, 5.8, i === 0 ? 0xa83a3a : i === 1 ? 0x3a6ea5 : 0xc9a227));
        b.wood.push(box(0.07, 0.6, 0.07, 5.5 - i * 2.2 - 0.8, 1.2, 5.2, BEAM));
        b.wood.push(box(0.07, 0.6, 0.07, 5.5 - i * 2.2 + 0.8, 1.2, 5.2, BEAM));
      }
      well(b);
      const flag = new Flag(color, 2, 1.2, s.id * 2.1);
      flag.mesh.position.set(1.05, 5.4, 0);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.6, 5), new THREE.MeshStandardMaterial({ color: BEAM }));
      pole.position.set(0, 4.6, 0);
      group.add(pole, flag.mesh);
      flags.push(flag);
    }

    (Object.keys(b) as BucketKey[]).forEach((k) => {
      if (!b[k].length) return;
      const g = mergeParts(b[k]);
      g.computeBoundingBox();
      const bb = g.boundingBox!;
      const dim = Math.max(bb.max.x - bb.min.x, bb.max.y - bb.min.y, bb.max.z - bb.min.z);
      const uv = g.attributes.uv as THREE.BufferAttribute;
      const f = Math.max(0.5, dim * 0.35);
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * f, uv.getY(i) * f);
      const mesh = new THREE.Mesh(g, mats[k].material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
    });

    const sc = worldToScene(s.pos.x, s.pos.y);
    group.position.set(sc.x, terrain.worldHeight(s.pos.x, s.pos.y), sc.z);
    groups.push(group);
  }

  return { groups, flags };
}

function crenellatedWallAt(b: Buckets, w: number, h: number, d: number, x: number, z: number) {
  const wb = newBuckets();
  crenellatedWall(wb, w, h, d);
  (Object.keys(wb) as BucketKey[]).forEach((k) => {
    for (const g of wb[k]) {
      g.translate(x, 0, z);
      b[k].push(g);
    }
  });
}
